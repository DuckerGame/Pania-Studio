import { nextRefill, paceOf, timeLeft, type Clocked } from './limits';
import { providerLook } from './providers';
import { resetIn, type Account, type Pool, type UsageGroup, type UsageSource } from './usage';
import { S } from './i18n/usage';

const KEY = 'pania-studio.usage-used';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pts = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100);

/**
 * What is left of every AI subscription, laid out like the Limits page of T3's mobile app: a block per provider, a bar per
 * window with a tick where an even pace would be, the hatched rest that the next reset gives back, and numbered
 * segments when several accounts share a pool.
 */
export class UsagePanel {
  private used = localStorage.getItem(KEY) === '1';
  private shown = '';
  private t = 99;
  private list: HTMLElement;

  constructor(private root: HTMLElement, private usage: UsageSource, live: boolean, click: () => void) {
    root.innerHTML = `
      <header><span class="kicker">${S.title}</span>${live ? '' : `<em>${S.demo}</em>`}<nav class="tabs"><button data-used="0">${S.leftTab}</button><button data-used="1">${S.usedTab}</button></nav></header>
      <div class="ulist"></div>`;
    this.list = root.querySelector('.ulist')!;
    root.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const pick = (ev.target as HTMLElement).closest<HTMLElement>('[data-used]')?.dataset.used;
      if (!pick) return;
      click();
      this.used = pick === '1';
      localStorage.setItem(KEY, pick);
      this.render();
    });
    this.render();
  }

  update(dt: number) {
    this.t += dt;
    if (this.t > 1) this.render();
  }

  private render() {
    this.t = 0;
    this.root.querySelectorAll<HTMLElement>('[data-used]').forEach((b) => {
      const on = b.dataset.used === (this.used ? '1' : '0');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const now = Date.now();
    const groups = this.usage.groups().filter((g) => g.pools.length);
    const notices = this.usage.notices?.() ?? [];
    const html =
      groups.map((g) => this.group(g, now)).join('') +
      (groups.length || notices.length ? '' : `<p class="none">${S.none}</p>`) +
      notices.map((n) => `<p class="notice">${esc(n)}</p>`).join('');
    if (html === this.shown) return;
    this.shown = html;
    this.list.innerHTML = html;
  }

  private group(g: UsageGroup, now: number) {
    const look = providerLook(g.id);
    return `<section style="--c:${look.color}"><h4><span class="mark${g.id === 'claude' ? ' own' : ''}">${look.icon}</span><b>${esc(g.label)}</b>${this.credits(g.badge)}</h4>${g.pools.map((p) => this.pool(p, now)).join('')}</section>`;
  }

  private credits(n?: number) {
    return n ? `<u title="${esc(S.credits(n))}"><svg viewBox="0 0 16 12" aria-hidden="true"><path fill-rule="evenodd" d="M1.5 0h13A1.5 1.5 0 0 1 16 1.5V4a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 0 10.5V8a2 2 0 0 0 0-4V1.5A1.5 1.5 0 0 1 1.5 0ZM9.5 2v2h1.4V2ZM9.5 5v2h1.4V5ZM9.5 8v2h1.4V8Z"/></svg>${n}</u>` : '';
  }

  /** the share the bar and the number show: what is left, or what is gone */
  private share(left: number) {
    return this.used ? 100 - pts(left) : pts(left);
  }

  private bar(w: Clocked, now: number, label = '') {
    const t = timeLeft(w, now);
    const left = pts(w.left);
    const cls = `${left <= 10 ? ' out' : left <= 30 ? ' low' : ''}${t === null ? '' : ' timed'}${this.used ? ' used' : ''}`;
    return `<div class="ubar${cls}" style="--v:${this.share(w.left)}%${t === null ? '' : `;--t:${this.share(t)}%`}"><span${w.resetAt ? ' class="refill"' : ''}><i></i></span>${label ? `<b>${label}</b>` : ''}</div>`;
  }

  private pool(p: Pool, now: number) {
    const list: Clocked[] = p.accounts ?? [p];
    const refill = nextRefill(list, now);
    const pace = paceOf(list, now);
    const reset = refill ? S.refill(refill.percent, resetIn(refill.at)) : p.resetAt > now ? S.resets(resetIn(p.resetAt)) : p.resetAt ? S.resetsNow : '';
    const pct = this.share(p.left);
    return `<div class="upool"${p.note ? ` title="${esc(p.note)}"` : ''}>
      <div class="top"><span>${esc(p.label)}</span><b>${this.used ? S.used(pct) : S.left(pct)}</b></div>
      ${p.accounts ? `<div class="segs">${p.accounts.map((a, i) => this.bar(a, now, String(i + 1))).join('')}</div>` : this.bar(p, now)}
      ${reset || pace ? `<div class="sub"><span>${reset}</span><span>${pace ? S.pace[pace] : ''}</span></div>` : ''}
      ${p.accounts ? p.accounts.map((a, i) => this.account(a, i, now)).join('') : ''}
    </div>`;
  }

  private account(a: Account, i: number, now: number) {
    // an account may be named after its address; that stays off a screen others can see
    const name = a.name.includes('@') ? S.account(i + 1) : a.name;
    return `<div class="uacct"><i>${i + 1}</i><span>${esc(name)}</span>${this.credits(a.badge)}<b>${this.share(a.left)}%</b><small>${a.resetAt > now ? `↻ ${resetIn(a.resetAt)}` : ''}</small></div>`;
  }
}
