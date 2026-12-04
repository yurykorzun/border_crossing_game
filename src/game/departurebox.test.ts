// On the way out you carry your father's empty medicine box (enc.d_out), not his medicine.
// So when a Departure run loses it, the change line, the documents panel and the
// supervisor's "Ask to return" name the empty box, in English and in Russian.
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, setStory, t } from '../i18n';
import { en } from '../i18n/en';
import { ru } from '../i18n/ru';
import { BOT_STYLES, playRun } from './bots';
import { changeLines } from './consequence';
import { choices, newRun, step } from './engine';
import { eventsBetween } from './play';
import { transcriptOf, transcriptText } from './transcript';
import type { GameEvent } from './play';
import type { RunState } from './types';
import { allSetups } from './walk';

const BOX_KEYS = ['change.medicine', 'ui.medicineLostDesc', 'insp.s_medicine.withdraw.label'];
// The rest of s_medicine, the cost line, the lost tag, the ending line and the supervisor's notes (cmb.11).
const MORE_BOX_KEYS = [
  'insp.s_medicine.q',
  'insp.s_medicine.surrender.label',
  'insp.s_medicine.surrender.reaction',
  'insp.s_medicine.wait.reaction',
  'insp.s_medicine.withdraw.reaction',
  'ui.line.medicine',
  'ui.medicineLost',
  'ending.line.medicineLost.title',
  'supervisor.announce.medicine',
  'supervisor.announce.medicine.reopened',
  'supervisor.instead.medicine',
];
const ALL_KEYS = [...BOX_KEYS, ...MORE_BOX_KEYS];

afterEach(async () => {
  setStory(undefined);
  await setLocale('en');
});

/**
 * The first bot run on the way out that ends without the box, replayed (step() is seeded),
 * with the state at its s_medicine inspection and the events of every step.
 */
function lostBoxRun() {
  for (const setup of allSetups('departure'))
    for (const style of BOT_STYLES) {
      const run = playRun(style, setup);
      if (run.final.medicine) continue;
      let s = newRun(setup);
      let at: RunState | undefined;
      const events: GameEvent[] = [];
      for (const a of run.actions) {
        if (s.screen.kind === 'inspection' && s.screen.id === 's_medicine') at = s;
        const n = step(s, a);
        events.push(...eventsBetween(s, n, a));
        s = n;
      }
      if (at) return { setup, run, at, events };
    }
  return undefined;
}

describe('the empty medicine box on the way out', () => {
  it('has a departure: override in English and Russian for every line about losing it', () => {
    for (const key of BOX_KEYS) {
      expect(en[`departure:${key}`], key).toMatch(/empty medicine box/);
      expect(ru[`departure:${key}`], key).toMatch(/коробк/);
      expect(ru[`departure:${key}`], key).not.toBe(ru[key]);
    }
    for (const key of MORE_BOX_KEYS) {
      expect(en[`departure:${key}`], key).toMatch(/\bbox\b|\blabel\b/i);
      expect(en[`departure:${key}`], key).not.toMatch(/cool bag|prescription/);
      expect(ru[`departure:${key}`], key).toMatch(/коробк|этикетк/i);
      expect(ru[`departure:${key}`], key).not.toBe(ru[key]);
    }
  });

  it('shows the box lines in a Departure run that loses it', async () => {
    const found = lostBoxRun();
    expect(found, 'a Departure bot run that loses the box at s_medicine').toBeDefined();
    if (!found) return;
    const { setup, run, at, events } = found;
    const text = transcriptText(transcriptOf(run, setup));
    // The transcript reads the inspection's answers and the change line; the documents panel is checked with t() below.
    expect(text).toContain(en['departure:insp.s_medicine.withdraw.label']);
    expect(text).toContain(en['departure:insp.s_medicine.q']);
    expect(text).not.toContain(en['insp.s_medicine.q']);
    expect(text).toContain(en['departure:change.medicine']);
    expect(text).not.toContain(en['insp.s_medicine.withdraw.label']);
    expect(text).not.toContain(en['change.medicine']);

    setStory('departure');
    expect(changeLines(events, 'cousin').map((l) => l.key)).toContain('change.medicine');
    expect(choices(at).some((o) => o.approach.kind === 'withdraw')).toBe(true);
    for (const key of ALL_KEYS) expect(t(key)).toBe(en[`departure:${key}`]);
    await setLocale('ru');
    for (const key of ALL_KEYS) expect(t(key)).toBe(ru[`departure:${key}`]);

    // Arrival keeps its own wording about the medicine.
    setStory('arrival');
    for (const key of ALL_KEYS) expect(t(key)).toBe(ru[key]);
  });
});
