// The term rules from the proofreading pass (docs/research/2026-11-09-proofreading.md),
// locked so new content cannot drift: hours not time, Scrutiny n/3, one spelling per
// name, no em dashes, every sentence starts with a capital, US spelling outside quoted speech.
import { describe, expect, it } from 'vitest';
import { en } from './en';
import { ru } from './ru';
import glossaryDoc from '../../docs/i18n/glossary-ru.md?raw';

/** Short words like "mark", "mother" or "and" (or "letter", "your mother's letter"), inserted mid-sentence, so they may start lowercase. */
const isFragment = (key: string) =>
  /^contact\.[^.]+$/.test(key) || /^ev\.[^.]+\.(short|the)$/.test(key) || ['ui.exposed', 'ui.protected', 'ui.used', 'ui.and'].includes(key) ||
  // Another relative in the contacts line, listed mid-line like a contact: "On file: your mother and another relative."
  key === 'ending.axis.contacts.relative' ||
  // The question a carried claim answered, quoted mid-line: "Asked why you came".
  /^file\.context(\.|$)/.test(key) ||
  // What an answer that was an act did, mid-line: "Asked where you would stay, you gave your mother's address."
  /^did\./.test(key) ||
  // A desk named mid-sentence: "already confirmed at passport control" (the deskAt var).
  /^checkpoint\.[^.]+\.at$/.test(key) ||
  // A tabletop card's condition, read mid-line: "Only as Mark, with your brother abroad not on file".
  /^tabletop\.part\./.test(key);

/** The names, from the contacts table (contact.* values) plus the one place name. */
const NAMES: string[] = [
  ...new Set(
    Object.entries(en)
      .filter(([k]) => /^contact\.[^.]+$/.test(k))
      .flatMap(([, v]) => v.match(/\b[A-Z][a-z]+\b/g) ?? []),
  ),
  'Halden',
  'Central',
];
/** Names too short for an edit-distance check ("Tom" is one letter from "to"), so their known misspellings. */
const SHORT_NAME_VARIANTS: Record<string, string[]> = { Tom: ['Thom', 'Tomm', 'Tomas', 'Thomas', 'Tommy'] };

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const TIME_AS_UNIT = [
  /\btimes? (left|remaining)\b/i,
  /\{\w+\} times?\b/i,
  /\b\d+ times? (left|remaining|lost)\b/i,
  /\b(more|extra|less|lose|loses|lost|cost|costs|take|takes|spend|spends|no) time\b/i,
  /\{\w+\} minutes?\b/i,
  /\bminutes? (left|remaining)\b/i,
  // A label like "Time: {n}" or "Minutes: 3", where the word is the counter's unit.
  /\b(time|minutes?)\s*:/i,
];

/**
 * Labels Yury worded himself, whose value is shown in hours next to them: the ending's
 * "Time left at border exit" over "5 hours" (ending review, 2026-11-10). Only these keys.
 */
const TIME_LABELS = ['ui.timeLeftRow'];

/** The value with each {var} filled, so "{contact} has..." is checked as the player reads it. */
function rendered(value: string): string {
  return value
    .replace(/\{contact\}/g, en['contact.mother'])
    .replace(/\{card\}/g, en['ev.hotel.name'])
    .replace(/\{fact\}/g, en['fact.employer'])
    .replace(/\{claim\}/g, en['claim.shortTrip'])
    .replace(/\{name\}/g, en['char.lena.name'])
    .replace(/\{\w+\}/g, '2');
}

