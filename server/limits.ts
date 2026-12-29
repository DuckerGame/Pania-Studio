/**
 * The subscription limits of every provider, from T3's provider caches: one group per provider, in the order of T3's
 * mobile app, accounts of the same provider pooled. Pure, so tests/limits.test.ts can feed it made-up caches.
 */
export interface LimitWindow {
  id: string;
  kind: string;
  label: string;
  usedPercent: number;
  windowDurationMins?: number;
  resetsAt?: string;
}

export interface ProviderLimits {
  checkedAt?: string;
  windows?: LimitWindow[];
  resetCredits?: { availableCount?: number };
  unavailable?: { reason?: string; message?: string };
  needsUsageAccess?: boolean;
  usageAccessDenied?: boolean;
}

export interface LimitProvider {
  instanceId: string;
  driver: string;
  displayName: string;
  enabled: boolean;
  usageLimits?: ProviderLimits;
}

type Person = 'claude' | 'codex' | 'cursor' | 'gemini';

const MIN = 60_000, DAY_MIN = 24 * 60;
const ORDER = ['codex', 'claude', 'grok', 'cursor', 'opencode', 'antigravity', 'pi', 'githubCopilot', 'muse'];
const LABEL: Record<string, string> = { codex: 'Codex', claude: 'Claude', cursor: 'Cursor', antigravity: 'Antigravity' };
const KINDS = ['session', 'weekly', 'monthly'];
/** Cursor windows the client has an explanatory note for */
const CURSOR_NOTES = ['autoPercentUsed', 'apiPercentUsed'];

const ms = (v?: string) => (v ? Date.parse(v) || 0 : 0);
const rank = (list: string[], v: string) => (list.indexOf(v) + list.length + 1) % (list.length + 1);

/** T3 calls Claude's driver "claudeAgent"; the others keep their name. */
const driverId = (driver: string) => (driver.toLowerCase().startsWith('claude') ? 'claude' : driver);

/** Codex numbers its windows by slot, so the same allowance is matched by its kind. */
const windowKey = (driver: string, w: LimitWindow) => (driver === 'codex' && w.id !== 'individual' ? w.kind : w.id);

/** A session is no use once the week is spent: it shows as empty and comes back with the week. */
function effective(driver: string, w: LimitWindow, all: LimitWindow[]): LimitWindow {
  if (w.kind !== 'session' || (driver !== 'claude' && driver !== 'codex')) return w;
  const week = all.find((o) => o.usedPercent >= 100 && (driver === 'claude' ? o.id === 'seven_day' : o.kind === 'weekly'));
  if (!week) return w;
  const later = w.usedPercent >= 100 && ms(w.resetsAt) > ms(week.resetsAt) ? w.resetsAt : week.resetsAt;
  return { ...w, usedPercent: 100, resetsAt: later, windowDurationMins: undefined };
}

const order = (driver: string) => (a: LimitWindow, b: LimitWindow) =>
  // Antigravity: Gemini's own allowance before the one for Claude and GPT
  (driver === 'antigravity' ? Number(a.id.startsWith('3p')) - Number(b.id.startsWith('3p')) : 0) || rank(KINDS, a.kind) - rank(KINDS, b.kind);

