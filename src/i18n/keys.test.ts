import { afterEach, describe, expect, it } from 'vitest';
import { en } from './en';
import { ru } from './ru';
import { setLocale, t } from '.';
import { ENCOUNTERS, INSPECTIONS, CHECKS } from '../game/content/encounters';
import { BEAT_COUNT, BULLETINS, CHARACTERS, CONTACTS, DESTINATIONS, DESTINATION_IDS, EVIDENCE, EVIDENCE_IDS, OFFICERS } from '../game/content/world';
import { QUEUES } from '../game/content/queues';
import { CHECKPOINTS } from '../game/types';

/** Every key the content can ask for. */
function contentKeys(): string[] {
  const keys: string[] = [];
  for (const e of ENCOUNTERS) {
    keys.push(`enc.${e.id}.q`);
    for (const a of e.approaches) keys.push(`enc.${e.id}.${a.id}.label`, `enc.${e.id}.${a.id}.reaction`);
    // A worded answer has its own reaction (Approach.worded).
    for (const a of e.approaches) for (const w of [a.worded ?? []].flat()) keys.push(`enc.${e.id}.${a.id}.${w.key}.reaction`);
  }
  for (const i of INSPECTIONS) {
    keys.push(`insp.${i.id}.q`);
    for (const a of i.approaches) keys.push(`insp.${i.id}.${a.id}.label`, `insp.${i.id}.${a.id}.reaction`);
    // The build-up (dap.17): the reminder, the progression lines and each result's line.
    keys.push(`insp.${i.id}.remind`);
    for (let n = 1; n <= i.steps; n++) keys.push(`insp.${i.id}.step.${n}`);
    for (const r of i.results) keys.push(`insp.${i.id}.result.${r.result}`);
  }
  for (const c of Object.values(CHECKS)) {
    keys.push(`check.${c.id}.title`);
    for (const k of c.cases) keys.push(`check.${c.id}.${k.result}`, `check.${c.id}.hint.${k.result}`);
    keys.push(`check.${c.id}.clear`);
    // A check in stages: an observation per result, and its own words for each answer.
    if (c.explain) {
      for (const k of c.cases) keys.push(`check.${c.id}.observe.${k.result}`);
      keys.push(`check.${c.id}.wait.label`, `check.${c.id}.ask.label`, `check.${c.id}.ask.detail`);
      keys.push(`check.${c.id}.explain.label`, `check.${c.id}.explain.detail`, `check.${c.id}.explain.reaction`);
    }
  }
  for (const ch of Object.values(CHARACTERS)) {
    keys.push(`char.${ch.id}.name`, `char.${ch.id}.blurb`, `char.${ch.id}.role`, `char.${ch.id}.advantage`, `char.${ch.id}.complication`);
    for (const b of ch.background) keys.push(`bg.${b}`, `bg.${b}.short`);
    for (const c of ch.contacts) keys.push(`contact.${c}`, `contact.${c}.note`);
  }
  for (const c of Object.values(CONTACTS)) {
    keys.push(`contact.${c.id}.can`);
    for (const topic of c.abilities) keys.push(`contact.${c.id}.can.${topic}`);
  }
  for (const id of EVIDENCE_IDS) keys.push(`ev.${id}.name`, `ev.${id}.desc`, `ev.${id}.label`);
  for (const id of EVIDENCE_IDS) for (const topic of EVIDENCE[id].topics) keys.push(`topic.${topic}.helps`);
  for (const b of BULLETINS) keys.push(`bulletin.${b}`, `bulletin.${b}.cue`);
  for (const d of DESTINATION_IDS) {
    keys.push(`destination.${d}.name`, DESTINATIONS[d].town);
    for (const r of DESTINATIONS[d].requirements) keys.push(r.briefing);
  }
  for (const cp of CHECKPOINTS) {
    keys.push(`checkpoint.${cp}`, `officer.${cp}`, `officer.${cp}.priority`);
    if (OFFICERS[cp].reactions.length) keys.push(`officer.${cp}.flags`);
    for (let n = 0; n < BEAT_COUNT; n++) keys.push(`beat.${cp}.${n}`);
  }
  QUEUES.forEach((beats, n) => {
    keys.push(`queue.${n}.go`);
    for (const b of beats) keys.push(b.key, ...(b.from ? [`msg.from.${b.from}`] : []));
  });
  // The title with a saved run, and the ending's next steps.
  keys.push('ui.resume', 'ui.newCrossing', 'ui.retry', 'ui.continueTo', 'ui.pickLevel');
  return keys;
}

