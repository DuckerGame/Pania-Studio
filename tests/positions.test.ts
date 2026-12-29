import assert from 'node:assert/strict';
import test from 'node:test';
import { assistantName, inferPosition, LEAD, positionName, positionTitle } from '../src/positions.ts';

test('positions follow the task, then the project', () => {
  const cases: [string, string, string][] = [
    ['DB migration', 'Pania Client', 'DBA'],
    ['Fix CI', 'Pania Client', 'OPS'],
    ['ทดสอบระบบซื้อขาย', 'Pania Server', 'QA'],
    ['แก้แผนที่ Lumeria', '', 'LD'],
    ['ปรับ UI ร้านค้า', '', 'UX'],
    ['ปรับประสิทธิภาพ', 'Panialand-Server', 'BE'],
    ['Fix crash', 'Pania Client', 'GDEV'],
    ['Fix crash', 'PaniaWebsite', 'FE'],
    ['Something else', 'unknown', 'DEV'],
    // Parts of other words are not a match.
    ['Rebuild specific latest', '', 'DEV'],
  ];
  for (const [task, project, expected] of cases) assert.equal(inferPosition(task, project), expected, task);
});

test('people with the same position are numbered and keep their number', () => {
  assert.equal(positionName('Fix tests', '', new Set()), 'QA');
  assert.equal(positionName('QA', '', new Set(['QA'])), 'QA 2');
  assert.equal(positionName('QA', '', new Set(['QA', 'QA 3'])), 'QA 2');
  // the first one left, or the title changed within the same kind of work
  assert.equal(positionName('Testing', '', new Set(), 'QA 2'), 'QA 2');
  assert.equal(positionName('Deploy', '', new Set(['OPS']), 'QA 2'), 'OPS 2');
});

test('subagents are the assistants of the position that started them', () => {
  assert.equal(assistantName('GDEV 3', new Set()), 'Asst. GDEV');
  assert.equal(assistantName('GDEV', new Set(['Asst. GDEV'])), 'Asst. GDEV 2');
  assert.equal(assistantName('Asst. GDEV 2', new Set(['Asst. GDEV 2'])), 'Asst. GDEV');
  assert.equal(assistantName(undefined, new Set()), 'Asst.');
});

test('the short forms are spelled out', () => {
  assert.equal(positionTitle(LEAD), 'Team Lead');
  assert.equal(positionTitle('QA 2'), 'Quality Assurance');
  assert.equal(positionTitle('Asst. GDEV 3'), 'Assistant Game Developer');
  assert.equal(positionTitle('Asst.'), 'Assistant');
  assert.equal(positionTitle('Clara'), '');
  // every position a task can get has a title
  for (const task of ['security', 'review', 'tests', 'map', 'art', 'music', 'quest', 'database', 'deploy', 'docs', 'ui', 'report', 'ios', 'web', 'server', 'godot', 'tools', '?'])
    assert.notEqual(positionTitle(inferPosition(task)), '', task);
});