export function usageLimits(list: LimitProvider[], person: (instanceId: string) => Person, now = Date.now()) {
  const groups = new Map<string, LimitProvider[]>();
  /** reason: 'no-data' (never reports) | 'needs-access' | 'unavailable' | 'empty'; `detail` holds T3's own words */
  const missing: { id: string; label: string; reason: string; detail?: string }[] = [];
  for (const p of list) {
    if (!p.enabled) continue;
    const id = driverId(p.driver);
    const u = p.usageLimits;
    if (u?.windows?.length) groups.set(id, [...(groups.get(id) ?? []), p]);
    else if (!u) missing.push({ id, label: p.displayName, reason: 'no-data' });
    else if (u.usageAccessDenied || (u.unavailable?.reason === 'unsupported' && !u.unavailable.message)) continue;
    else {
      const detail = u.unavailable?.message;
      missing.push({ id, label: p.displayName, reason: u.needsUsageAccess ? 'needs-access' : u.unavailable ? 'unavailable' : 'empty', ...(detail ? { detail } : {}) });
    }
  }

  const out = [...groups]
    .sort(([a], [b]) => rank(ORDER, a) - rank(ORDER, b) || a.localeCompare(b))
    .map(([id, members]) => {
      const pools = new Map<string, { p: LimitProvider; w: LimitWindow }[]>();
      for (const p of members) {
        const all = p.usageLimits!.windows!;
        for (const raw of all) {
          const w = effective(id, raw, all);
          const key = windowKey(id, w);
          const hits = pools.get(key);
          // two windows of one account under the same key are two allowances
          if (hits?.some((h) => h.p === p)) pools.set(w.id, [...(pools.get(w.id) ?? []), { p, w }]);
          else pools.set(key, [...(hits ?? []), { p, w }]);
        }
      }
      if (id === 'cursor' && CURSOR_NOTES.every((n) => pools.has(n))) pools.delete('totalPercentUsed');
      const left = (w: LimitWindow) => Math.max(0, Math.min(1, 1 - w.usedPercent / 100));
      const badge = (p: LimitProvider) => (p.usageLimits?.resetCredits?.availableCount ? { badge: p.usageLimits.resetCredits.availableCount } : {});
      const minutes = (w: LimitWindow) => (w.windowDurationMins ? { minutes: w.windowDurationMins } : {});
      return {
        id,
        provider: person(members[0].instanceId),
        label: LABEL[id] ?? members[0].displayName,
        checkedAt: members.map((p) => p.usageLimits?.checkedAt ?? '').sort().at(-1)!,
        ...(members.length === 1 ? badge(members[0]) : {}),
        pools: [...pools].sort(([, a], [, b]) => order(id)(a[0].w, b[0].w)).map(([key, hits]) => {
          const w0 = hits[0].w;
          const accounts =
            members.length > 1
              ? hits
                  .map(({ p, w }) => ({ name: p.displayName, left: left(w), resetAt: ms(w.resetsAt), ...minutes(w), ...badge(p) }))
                  .sort((a, b) => (a.resetAt || Infinity) - (b.resetAt || Infinity) || a.name.localeCompare(b.name))
              : undefined;
          // the wall board's arrow: how far spending is ahead of the clock, in points
          const ahead = hits
            .filter(({ w }) => ms(w.resetsAt))
            .map(({ w }) => {
              const dur = (w.windowDurationMins ?? (w.kind === 'monthly' ? 30 * DAY_MIN : w.kind === 'weekly' ? 7 * DAY_MIN : 300)) * MIN;
              return w.usedPercent - Math.min(1, Math.max(0, 1 - (ms(w.resetsAt) - now) / dur)) * 100;
            });
          const gap = ahead.length ? ahead.reduce((s, v) => s + v, 0) / ahead.length : 0;
          const trend = w0.kind === 'session' ? 'session' : gap > 3 ? 'up' : gap < -3 ? 'down' : 'flat';
          return {
            id: `${id}-${key.replace(/_/g, '-')}`,
            label: w0.label,
            left: hits.reduce((s, h) => s + left(h.w), 0) / hits.length,
            resetAt: accounts ? accounts[0].resetAt : ms(w0.resetsAt),
            trend,
            ...(trend === 'up' || trend === 'down' ? { delta: `${gap > 0 ? '+' : ''}${Math.round(gap)}%` } : {}),
            ...(id === 'cursor' && CURSOR_NOTES.includes(w0.id) ? { note: w0.id } : {}),
            ...(accounts ? { accounts } : minutes(w0)),
            kind: w0.kind,
          };
        }),
      };
    });
  return { groups: out, missing };
}