describe('English text', () => {
  it('has every key the content uses', () => {
    expect(contentKeys().filter((k) => !(k in en))).toEqual([]);
  });

  // The queue screen always has a phone panel under the scene, so every queue opens on the phone.
  it('has one queue per checkpoint, each opening on the phone', () => {
    expect(QUEUES).toHaveLength(CHECKPOINTS.length);
    for (const beats of QUEUES) expect(beats[0].kind).toBe('phone');
  });

  it('keeps button labels short', () => {
    const long = Object.entries(en).filter(([k, v]) => k.endsWith('.label') && v.split(/\s+/).length > 12);
    expect(long).toEqual([]);
  });

  it('keeps questions under 35 words', () => {
    const long = Object.entries(en).filter(([k, v]) => k.endsWith('.q') && v.split(/\s+/).length > 35);
    expect(long).toEqual([]);
  });

  // Time is hours until the last bus, never an abstract unit: "2 time", "{n} time",
  // "1 extra time" and "time left" all fail. "Home in time" is not a unit and passes.
  it('counts time in hours, never as a unit', () => {
    const unit = /(\d|\})\s+(extra\s+|more\s+)?time\b|\btime\s+(left|remaining)\b|\btokens?\b/i;
    // The one exception is the ending's row label Yury worded (ending review, 2026-11-10),
    // whose value beside it reads in hours: "Time left at border exit" over "5 hours".
    expect(en['ui.timeLeftRow']).toBe('Time left at border exit');
    expect(Object.entries(en).filter(([k, v]) => k !== 'ui.timeLeftRow' && unit.test(v))).toEqual([]);
  });

  // One clock only: the mission card sets up the last bus, not days of leave (BeginStep).
  it('sets up the last bus on the mission card', () => {
    expect(en['ui.lastBus#other']).toMatch(/^Last bus/);
    expect(en['ui.lastBus#other']).toContain('{n} hours');
    expect(en['ui.allowTravel#other']).toContain('{n} hours');
    for (const k of ['mission.title', 'mission.body', 'ui.lastBus#other', 'ui.allowTravel#other']) expect(en[k]).not.toMatch(/days of leave/);
  });

  // The final check says Before you cross; Begin the crossing is only the button (g0q.3).
  it('heads the final check Before you cross', () => {
    expect(en['ui.beforeYouCross']).toBe('Before you cross');
    expect(Object.values(en).filter((v) => v === 'Begin the crossing')).toHaveLength(1);
  });

  // A count is a plural key, `<key>#<CLDR category>`, read by t(key, { n }) through
  // Intl.PluralRules. Every one has the #other form t() falls back to, and any text
  // with {n} is one, so a number never lands in a sentence that cannot agree with it.
  describe.each([['en', en], ['ru', ru]] as const)('%s plural keys', (_, table) => {
    it('use CLDR category names', () => {
      expect(Object.keys(table).filter((k) => k.includes('#') && !/#(zero|one|two|few|many|other)$/.test(k))).toEqual([]);
    });

    it('each have an #other form', () => {
      const bases = Object.keys(table).filter((k) => k.includes('#')).map((k) => k.slice(0, k.indexOf('#')));
      expect([...new Set(bases)].filter((b) => !(`${b}#other` in table))).toEqual([]);
    });

    it('hold every text that takes {n}', () => {
      expect(Object.entries(table).filter(([k, v]) => v.includes('{n}') && !k.includes('#')).map(([k]) => k)).toEqual([]);
    });

    it('never share a name with a plain key', () => {
      const bases = new Set(Object.keys(table).filter((k) => k.includes('#')).map((k) => k.slice(0, k.indexOf('#'))));
      expect([...bases].filter((b) => b in table)).toEqual([]);
    });
  });

  it("states every officer's priority in one sentence", () => {
    for (const cp of CHECKPOINTS) {
      expect(en[`officer.${cp}.priority`], cp).toBeTruthy();
      expect(en[`officer.${cp}.priority`].split(/(?<=[.!?])\s+/), cp).toHaveLength(1);
    }
  });

  // Visible officer mood is deferred (docs/plan.md, fsx.10): no text names one.
  it('shows no officer mood word', () => {
    const mood = /\b(calm|wary|cold)\b/i;
    expect(Object.entries(en).filter(([k, v]) => k.startsWith('officer.') && mood.test(v))).toEqual([]);
    expect(Object.keys(en).filter((k) => /mood/i.test(k))).toEqual([]);
  });

  it('uses no em dashes', () => {
    expect(Object.entries(en).filter(([, v]) => v.includes('—'))).toEqual([]);
  });
});

/** A plural key's base (`ui.hours` for `ui.hours#few`), or the key itself. */
const baseOf = (k: string) => (k.includes('#') ? k.slice(0, k.indexOf('#')) : k);
/** The vars a text fills, a Russian case form counted as its var: `{contact@dat}` is `contact`. */
const varsOf = (s: string) => [...new Set([...s.matchAll(/\{(\w+)(?:@\w+)?\}/g)].map((m) => m[1]))].sort().join();
/**
 * The Russian case forms (docs/i18n/glossary-ru.md) and the keys each var that takes
 * one can hold, so a form used in a sentence exists for every id it can be filled with.
 */
const CASES = ['gen', 'dat', 'acc', 'loc'];
const CASED_VARS: Record<string, RegExp> = { contact: /^contact\.[^.]+$/, desk: /^checkpoint\.[^.]+$/ };

// Russian is complete, not a fallback (border_crossing_game-cmb.2): the same keys as
// English, the same {vars}, and the three Russian counts wherever English counts.
describe('Russian text', () => {
  afterEach(() => setLocale('en'));

  it('has every English key', () => {
    const missing = Object.keys(en).filter((k) => (k.includes('#') ? !(`${baseOf(k)}#other` in ru) : !(k in ru)));
    expect(missing).toEqual([]);
  });

  it('has no key English lacks, apart from case forms', () => {
    const extra = Object.keys(ru).filter((k) => {
      if (k.includes('@')) {
        const [key, form] = k.split('@');
        return !(key in en) || !CASES.includes(form);
      }
      return k.includes('#') ? !(`${baseOf(k)}#other` in en) : !(k in en);
    });
    expect(extra).toEqual([]);
  });

  // English #one means the words change with the count, so Russian needs 1 час, 2 часа, 5 часов and 1,5 часа.
  it('has every Russian plural form where English counts', () => {
    const counted = [...new Set(Object.keys(en).filter((k) => k.endsWith('#one')).map(baseOf))];
    const forms = counted.flatMap((b) => ['one', 'few', 'many', 'other'].map((c) => `${b}#${c}`));
    expect(forms.filter((k) => !(k in ru))).toEqual([]);
  });

  it('fills the same vars as English', () => {
    const differ = Object.keys(ru)
      .filter((k) => !k.includes('@'))
      .filter((k) => varsOf(ru[k]) !== varsOf(en[k] ?? en[`${baseOf(k)}#other`]));
    expect(differ).toEqual([]);
  });

  it('has each case form it uses, for every id the var can hold', () => {
    const missing: string[] = [];
    for (const v of Object.values(ru))
      for (const [, name, form] of v.matchAll(/\{(\w+)@(\w+)\}/g)) {
        const family = CASED_VARS[name];
        if (!family || !CASES.includes(form)) {
          missing.push(`{${name}@${form}}`);
          continue;
        }
        for (const k of Object.keys(en).filter((key) => family.test(key))) if (!(`${k}@${form}` in ru)) missing.push(`${k}@${form}`);
      }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('reads a case form in Russian and the plain key in English', async () => {
    expect(t('change.contact.name', { contact: 'cousin' })).toBe('You named your cousin Ilya.');
    await setLocale('ru');
    expect(t('change.contact.name', { contact: 'cousin' })).toBe('Вы назвали двоюродного брата Илью.');
    expect(t('change.contact.number', { contact: 'mother', desk: 'customs' })).toBe('Номер мамы теперь есть на таможне.');
    expect(t('ui.hours', { n: 21 })).toBe('21\u00a0час');
    expect(t('ui.hours', { n: 3 })).toBe('3\u00a0часа');
    expect(t('ui.hours', { n: 11 })).toBe('11\u00a0часов');
  });
});
