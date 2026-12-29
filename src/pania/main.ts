import './studio.css';
import { Village } from './scene';
import { DemoSource, type AgentSource, type Thread } from '../source';
import { detectT3, T3Source } from '../t3source';
import { TEAMS, type Status } from '../data';

const statusText: Record<Status, string> = { running: 'กำลังทำงาน', waiting: 'รอคำตอบ', idle: 'พักอยู่', failed: 'ต้องตรวจสอบ', completed: 'เสร็จแล้ว' };
const root = document.createElement('div'); root.id = 'pania-studio';
document.body.append(root);
root.innerHTML = `
  <header class="studio-header">
    <a class="brand" href="?source=demo"><img src="${import.meta.env.BASE_URL}pania-current/brand.png" alt="Pania Land"><span><b>PANIA <em>STUDIO</em></b><small>YOUR TEAM, A LITTLE CLOSER.</small></span></a>
    <nav aria-label="มุมมอง"><span class="nav-current">หมู่บ้านของทีม</span><a href="?view=classic">สำนักงานเดิม ↗</a></nav>
    <div class="header-right"><span class="local-pill">◉ LOCAL ONLY</span><time id="studio-time"></time></div>
  </header>
  <div class="studio-layout">
    <aside class="team-sidebar" aria-label="ทีมและสมาชิก">
      <div class="sidebar-heading"><span class="eyebrow">WORKSPACE</span><h2>Pania Land <span>⌄</span></h2><p>พื้นที่เล็ก ๆ สำหรับงานชิ้นใหญ่</p></div>
      <div class="sidebar-section"><span class="eyebrow">OUR NEIGHBOURHOOD</span><div id="team-filters"></div></div>
      <div class="people-heading"><span class="eyebrow">ทีมของเรา</span><span id="people-count">0</span></div>
      <label class="search-box"><span>⌕</span><input id="agent-search" type="search" placeholder="ค้นหาชื่อหรืองาน…" aria-label="ค้นหา agents"></label>
      <div id="people-list" class="people-list"></div>
      <div class="sidebar-note"><span class="note-leaf">❧</span><div><b>Made of Pania Land</b><p>ตัวละครและภาพจากโลกของเรา</p></div></div>
    </aside>
    <main class="studio-main">
      <section class="welcome"><div><span class="eyebrow">A GOOD DAY TO CREATE</span><h1>งานกำลังเติบโตที่นี่<span>.</span></h1><p>แวะดูทีม แล้วกลับไปสร้างสิ่งดี ๆ ด้วยกัน</p></div><button id="source-button" class="source-button">ตรวจการเชื่อมต่อ T3 ↗</button></section>
      <div class="source-notice" id="source-notice" role="status">ข้อมูลจำลอง · ไม่มีการอ่านบทสนทนาจริง</div>
      <section class="stats" aria-label="สถานะทีม">
        <button class="stat active" data-filter="all"><span>สมาชิกในสตูดิโอ</span><strong id="count-all">0</strong><small>ALL TEAMMATES <i>↗</i></small></button>
        <button class="stat" data-filter="running"><span><i class="dot running"></i> กำลังทำงาน</span><strong id="count-running">0</strong><small>MAKING PROGRESS</small></button>
        <button class="stat" data-filter="waiting"><span><i class="dot waiting"></i> รอคุณอยู่</span><strong id="count-waiting">0</strong><small>A LITTLE HELP?</small></button>
        <button class="stat" data-filter="completed"><span><i class="dot completed"></i> เรียบร้อยแล้ว</span><strong id="count-completed">0</strong><small>SMALL WINS, BIG SMILES</small></button>
      </section>
      <section class="village-card" aria-label="หมู่บ้าน Pania Studio">
        <header class="village-heading"><div><span class="tiny-flower">✿</span><div><h2>Pania Village</h2><p>บ้านของทุกความคิด</p></div></div><span id="scene-mode" class="scene-mode">DEMO VILLAGE</span></header>
        <div id="village-viewport" class="village-viewport">
          <div class="village-caption"><span>LUMERIA</span><p>เมืองของทีม · ฉากจากเกมปัจจุบัน</p></div>
          <div id="resident-labels" class="resident-labels"></div>
          <div id="asset-loading" class="asset-loading" role="status"><i></i><b>กำลังเตรียมหมู่บ้าน…</b><span>โหลดตัวละครและภาพจาก Pania Land</span></div>
          <div class="scene-controls"><button id="zoom-out" aria-label="ซูมออก">−</button><button id="reset-view" aria-label="คืนมุมกล้อง">⌂</button><button id="zoom-in" aria-label="ซูมเข้า">+</button><span></span><button id="pause-motion" aria-label="หยุดภาพเคลื่อนไหว" aria-pressed="false">Ⅱ</button></div>
          <div class="scene-help">กดชื่อเหนือศีรษะเพื่อดูงาน <span>•</span> <span id="visible-count">0</span> คนในลาน</div>
          <aside id="agent-inspector" class="agent-inspector" hidden aria-label="รายละเอียด agent">
            <button id="close-inspector" class="close-inspector" aria-label="ปิดรายละเอียด">×</button>
            <span class="eyebrow">TEAMMATE</span><h2 id="inspector-name"></h2><span id="inspector-status" class="status-badge"></span>
            <p id="inspector-title"></p><div class="agent-facts"><div><span>MODEL</span><b id="inspector-model"></b></div><div><span>TOOL CALLS</span><b id="inspector-tools"></b></div><div><span>FILES</span><b id="inspector-files"></b></div><div><span>CONTEXT</span><b id="inspector-context"></b></div></div>
            <button id="open-thread" class="open-thread" hidden>เปิดใน T3 Code ↗</button>
            <h3>บทสนทนาล่าสุด</h3><div id="transcript" class="transcript" aria-live="polite"></div>
          </aside>
        </div>
        <footer class="village-footer"><span><i class="dot running"></i> <span id="connection-label">ข้อมูลจำลอง</span></span><span>ภาพและโมเดล Pania Land · อ่านข้อมูลอย่างเดียว</span></footer>
      </section>
      <section class="activity-strip"><div><span class="activity-icon">↳</span><b>ความเคลื่อนไหวล่าสุด</b></div><p id="latest-activity">หมู่บ้านพร้อมต้อนรับทีมแล้ว</p><span class="activity-time" id="activity-time">NOW</span></section>
    </main>
  </div>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $('scene') as HTMLCanvasElement;
$('village-viewport').prepend(canvas);
const params = new URLSearchParams(location.search);
const demoSpeed = params.get('sim') === '0' ? 0 : 0.6;
let source: AgentSource = new DemoSource(demoSpeed, 8);
let live: T3Source | null = null;
let team = -1;
let filter = 'all';
let search = '';
let selected: string | null = null;
let paused = false;
let village: Village | null = null;
let ready = false;
let transcriptRequest = 0;
let listSignature = '';
let teamSignature = '';

function teams() {
  return live ? live.teams().map((t) => ({ index: t.index, name: t.short || t.name })) : TEAMS.map((t, index) => ({ index, name: t.name }));
}
function allThreads() {
  const threads = source.threads();
  const boss = source.boss?.();
  return boss && !threads.some((t) => t.id === boss.id) ? [boss, ...threads] : threads;
}
function filteredThreads() {
  return allThreads().filter((t) => (team === -1 || t.team === team) && (filter === 'all' || t.status === filter) && (!search || `${t.name} ${t.title} ${t.model}`.toLowerCase().includes(search)));
}
function write(id: string, text: string) { $(id).textContent = text; }
function notice(text: string) { write('source-notice', text); }
function subscribe() {
  source.subscribe((event) => {
    const id = 'id' in event ? event.id : event.type === 'add' ? event.thread.id : '';
    const person = allThreads().find((t) => t.id === id);
    const name = person?.name ?? 'ทีม';
    const text = event.type === 'status' ? `${name} · ${statusText[event.to]}`
      : event.type === 'tool' ? `${name} · ${event.label}`
      : event.type === 'add' ? `${event.thread.name} มาถึงสตูดิโอแล้ว`
      : event.type === 'settle' ? `${name} ทำงานเสร็จแล้ว`
      : event.type === 'tests' ? `${name} · ${event.ok ? 'ทดสอบผ่าน' : 'มีผลทดสอบที่ต้องตรวจ'}` : `${name} มีความคืบหน้าใหม่`;
    write('latest-activity', text); write('activity-time', new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }));
  });
}

async function connectLive() {
  const button = $('source-button') as HTMLButtonElement; button.disabled = true;
  notice('กำลังตรวจ T3 ในเครื่อง…');
  try {
    if (!await detectT3()) throw new Error('unavailable');
    live = await T3Source.connect({ seats: 12 }); source = live;
    team = -1; filter = 'all'; selected = null; closeInspector();
    subscribe(); listSignature = ''; teamSignature = '';
    notice('LIVE · อ่านสถานะและบทสนทนาจาก T3 ในเครื่องแบบ read-only');
    write('scene-mode', 'LIVE VILLAGE'); write('connection-label', 'เชื่อมต่อ T3 แล้ว');
    button.textContent = 'เชื่อมต่อแล้ว · ตรวจอีกครั้ง ↗';
    render();
  } catch {
    if (live) notice('เชื่อมต่อใหม่ไม่สำเร็จ · แสดงข้อมูลล่าสุดที่อ่านได้');
    else notice('ยังเชื่อมต่อ T3 ไม่ได้ · แสดงข้อมูลจำลองอยู่ เปิด Studio ด้วย --live และเปิด T3 แล้วลองอีกครั้ง');
  } finally { button.disabled = false; }
}

function render() {
  const all = allThreads();
  for (const key of ['all', 'running', 'waiting', 'completed']) write(`count-${key}`, String(key === 'all' ? all.length : all.filter((t) => t.status === key).length));
  document.querySelectorAll<HTMLElement>('[data-filter]').forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));
  const groups = [{ index: -1, name: 'ทุกทีม' }, ...teams()];
  const groupKey = JSON.stringify(groups.map((g) => [g.index, g.name, all.filter((t) => g.index === -1 || t.team === g.index).length, team === g.index]));
  if (groupKey !== teamSignature) {
    teamSignature = groupKey; $('team-filters').replaceChildren(...groups.map((g) => {
      const button = document.createElement('button'); button.className = `team-filter ${team === g.index ? 'chosen' : ''}`;
      const icon = document.createElement('span'); icon.className = 'team-icon'; icon.textContent = g.index === -1 ? '⌂' : ['✧', '⚒', '◈', '✿'][Math.abs(g.index) % 4];
      const label = document.createElement('span'); label.textContent = g.name;
      const count = document.createElement('small'); count.textContent = String(all.filter((t) => g.index === -1 || t.team === g.index).length);
      button.append(icon, label, count); button.onclick = () => { team = g.index; render(); }; return button;
    }));
  }
  const list = filteredThreads();
  write('people-count', String(list.length)); write('visible-count', String(Math.min(16, list.length)));
  const signature = JSON.stringify(list.map((t) => [t.id, t.name, t.status, t.title, t.provider, t.id === selected]));
  if (signature !== listSignature) {
    listSignature = signature;
    $('people-list').replaceChildren(...list.map((t, i) => {
      const button = document.createElement('button'); button.className = `person-row ${selected === t.id ? 'chosen' : ''}`; button.dataset.agentId = t.id;
      const avatar = document.createElement('span'); avatar.className = `person-avatar avatar-${i % 4}`; avatar.textContent = t.name.slice(0, 1);
      const copy = document.createElement('span'); copy.className = 'person-copy';
      const name = document.createElement('b'); name.textContent = t.name;
      const detail = document.createElement('small'); detail.textContent = `${t.provider} · ${statusText[t.status]}`;
      const dot = document.createElement('i'); dot.className = `dot ${t.status}`;
      copy.append(name, detail); button.append(avatar, copy, dot); button.onclick = () => void selectAgent(t.id); return button;
    }));
    if (!list.length) { const p = document.createElement('p'); p.className = 'empty-list'; p.textContent = 'ไม่พบสมาชิกตามตัวกรองนี้'; $('people-list').append(p); }
  }
  if (ready) { village?.sync(list); village?.focus(selected); }
  if (selected) {
    const t = all.find((p) => p.id === selected);
    if (t) updateInspector(t); else { closeInspector(); notice('งานที่เลือกออกจากรายการแล้ว'); }
  }
  if (live?.error) notice('การเชื่อมต่อ T3 ขัดข้อง · แสดงข้อมูลล่าสุดที่อ่านได้');
  write('studio-time', new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }));
}

function updateInspector(t: Thread) {
  write('inspector-name', t.name); write('inspector-title', t.title); write('inspector-model', t.model);
  write('inspector-status', statusText[t.status]); $('inspector-status').dataset.status = t.status;
  write('inspector-tools', String(t.toolCalls)); write('inspector-files', String(t.files));
  write('inspector-context', `${Math.round(t.context)}%`);
  $('open-thread').hidden = !live;
}
async function selectAgent(id: string) {
  const thread = allThreads().find((t) => t.id === id); if (!thread) return;
  selected = id; const request = ++transcriptRequest;
  updateInspector(thread); $('agent-inspector').hidden = false; village?.focus(id); render();
  write('transcript', 'กำลังอ่านบทสนทนา…');
  try {
    const items = await source.transcript?.(id) ?? [];
    if (request !== transcriptRequest || selected !== id) return;
    $('transcript').replaceChildren(...items.slice(-12).map((item) => {
      const block = document.createElement('article');
      const label = document.createElement('b'); label.textContent = item.role;
      const text = document.createElement('p'); text.textContent = item.text;
      block.append(label, text); return block;
    }));
    if (!items.length) write('transcript', 'ยังไม่มีบทสนทนาในงานนี้');
  } catch { if (request === transcriptRequest) write('transcript', 'อ่านบทสนทนาไม่ได้ กรุณาลองเลือกงานอีกครั้ง'); }
}
function closeInspector() { selected = null; transcriptRequest++; $('agent-inspector').hidden = true; village?.focus(null); listSignature = ''; }

$('agent-search').addEventListener('input', (event) => { search = (event.target as HTMLInputElement).value.toLowerCase().trim(); render(); });
document.querySelectorAll<HTMLElement>('[data-filter]').forEach((b) => b.onclick = () => { filter = b.dataset.filter!; render(); });
$('source-button').onclick = () => void connectLive();
$('close-inspector').onclick = () => { closeInspector(); render(); };
$('open-thread').onclick = () => { if (selected && !live?.openThread(selected)) notice('ไม่พบลิงก์เปิดงานนี้ใน T3'); };
$('zoom-in').onclick = () => village?.zoom(0.15);
$('zoom-out').onclick = () => village?.zoom(-0.15);
$('reset-view').onclick = () => village?.reset();
$('pause-motion').onclick = () => {
  paused = !paused; $('pause-motion').textContent = paused ? '▶' : 'Ⅱ';
  $('pause-motion').setAttribute('aria-pressed', String(paused));
  $('pause-motion').setAttribute('aria-label', paused ? 'เล่นภาพเคลื่อนไหว' : 'หยุดภาพเคลื่อนไหว');
};
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { closeInspector(); render(); } });
subscribe(); render();

try {
  village = new Village(canvas, $('village-viewport'), $('resident-labels'), (id) => void selectAgent(id));
  await village.load(); ready = true; $('asset-loading').hidden = true; render();
} catch (error) {
  $('asset-loading').replaceChildren();
  const title = document.createElement('b'); title.textContent = 'ยังเปิดภาพหมู่บ้านไม่ได้';
  const help = document.createElement('span'); help.textContent = 'รัน npm run assets:import แล้วรีเฟรช';
  $('asset-loading').append(title, help); console.error('Pania assets unavailable', error);
}
if (new URLSearchParams(location.search).get('source') !== 'demo') void connectLive();
let before = performance.now(), uiTime = 0;
function tick(now: number) {
  const dt = Math.min((now - before) / 1000, 0.1); before = now;
  if (!document.hidden) {
    // Pausing only freezes presentation: real agent state keeps refreshing.
    source.update(dt); village?.update(dt, paused);
    uiTime += dt; if (uiTime > 0.8) { render(); uiTime = 0; }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
