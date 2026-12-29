import assert from 'node:assert/strict';
import test from 'node:test';
import { usageLimits, type LimitProvider, type LimitWindow } from '../server/limits.ts';
import { nextRefill, paceOf, timeLeft } from '../src/limits.ts';

const NOW = Date.parse('2026-12-29T12:00:00Z');
const H = 3600_000;
const at = (hours: number) => new Date(NOW + hours * H).toISOString();
const win = (id: string, kind: string, usedPercent: number, hours?: number, windowDurationMins = kind === 'session' ? 300 : 10_080): LimitWindow =>
  ({ id, kind, label: id, usedPercent, windowDurationMins, ...(hours === undefined ? {} : { resetsAt: at(hours) }) });
const provider = (driver: string, windows: LimitWindow[] | undefined, more: Partial<LimitProvider> = {}): LimitProvider =>
  ({ instanceId: driver, driver, displayName: driver, enabled: true, ...(windows ? { usageLimits: { windows } } : {}), ...more });
const read = (...list: LimitProvider[]) => usageLimits(list, () => 'cursor', NOW);

test('every provider has its own group, in the order of T3', () => {
  const { groups } = read(
    provider('antigravity', [win('3p-5h', 'session', 0), win('gemini-weekly', 'weekly', 0, 90), win('gemini-5h', 'session', 0, 5)]),
    provider('somethingNew', [win('a', 'weekly', 10, 1)]),
    provider('opencode', [win('a', 'weekly', 10, 1)]),
    provider('cursor', [win('totalPercentUsed', 'monthly', 5, 1), win('autoPercentUsed', 'monthly', 5, 1), win('apiPercentUsed', 'monthly', 5, 1)]),
    provider('claudeAgent', [win('seven_day', 'weekly', 7, 100), win('five_hour', 'session', 38, 3)]),
    provider('codex', [win('primary', 'weekly', 21, 100)]),
    provider('pi', [win('a', 'weekly', 10, 1)], { enabled: false }),
  );
  assert.deepEqual(groups.map((g) => g.id), ['codex', 'claude', 'cursor', 'opencode', 'antigravity', 'somethingNew']);
  const pools = (id: string) => groups.find((g) => g.id === id)!.pools.map((p) => p.id);
  assert.deepEqual(pools('claude'), ['claude-five-hour', 'claude-seven-day']);
  assert.deepEqual(pools('cursor'), ['cursor-autoPercentUsed', 'cursor-apiPercentUsed']);
  assert.deepEqual(pools('antigravity'), ['antigravity-gemini-5h', 'antigravity-gemini-weekly', 'antigravity-3p-5h']);
  // no reset time: neither a date in 1970 nor a pace
  assert.equal(groups.find((g) => g.id === 'antigravity')!.pools[2].resetAt, 0);
});

test('accounts of one provider are pooled, the next reset first', () => {
  const { groups } = read(
    provider('codex', [win('primary', 'weekly', 10, 140)], { instanceId: 'a', displayName: 'A' }),
    provider('codex', [win('secondary', 'weekly', 52, 20)], { instanceId: 'b', displayName: 'B' }),
  );
  assert.equal(groups.length, 1);
  const [pool] = groups[0].pools;
  assert.equal(groups[0].pools.length, 1);
  assert.deepEqual(pool.accounts!.map((a) => a.name), ['B', 'A']);
  assert.equal(Math.round(pool.left * 100), 69);
  assert.deepEqual(nextRefill(pool.accounts!, NOW), { percent: 26, at: NOW + 20 * H });
});

test('a spent week empties the session too', () => {
  const { groups } = read(provider('claudeAgent', [win('five_hour', 'session', 10, 3), win('seven_day', 'weekly', 100, 50)]));
  assert.equal(groups[0].pools[0].left, 0);
  assert.equal(groups[0].pools[0].resetAt, NOW + 50 * H);
});

test('providers without limits say why, or stay quiet', () => {
  const limits = (usageLimits: LimitProvider['usageLimits'], driver: string) => provider(driver, undefined, { usageLimits });
  const { groups, missing } = read(
    limits({ windows: [], needsUsageAccess: true }, 'opencode'),
    limits({ windows: [], unavailable: { reason: 'probeFailed' } }, 'grok'),
    limits({ windows: [], unavailable: { reason: 'unsupported' } }, 'muse'),
    provider('pi', undefined),
  );
  assert.deepEqual(groups, []);
  assert.deepEqual(missing.map((m) => [m.id, m.reason]), [['opencode', 'needs-access'], ['grok', 'unavailable'], ['pi', 'no-data']]);
});

test('pace compares what is left with the time left', () => {
  const week = (left: number, hours: number) => ({ left, resetAt: NOW + hours * H, minutes: 10_080 });
  assert.equal(timeLeft(week(1, 84), NOW), 0.5);
  assert.equal(timeLeft({ left: 1, resetAt: 0, minutes: 300 }, NOW), null);
  assert.equal(paceOf([week(0.4, 84)], NOW), 'ahead');
  assert.equal(paceOf([week(0.47, 84)], NOW), 'on');
  assert.equal(paceOf([week(0.8, 84)], NOW), 'under');
  assert.equal(paceOf([{ left: 0.2, resetAt: 0 }], NOW), null);
  assert.equal(nextRefill([week(1, 84)], NOW), null);
  assert.equal(nextRefill([week(0.2, -1)], NOW), null);
});
