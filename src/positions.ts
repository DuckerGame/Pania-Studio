/** Job positions shown instead of personal names, inferred from what a thread works on. Tags show the short form. */
export const LEAD = 'TL';
const HELPER = 'Asst.';
const GAME = 'GDEV';
const SERVER = 'BE';
const WEB = 'FE';
const TOOLS = 'TOOL';
const GENERAL = 'DEV';

/** What the short forms stand for; the agent sheet spells them out. */
const TITLES: Record<string, string> = {
  [LEAD]: 'Team Lead',
  [GAME]: 'Game Developer',
  [SERVER]: 'Backend Developer',
  [WEB]: 'Frontend Developer',
  [TOOLS]: 'Tools Developer',
  [GENERAL]: 'Developer',
  SEC: 'Security Engineer',
  CR: 'Code Reviewer',
  QA: 'Quality Assurance',
  LD: 'Level Designer',
  ART: 'Game Artist',
  AUD: 'Audio Designer',
  GD: 'Game Designer',
  DBA: 'Database Administrator',
  OPS: 'DevOps Engineer',
  TW: 'Technical Writer',
  UX: 'UX/UI Designer',
  DA: 'Data Analyst',
  MOB: 'Mobile Developer',
};

/** First match wins: specialist work before the general developer positions. */
const BY_TASK: [RegExp, string][] = [
  [/\b(security|vulnerabilit(y|ies)|hack|virus|backdoor|harden(ing)?)\b|ความปลอดภัย|ช่องโหว่|ไวรัส/, 'SEC'],
  [/\b(code review|review|audit)\b|ตรวจโค้ด|รีวิว/, 'CR'],
  [/\b(tests?|testing|qa)\b|ทดสอบ/, 'QA'],
  [/\b(maps?|tiles?|tilesets?|terrain)\b|แผนที่/, 'LD'],
  [/\b(art|artwork|characters?|sprites?|textures?|animations?|blender|outfits?|costumes?)\b|ตัวละคร|โมเดล|รูปภาพ|ภาพประกอบ|อนิเมชัน/, 'ART'],
  [/\b(music|audio|sounds?|sfx)\b|เสียง|เพลง|ดนตรี/, 'AUD'],
  [/\b(balance|balancing|economy|quests?|gameplay|game design)\b|สมดุล|เศรษฐกิจ|เควส/, 'GD'],
  [/\b(db|database|sql|sqlite|postgres|schema|migrations?)\b|ฐานข้อมูล/, 'DBA'],
  [/\b(ci|cd|deploy(ment)?|vps|terraform|docker|devops|infra(structure)?|release)\b|ติดตั้งเซิร์ฟเวอร์|ปล่อยเวอร์ชัน/, 'OPS'],
  [/\b(docs?|documentation|readme|copy|copywriting|translations?|localization|wiki)\b|เอกสาร|คู่มือ|แปลภาษา/, 'TW'],
  [/\b(ui|ux|dark mode|design|dashboard|hud|layout|theme)\b|หน้าจอ|ออกแบบ/, 'UX'],
  [/\b(analysis|analy[sz]e|analytics|report|research)\b|วิเคราะห์|วิจัย/, 'DA'],
  [/\b(ios|android|mobile|push notifications?)\b|มือถือ/, 'MOB'],
];
/** Tried on the task first, then on the project, so an untyped task still gets its team's position. */
const BY_AREA: [RegExp, string][] = [
  [/\b(website|web|landing page|seo)\b|เว็บ/, WEB],
  [/\b(server|backend|api|login|auth)\b|เซิร์ฟเวอร์/, SERVER],
  [/\b(client|godot|game)\b|เกม/, GAME],
  [/\b(studio|editor|tools?|tooling)\b|สตูดิโอ|เครื่องมือ/, TOOLS],
];

const match = (rules: [RegExp, string][], text: string) => rules.find(([rule]) => rule.test(text))?.[1];

/** "PaniaLand_Server" and "pania-server" read as separate words. */
const words = (text: string) => text.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();

export function inferPosition(task: string, project = ''): string {
  return match(BY_TASK, words(task)) ?? match(BY_AREA, words(task)) ?? match(BY_AREA, words(project)) ?? GENERAL;
}

/** The position without the number that tells people with the same one apart. */
const plain = (name: string) => name.replace(/ \d+$/, '');

/** Keeps `name` while it still fits the work; otherwise the position, numbered from the second person on. */
function seat(position: string, used: ReadonlySet<string>, name?: string) {
  if (name && plain(name) === position) return name;
  let n = 1;
  while (used.has(n === 1 ? position : `${position} ${n}`)) n++;
  return n === 1 ? position : `${position} ${n}`;
}

/** What a thread is called in the office. `used` are the others' names, `name` the one it has now. */
export const positionName = (task: string, project: string, used: ReadonlySet<string>, name?: string) => seat(inferPosition(task, project), used, name);

/** "QA 2" is a second person in quality assurance, "Asst. QA" their assistant: the position in words, for tooltips. */
export function positionTitle(name: string) {
  const top = plain(name);
  if (top === HELPER) return 'Assistant';
  const own = top.startsWith(`${HELPER} `) ? top.slice(HELPER.length + 1) : top;
  const title = TITLES[own];
  return !title ? '' : own === top ? title : `Assistant ${title}`;
}

/** A subagent is the assistant of the thread that started it; helpers of helpers keep the position at the top. */
export function assistantName(parent: string | undefined, used: ReadonlySet<string>, name?: string) {
  const top = plain(parent ?? '');
  return seat(top.startsWith(HELPER) ? top : `${HELPER} ${top}`.trim(), used, name);
}
