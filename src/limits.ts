/** The sums behind the usage panel, as T3's mobile app does them. No imports: tests/limits.test.ts runs them in Node. */
export interface Clocked {
  /** share of the allowance still left, 0..1 */
  left: number;
  /** when it fills up again; 0 if the provider does not say */
  resetAt: number;
  /** length of the window; without it there is no pace */
  minutes?: number;
}

export type Pace = 'ahead' | 'on' | 'under';

/** Share of the window still to come, 0..1: where the bar would end at an even pace. */
export function timeLeft(w: Clocked, now: number): number | null {
  if (!w.resetAt || !w.minutes) return null;
  return Math.max(0, Math.min(1, (w.resetAt - now) / (w.minutes * 60_000)));
}

/** Spending against the clock, over all the accounts that have one; within five points counts as even. */
export function paceOf(list: Clocked[], now: number): Pace | null {
  const gaps = list.flatMap((w) => {
    const t = timeLeft(w, now);
    return t === null ? [] : [(t - w.left) * 100];
  });
  if (!gaps.length) return null;
  const gap = gaps.reduce((s, v) => s + v, 0) / gaps.length;
  return gap > 5 ? 'ahead' : gap < -5 ? 'under' : 'on';
}

/** The next reset that gives something back, in points of the whole pool. */
export function nextRefill(list: Clocked[], now: number): { percent: number; at: number } | null {
  const next = list
    .map((w) => ({ percent: Math.round(((1 - w.left) * 100) / list.length), at: w.resetAt }))
    .filter((r) => r.at > now && r.percent > 0)
    .sort((a, b) => a.at - b.at)[0];
  return next ?? null;
}