/** Every term-rule problem in one string. Empty means clean. */
function termProblems(key: string, value: string): string[] {
  const out: string[] = [];
  for (const re of TIME_AS_UNIT) if (!TIME_LABELS.includes(key) && re.test(value)) out.push(`time used as a unit (${re})`);

  for (const w of ['Noticed', 'Watchful']) if (new RegExp(`\\b${w}\\b`, 'i').test(value)) out.push(`old scrutiny word "${w}"`);
  for (const m of value.matchAll(/(\{\w+\}|\d+)\/(\{max\}|3)(?!\d)/g))
    if (!value.slice(0, m.index).endsWith('Scrutiny ')) out.push(`"${m[0]}" without "Scrutiny " before it`);

  for (const word of value.match(/[A-Za-z]+/g) ?? []) {
    for (const name of NAMES) {
      const w = word.toLowerCase();
      const n = name.toLowerCase();
      if (w === n) continue;
      if (n.length >= 4 && distance(w, n) === 1) out.push(`"${word}" looks like a misspelling of ${name}`);
      if ((SHORT_NAME_VARIANTS[name] ?? []).some((v) => v.toLowerCase() === w)) out.push(`"${word}" is not how ${name} is spelled`);
    }
  }
  if (/halden(?!\s+central)/i.test(value)) out.push('"Halden" without "Central"');

  if (value.includes('—')) out.push('em dash');
  if (value.includes('--')) out.push('"--"');

  // US English in UI and narration. Quoted speech is a character's own voice, so it is left out.
  const narration = value.replace(/["“][^"”]*["”]/g, '');
  if (/\bgrey\b/i.test(narration)) out.push('"grey" in narration (US English: gray)');
  if (/\bin hospital\b/i.test(narration)) out.push('"in hospital" in narration (US English: in the hospital)');

  const text = rendered(value);
  if (!isFragment(key) && /^["“]?[a-z]/.test(text)) out.push(`starts lowercase: "${text.slice(0, 20)}"`);
  const mid = text.match(/[.!?]["”]?\s+["“]?[a-z]\w*/);
  if (mid) out.push(`sentence starts lowercase: "${mid[0]}"`);
  return out;
}

describe('English terms', () => {
  it('names come from the contacts table', () => {
    expect(NAMES).toEqual(expect.arrayContaining(['Ilya', 'Tom', 'Halden', 'Central']));
  });

  it('every string follows the term rules', () => {
    const bad = Object.entries(en)
      .map(([k, v]) => [k, termProblems(k, v)] as const)
      .filter(([, p]) => p.length);
    expect(bad).toEqual([]);
  });

  // The checker itself, so a rule that silently stops matching shows up here.
  it.each([
    ['time used as a unit', 'ui.x', '{n} time remaining'],
    ['time used as a unit', 'ui.x', 'Every check costs time.'],
    ['time used as a unit', 'ui.x', 'Time left: 3'],
    ['time used as a unit', 'ui.x', 'Time: {n}'],
    ['time used as a unit', 'ui.x', 'Minutes: 3'],
    ['old scrutiny word', 'ui.x', 'Noticed'],
    ['old scrutiny word', 'ui.x', 'The officers are watchful.'],
    ['Scrutiny', 'ui.x', 'At 3/3 you are taken aside.'],
    ['misspelling of Ilya', 'ui.x', 'Your cousin Ilia calls.'],
    ['not how Tom', 'ui.x', 'Your brother Thomas calls.'],
    ['misspelling of Halden', 'ui.x', 'Welcome to Holden Central.'],
    ['"Halden" without', 'ui.x', 'Welcome to Halden.'],
    ['em dash', 'ui.x', 'Wait — then go.'],
    ['"--"', 'ui.x', 'Wait -- then go.'],
    ['"grey" in narration', 'ui.x', 'He copies your phone in a grey box.'],
    ['"in hospital" in narration', 'ui.x', 'Your father is in hospital.'],
    ['starts lowercase', 'ui.x', 'wait here.'],
    ['starts lowercase', 'ui.x', '{contact} is called in.'],
    ['sentence starts lowercase', 'ui.x', 'Wait. then go.'],
  ])('flags %s in %j', (problem, key, value) => {
    expect(termProblems(key, value).join('; ')).toContain(problem);
  });

  // Withdrawing is not a refusal: the passport comes back and nothing is stamped,
  // so the reaction must not mention a stamp (the ending is "You turned back").
  it('keeps stamps out of every withdraw reaction', () => {
    const withdraw = Object.entries(en).filter(([k]) => /^insp\.[^.]+\.withdraw\.reaction$/.test(k) || k === 'turnBack.reaction');
    expect(withdraw.map(([k]) => k).sort()).toEqual(
      ['insp.s_medicine.withdraw.reaction', 'insp.s_supervisor.withdraw.reaction', 'turnBack.reaction'],
    );
    expect(withdraw.filter(([, v]) => /stamp/i.test(v))).toEqual([]);
  });

  it('passes the clean forms', () => {
    for (const v of ['{n} hours remaining', 'Scrutiny 1/3.', 'Your cousin Ilya calls.', 'HALDEN CENTRAL', 'Home in time', 'Six times this year.'])
      expect(termProblems('ui.x', v)).toEqual([]);
    expect(termProblems('contact.mother', 'your mother')).toEqual([]);
    // A character may keep their own voice inside quoted speech.
    expect(termProblems('ui.x', '"He is in hospital, in a grey room," she says.')).toEqual([]);
  });
});

// ── Russian (border_crossing_game-cmb.2): every term as docs/i18n/glossary-ru.md locks it.

type GlossaryRow = { en: string; ru: string; key: string; not: string[] };

/** The rows of every `| English | Русский | Key | Not |` table in the glossary. */
function glossaryRows(markdown: string): GlossaryRow[] {
  const rows: GlossaryRow[] = [];
  let inTable = false;
  for (const line of markdown.split('\n')) {
    const cells = line.trim().startsWith('|') ? line.trim().slice(1, -1).split('|').map((c) => c.trim()) : undefined;
    if (!cells) inTable = false;
    else if (cells.join('|') === 'English|Русский|Key|Not') inTable = true;
    else if (inTable && !/^-+$/.test(cells[0]))
      rows.push({ en: cells[0], ru: cells[1], key: cells[2], not: cells[3] ? cells[3].split(',').map((w) => w.trim()) : [] });
  }
  return rows;
}

const GLOSSARY = glossaryRows(glossaryDoc);

/** A Russian word on its own, since \b does not see Cyrillic letters. */
const ruWord = (w: string) => new RegExp(`(?<![а-яёА-ЯЁ])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![а-яёА-ЯЁ])`, 'i');

/** The value as the player reads it, each {var} filled with a Russian sample of its own case. */
function ruRendered(value: string): string {
  return value
    .replace(/\{contact(?:@(\w+))?\}/g, (_, c?: string) => ru[c ? `contact.mother@${c}` : 'contact.mother'])
    .replace(/\{desk@(\w+)\}/g, (_, c: string) => ru[`checkpoint.customs@${c}`])
    .replace(/\{deskAt\}/g, ru['checkpoint.customs.at'])
    .replace(/\{contactMine\}/g, ru['contact.cousin.mine'])
    .replace(/\{cardThe\}/g, ru['ev.hospitalNote.the'])
    .replace(/\{did\}/g, ru['did.p_host.mother'])
    .replace(/\{fact\}/g, ru['fact.employer'])
    .replace(/\{claim\}/g, ru['claim.shortTrip'])
    .replace(/\{name\}/g, ru['char.lena.name'])
    .replace(/\{\w+(?:@\w+)?\}/g, '2');
}

/**
 * Common words that Russian says by context, so a line that has the English word may rightly
 * use another Russian one: "on file" is also «в базе», "flagged" is also «пометили», a desk is
 * named by its checkpoint, "a local officer" is «участковый», "departure date" is «дата отъезда».
 * Their spelling is still locked by the row's key and "Not" words.
 */
const CONTEXT_WORDS = new Set([
  'file (your border record)', 'Your file', 'flag, flagged', 'Flagged', "desk (a checkpoint's counter)", 'Customs',
  'Clerk (passport, she)', 'Officer (interview, he)', 'Supervisor (she)', 'Secondary inspection', 'your mother',
  'Arrival', 'Departure',
]);

/**
 * A word's stem, so «сумке-холодильнике» and «сумку-холодильник» both carry «сумк» and «холодильник».
 * It keeps at least three letters (or the whole short word), because a stem cut to «Ил» from «Илья»
 * would check nothing: «Илью» keeps «Иль».
 */
const ruStem = (w: string) => {
  const cut = w.replace(/[аеёиоуыэюяйь]+$/i, '');
  return cut.length >= 3 ? cut : w.slice(0, 3);
};

/**
 * Where English names a glossary term, the Russian twin must name it as the glossary spells
 * it (every word's stem), so a term is locked in every line that uses it, not only at its key.
 */
function twinDrift(enTable: Record<string, string>, ruTable: Record<string, string>): string[] {
  const out: string[] = [];
  for (const row of GLOSSARY) {
    if (CONTEXT_WORDS.has(row.en) || row.en.includes('{') || row.ru.includes('{')) continue;
    const term = row.en.replace(/\(.*?\)/g, '').trim();
    const named = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const stems = row.ru.split(/[\s,-]+/).map(ruStem).filter(Boolean).map((s) => s.toLowerCase());
    for (const [k, v] of Object.entries(enTable))
      if (ruTable[k] !== undefined && named.test(v) && !stems.every((s) => ruTable[k].toLowerCase().includes(s)))
        out.push(`${k}: "${ruTable[k]}" does not name ${row.en} as «${row.ru}»`);
  }
  return out;
}

/** Every Russian rule problem in one string. Empty means clean. */
function ruProblems(key: string, value: string): string[] {
  const out: string[] = [];
  for (const row of GLOSSARY)
    for (const w of row.not) if (ruWord(w).test(value)) out.push(`"${w}" is not the glossary's word for ${row.en} (${row.ru})`);
  if (value.includes('"')) out.push('straight quotes, not «ёлочки»');
  if (value.includes('--')) out.push('"--"');
  if (/\S—|—\S/.test(value)) out.push('a dash without spaces');
  if (/[A-Za-z]/.test(value.replace(/\{\w+(?:@\w+)?\}/g, ''))) out.push('Latin letters');
  // Hours are counted in hours, as in English; "Осталось времени" is only the ending's row label over "5 часов".
  if (/(\d|\})\s+(единиц[а-яё]*\s+)?времени/i.test(value) || (key !== 'ui.timeLeftRow' && /осталось времени/i.test(value)))
    out.push('time used as a unit');
  const text = ruRendered(value);
  // A case form is a word for inside a sentence, like the English fragments.
  if (!isFragment(key) && !key.includes('@') && /^[«„]?[а-яё]/.test(text)) out.push(`starts lowercase: "${text.slice(0, 20)}"`);
  const mid = text.match(/[.!?][»“]?\s+[«„]?[а-яё]+/);
  if (mid) out.push(`sentence starts lowercase: "${mid[0]}"`);
  return out;
}

describe('Russian terms', () => {
  it('reads the glossary tables', () => {
    expect(GLOSSARY.length).toBeGreaterThan(40);
    expect(GLOSSARY.find((r) => r.en === 'Scrutiny')).toMatchObject({ ru: 'Внимание', key: 'ui.scrutiny' });
  });

  it('spells every glossary term as the glossary does', () => {
    // The glossary writes a plain space where ru.ts joins a number and its unit with   (units.test.ts).
    const drift = GLOSSARY.filter((r) => r.key && (ru[r.key] ?? '').replace(/ /g, ' ') !== r.ru).map((r) => `${r.key}: "${ru[r.key]}", glossary "${r.ru}"`);
    expect(drift).toEqual([]);
  });

  it('names every glossary term as the glossary does wherever English names it', () => {
    // A renamed row would drop out of CONTEXT_WORDS silently and be checked strictly, or the other way round.
    expect([...CONTEXT_WORDS].filter((w) => !GLOSSARY.some((r) => r.en === w))).toEqual([]);
    expect(twinDrift(en, ru)).toEqual([]);
  });

  // The cross-language check itself, on a term with no key (cool bag) and a key's twin (the label).
  it.each([
    ['enc.c_medicine.q', '«Что в сумке-холодилнике?»', 'cool bag'],
    ['ev.employerLetter.label', 'Письмо с работы', 'Employer letter'],
    // A short name keeps a stem of its own, so its misspelling fails too.
    ['msg.0.1.lena', 'Не упоминай Иллю. Его уже допрашивали из-за того сбора.', 'Ilya'],
  ])('flags %s spelt %j', (key, value, term) => {
    expect(twinDrift(en, { ...ru, [key]: value }).join('; ')).toContain(`${key}: "${value}" does not name ${term}`);
  });

  it('every string follows the Russian rules', () => {
    const bad = Object.entries(ru)
      .map(([k, v]) => [k, ruProblems(k, v)] as const)
      .filter(([, p]) => p.length);
    expect(bad).toEqual([]);
  });

  // The same rule as English: withdrawing is not a refusal, so nothing is stamped.
  it('keeps stamps out of every withdraw reaction', () => {
    const withdraw = Object.entries(ru).filter(([k]) => /^insp\.[^.]+\.withdraw\.reaction$/.test(k) || k === 'turnBack.reaction');
    expect(withdraw).toHaveLength(3);
    expect(withdraw.filter(([, v]) => /печат|штамп/i.test(v))).toEqual([]);
  });

  // The checker itself, so a rule that silently stops matching shows up here.
  it.each([
    ['not the glossary', 'ui.x', 'Подозрение 2/3'],
    ['not the glossary', 'ui.x', 'Ваш брат Томас звонит.'],
    ['not the glossary', 'ui.x', 'Добро пожаловать в Хальден.'],
    ['straight quotes', 'ui.x', 'Он говорит: "Дальше".'],
    ['"--"', 'ui.x', 'Ждите -- потом идите.'],
    ['a dash without spaces', 'ui.x', 'Орвек—закрытый город.'],
    ['Latin letters', 'ui.x', 'Scrutiny {n}/{max}'],
    ['time used as a unit', 'ui.x', 'Осталось времени: 3'],
    ['time used as a unit', 'ui.x', '{n} единицы времени'],
    ['starts lowercase', 'ui.x', 'ждите здесь.'],
    ['starts lowercase', 'ui.x', '{contact} отвечает.'],
    ['sentence starts lowercase', 'ui.x', 'Ждите. потом идите.'],
  ])('flags %s in %j', (problem, key, value) => {
    expect(ruProblems(key, value).join('; ')).toContain(problem);
  });

  it('passes the clean forms', () => {
    for (const v of ['Внимание {n}/{max}', '«Орвек — закрытый город».', 'Вы назвали {contact@acc}.', 'Номер {contact@gen} теперь есть {desk@loc}.'])
      expect(ruProblems('ui.x', v)).toEqual([]);
    expect(ruProblems('contact.mother', 'мама')).toEqual([]);
  });
});
