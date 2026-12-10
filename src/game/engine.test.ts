// Rule, boundary, scenario, illegal-action, replay and save tests for the
// engine. The exhaustive walk lives in walk.test.ts; these pin single rules
// down with hand-built states so a failure names the rule that broke.

import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FOLLOW_UP_SLOT, check, choices, costsOf, destinationOf, endingFor, endingText, factIds, legalActions, loggedAt, newRun, noCost, options, pickForSlot, roleOf, rolesDealt, setupOf,
  slotCandidates, slotCard, step, travelOf,
} from './engine';
import { playRun, setupFor } from './bots';
import { StoryContent } from '../ui/parts';
import { t, tn } from '../i18n';
import { changeLines, eventKey } from './consequence';
import type { RunSetup } from './engine';
import { CONTENT_VERSION, playStep, replay, tryStep } from './play';
import type { Move } from './play';
import { load, save, freshSave } from './save';
import { nextRandom } from './rng';
import { allSetups, enforced, slotOrder } from './walk';
import { SAMPLE_FILES } from './carry';
import { DESTINATIONS, DESTINATION_IDS, EVIDENCE, EVIDENCE_IDS, HARMLESS_FACTS, packingFor, MAX_SCRUTINY, OFFICERS, SCRUTINY_AFTER_INSPECTION } from './content/world';
import { CHECKS, CONTRADICTIONS, CORE_CARDS, ENCOUNTERS, INCONSISTENCIES, INSPECTIONS } from './content/encounters';
import type { Action, DestinationId, Encounter, FactId, FactMap, RunState } from './types';

/** Facts the interview officer knows: the desk most fixtures here are at. */
const known = (...f: FactId[]): FactMap => Object.fromEntries(f.map((x) => [x, ['interview']]));

const lena: RunSetup = { character: 'lena', loadout: ['motherLetter', 'hotel', 'employerLetter'], bulletin: 'records', seed: 7 };
const at = (s: RunState, id: string, extra: Partial<RunState> = {}): RunState => ({
  ...s, reaction: null, screen: { kind: 'encounter', id }, seen: [...s.seen, id], ...extra,
});

const mark: RunSetup = { character: 'mark', loadout: ['deed', 'returnTicket', 'hotel', 'hospitalNote'], bulletin: 'customs', seed: 3 };

describe('the dealer composition (bzo.1)', () => {
  const card = (id: string, kind: Encounter['kind'], priority?: number): Encounter => ({ id, checkpoint: 'customs', kind, priority, approaches: [] });
  const routine = card('x_routine', 'routine', 9);
  const background = card('x_background', 'background', 5);
  const consequence = card('x_consequence', 'consequence', 0);
  const none = { routine: 0, background: 0, consequence: 0 };

  it('an eligible consequence card beats an unseen routine one, whatever their priority', () => {
    expect(pickForSlot([routine, consequence], none)?.id).toBe('x_consequence');
    expect(pickForSlot([routine, background, consequence], none)?.id).toBe('x_consequence');
    expect(pickForSlot([routine, background], none)?.id).toBe('x_background');
  });

  it('falls back in role order once the run has two of a role, and never runs dry while a card is left', () => {
    const all = [routine, background, consequence];
    // Two consequences dealt: background next.
    expect(pickForSlot(all, { routine: 2, background: 0, consequence: 2 })?.id).toBe('x_background');
    // Consequences and backgrounds full, routine short: routine.
    expect(pickForSlot(all, { routine: 0, background: 2, consequence: 2 })?.id).toBe('x_routine');
    // Every role full: the order starts again, consequence first.
    expect(pickForSlot(all, { routine: 2, background: 2, consequence: 2 })?.id).toBe('x_consequence');
    // The wanted role has no card: the next role that has one.
    expect(pickForSlot([routine], none)?.id).toBe('x_routine');
    expect(pickForSlot([background], { routine: 2, background: 2, consequence: 0 })?.id).toBe('x_background');
    expect(pickForSlot([], none)).toBeUndefined();
  });

  it('within a role, the higher priority wins, then content order', () => {
    const low = card('x_low', 'consequence', 1);
    const high = card('x_high', 'consequence', 3);
    const tie = card('x_tie', 'consequence', 3);
    expect(pickForSlot([low, high, tie], none)?.id).toBe('x_high');
  });

  it('a follow-up a check queued counts as a consequence, and every real card has a role', () => {
    expect(roleOf({ kind: 'followup' })).toBe('consequence');
    expect(rolesDealt(['p_purpose', 'f_lab', 'i_brother', 's_bag'])).toEqual({ routine: 1, background: 1, consequence: 1 });
    for (const e of ENCOUNTERS) expect(roleOf(e), e.id).toBeDefined();
  });

  // Mark at the interview after both core cards, with Tom on file and "no family abroad" said.
  const interview = (extra: Partial<RunState> = {}): RunState => ({
    ...newRun(mark), checkpoint: 2, slot: FOLLOW_UP_SLOT, seen: [...CORE_CARDS.interview],
    claims: ['noFamilyAbroad'], facts: known('brotherAbroad'), ...extra,
  });

  it('the interview slot deals the contradiction (a consequence) before the brother card (background)', () => {
    expect(slotCandidates(interview()).map((e) => e.id).sort()).toEqual(['i_brother', 'i_contradiction']);
    expect(slotCard(interview())?.id).toBe('i_contradiction');
  });

  it('with two consequences already dealt, the same desk falls back to the background card', () => {
    // c_shortTrip and the clarify challenge are consequences; only c_shortTrip uses a follow-up.
    const s = interview({ seen: ['c_shortTrip', 'i_clarify', ...CORE_CARDS.interview] });
    expect(rolesDealt(s.seen).consequence).toBe(2);
    expect(slotCard(s)?.id).toBe('i_brother');
  });

  it('the walk flags a slot deal that breaks the role order, whatever the engine ranks', () => {
    const dealt = (id: string, extra: Partial<RunState> = {}): RunState =>
      interview({ slot: FOLLOW_UP_SLOT + 1, seen: [...CORE_CARDS.interview, id], screen: { kind: 'encounter', id }, ...extra });
    expect(slotOrder(dealt('i_contradiction'), 'i_contradiction')).toEqual([]);
    expect(slotOrder(dealt('i_brother'), 'i_brother')).toEqual([expect.stringMatching(/dealt i_brother \(background\) where a consequence card was eligible/)]);
    // Two consequences dealt: now the brother is right and the contradiction is not.
    const two = (id: string) => dealt(id, { seen: ['c_shortTrip', 'i_clarify', ...CORE_CARDS.interview, id] });
    expect(slotOrder(two('i_brother'), 'i_brother')).toEqual([]);
    expect(slotOrder(two('i_contradiction'), 'i_contradiction')).toEqual([expect.stringMatching(/where a background card was eligible/)]);
  });

  it('a queued follow-up comes before the slot card', () => {
    const s = at(interview({ seen: [...CORE_CARDS.interview.filter((x) => x !== 'i_family')] }), 'i_family', {
      pending: ['f_photo'], facts: { ...known('brotherAbroad', 'phoneSearched') },
    });
    const r = tryStep(s, { type: 'choose', approach: 'name' });
    if (!r.ok) throw new Error('naming a relative is an answer on the family card');
    const next = step({ ...r.state, reaction: null }, { type: 'ack' });
    expect([r.state.screen, next.screen]).toContainEqual({ kind: 'encounter', id: 'f_photo' });
  });
});

describe('the preview matches what happens', () => {
  it('telling about your father at the stay question costs the 2-hour hospital call it shows', () => {
    const s = at(newRun(lena), 'p_stay', { slot: 2 });
    const o = options(s).find((x) => x.approach.id === 'father')!;
    const shown = o.effects.reduce((h, e) => h + ('time' in e ? e.time : 0), 0);
    expect(shown).toBe(-2);
    const next = step(s, { type: 'choose', approach: 'father' });
    expect(next.time - s.time).toBe(shown);
    expect(factIds(next)).toContain('fatherCondition');
  });
});

describe('relief and pacing', () => {
  it('a document that settles the question keeps its harmless fact off file and costs nothing', () => {
    const s = at(newRun(mark), 'p_photo', { slot: 2 });
    const o = options(s).find((x) => x.approach.id === 'evidence')!;
    expect(o.card).toBe('deed');
    expect(noCost(s, o)).toBe(true);
    const r = tryStep(s, { type: 'choose', approach: 'evidence' });
    if (!r.ok) throw new Error('the deed answers the photo question');
    expect(r.state.used).toEqual(['deed']);
    expect(factIds(r.state)).not.toContain('property');
  });

  it('a document that does not settle the question still puts its fact on file', () => {
    const s = at(newRun(mark), 'p_purpose', { slot: 0 });
    const o = options(s).find((x) => x.approach.id === 'evidence')!;
    expect(o.card).toBe('hospitalNote');
    expect(noCost(s, o)).toBe(false);
  });

  it('only harmless facts stay off file, and nothing on the crossing reacts to them', () => {
    for (const card of Object.values(EVIDENCE))
      if (card.settles) for (const e of card.onUse) if ('fact' in e) expect(HARMLESS_FACTS, card.id).toContain(e.fact);
    const rules = JSON.stringify([ENCOUNTERS, INSPECTIONS, CHECKS, OFFICERS, INCONSISTENCIES, CONTRADICTIONS]);
    for (const f of HARMLESS_FACTS) expect(rules, f).not.toContain(`"${f}"`);
  });

  it('a calm card is one free tap, not a decision', () => {
    const s = at(newRun(lena), 'c_pen', { checkpoint: 1, slot: 2 });
    const [o, ...rest] = options(s);
    expect(rest).toEqual([]);
    expect(noCost(s, o)).toBe(true);
    const r = tryStep(s, { type: 'choose', approach: o.approach.id });
    if (!r.ok) throw new Error('the pen card has one answer');
    expect(r.state.decisions).toBe(s.decisions);
  });

  it('after 2 escalating cards in a row, a routine card left at the desk comes first', () => {
    // Customs: the medicine card, its lab follow-up, then the phone. Refusing the
    // search takes scrutiny to 3, but the calm card comes before the inspection.
    const s = at(newRun(mark), 'c_phone', { checkpoint: 1, slot: 2, seen: ['p_purpose', 'p_secondPassport', 'c_medicine', 'f_lab'], streak: 2, scrutiny: 2 });
    const r = tryStep(s, { type: 'choose', approach: 'refuse' });
    if (!r.ok) throw new Error('refusing is an answer on the phone card');
    expect(r.state.scrutiny).toBe(MAX_SCRUTINY);
    expect(r.state.screen).toEqual({ kind: 'encounter', id: 'c_pen' });
    expect(r.state.streak).toBe(0);
    const next = tryStep({ ...r.state, reaction: null }, { type: 'choose', approach: 'yes' });
    if (!next.ok) throw new Error('the calm card has one answer');
    expect(next.state.screen.kind).toBe('inspection');
  });
});

describe('rules', () => {
  it('spending a document exhausts it and records its facts and claims', () => {
    const s = at(newRun(lena), 'p_purpose', { slot: 1 });
    const r = tryStep(s, { type: 'choose', approach: 'evidence' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.used).toEqual(['motherLetter']);
    expect(factIds(r.state)).toContain('familyAddress');
    expect(r.state.claims).toContain('familyVisit');
    expect(r.events).toContainEqual({ type: 'documentUsed', id: 'motherLetter' });
    expect(r.events).toContainEqual({ type: 'factRecorded', id: 'familyAddress', tier: 'recorded' });
  });

  it('a spent document cannot be played again', () => {
    const s = at(newRun(lena), 'p_host', { checkpoint: 2, slot: 1, used: ['motherLetter'], claims: ['stayingWithFamily'] });
    // the hotel is blocked by the staying-with-family claim, the letter is spent: no card fits
    expect(tryStep(s, { type: 'choose', approach: 'evidence' })).toMatchObject({ ok: false, reason: 'notAllowed' });
  });

  it('an exposed contact cannot be used again', () => {
    const s = at(newRun(lena), 'p_host', { checkpoint: 2, slot: 1, exposed: ['mother'] });
    expect(tryStep(s, { type: 'choose', approach: 'mother' }).ok).toBe(false);
  });

  it('a spoken claim the officer writes down is on file at that desk; one only said aloud is not', () => {
    // The inspector writes down a cash declaration (goods), but not a reason for visiting.
    const declared = tryStep(at(newRun(lena), 'c_cash', { checkpoint: 1, slot: 1 }), { type: 'choose', approach: 'under' });
    const admitted = tryStep(at(newRun(lena), 'c_shortTrip', { checkpoint: 1, slot: 1 }), { type: 'choose', approach: 'admit' });
    if (!declared.ok || !admitted.ok) throw new Error('both answers are legal here');
    expect(declared.state.claims).toContain('cashUnderLimit');
    expect(loggedAt(declared.state, 'cashUnderLimit')).toEqual(['customs']);
    expect(admitted.state.claims).toContain('familyVisit');
    expect(loggedAt(admitted.state, 'familyVisit')).toEqual([]);

    // My story: the written-down claim names the desk that recorded it, the spoken one says it was not recorded.
    const story = (s: RunState) => {
      const html = renderToStaticMarkup(createElement(StoryContent, { s }));
      return (c: string) => html.match(new RegExp(`<li data-claim="${c}"[^>]*>.*?</li>`))?.[0] ?? '';
    };
    const logged = story(declared.state)('cashUnderLimit');
    expect(logged).toContain('Recorded at Customs');
    const said = story(admitted.state)('familyVisit');
    expect(said).toContain(t('claim.familyVisit'));
    expect(said).toContain(t('ui.saidAloud'));
    expect(said).not.toContain('Recorded at');
  });

  it('the same claim made again at a desk that writes it down goes on file there too', () => {
    const s = at(newRun(lena), 'p_host', { checkpoint: 2, slot: 1, claims: ['familyVisit'] });
    const r = tryStep(s, { type: 'choose', approach: 'mother' });
    if (!r.ok) throw new Error('naming the mother is legal here');
    expect(loggedAt(r.state, 'stayingWithFamily')).toEqual(['interview']);
    expect(loggedAt(r.state, 'familyVisit')).toEqual([]);
    // An old save without the record reads as nothing written down.
    expect(loggedAt({ ...s, logged: undefined }, 'familyVisit')).toEqual([]);
  });

  it('time never goes below zero', () => {
    const s = at(newRun(lena), 'i_contradiction', { checkpoint: 2, slot: 2, time: 1 });
    const r = tryStep(s, { type: 'choose', approach: 'review' });
    expect(r.ok && r.state.time).toBe(0);
  });
});

describe('boundaries', () => {
  it('scrutiny rising from 2 to 3 starts exactly one inspection and resets after it', () => {
    const s = at(newRun(lena), 'c_phone', { checkpoint: 1, slot: 1, scrutiny: MAX_SCRUTINY - 1 });
    const r = tryStep(s, { type: 'choose', approach: 'refuse' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.screen.kind).toBe('inspection');
    expect(r.state.inspections).toBe(1);
    expect(r.events.filter((e) => e.type === 'inspectionStarted')).toHaveLength(1);
    const after = step(step(r.state, { type: 'ack' }), legalActions(step(r.state, { type: 'ack' }))[0]);
    expect(after.scrutiny).toBeLessThanOrEqual(SCRUTINY_AFTER_INSPECTION);
  });

  it('scrutiny overflow does not carry over: +2 at 2 stops at the max', () => {
    const s = at(newRun(lena), 'i_contradiction', { checkpoint: 2, slot: 2, scrutiny: 2, claims: ['cashUnderLimit'], facts: known('cashCount') });
    const r = tryStep(s, { type: 'choose', approach: 'apologise' });
    expect(r.ok && r.events).toContainEqual({ type: 'scrutinyChanged', from: 2, to: MAX_SCRUTINY });
  });
});

describe('scenarios', () => {
  // The interview's last core card answered with the employer letter, so what comes next is the desk's to deal.
  const leavingInterview = (extra: Partial<RunState>): RunState => {
    const s = at(newRun(lena), 'i_employer', { checkpoint: 2, slot: 2, seen: [...CORE_CARDS.interview], ...extra });
    return step(step(s, { type: 'choose', approach: 'evidence' }), { type: 'ack' });
  };

  it('a shortTrip claim plus no booking on file deals the clarify card', () => {
    const s = leavingInterview({ claims: ['shortTrip'], facts: known('noBooking') });
    expect(s.screen).toEqual({ kind: 'encounter', id: 'i_clarify' });
  });

  it('a shortTrip claim with only the family address on file deals neither (dap.16)', () => {
    const s = leavingInterview({ claims: ['shortTrip'], facts: known('familyAddress') });
    expect(s.screen).not.toEqual({ kind: 'encounter', id: 'i_contradiction' });
    expect(s.screen).not.toEqual({ kind: 'encounter', id: 'i_clarify' });
  });

  it('a family-visit claim with the same address deals neither', () => {
    const s = leavingInterview({ claims: ['familyVisit'], facts: known('familyAddress') });
    expect(s.screen).not.toEqual({ kind: 'encounter', id: 'i_contradiction' });
    expect(s.screen).not.toEqual({ kind: 'encounter', id: 'i_clarify' });
  });

  // Passport at its second core card with no issue open on the file (a customs day, so no old
  // photo to compare, and the return ticket already shown): 2 decisions, both core cards.
  const quietPassport = (extra: Partial<RunState> = {}): RunState =>
    at(newRun(lena), 'p_host', {
      slot: 2, decisions: 1, seen: ['p_purpose', 'p_host'], claims: ['familyVisit'], bulletin: 'customs',
      loadout: ['motherLetter', 'returnTicket', 'employerLetter'], used: ['returnTicket'], ...extra,
    });

  it('every desk deals its 2 core cards, and a quiet run no third card (2op.6)', () => {
    for (const extra of [{}, { decisions: 2 }, { inspections: 1 }]) {
      const s = step(step(quietPassport(extra), { type: 'choose', approach: 'evidence' }), { type: 'ack' });
      expect(s.screen, JSON.stringify(extra)).toEqual({ kind: 'between', next: 1 });
      expect(s.seen).not.toContain('p_photo');
      expect(s.seen).not.toContain('p_stay');
    }
  });
});

describe('illegal actions', () => {
  const junk: Action[] = [
    { type: 'ack' }, { type: 'beat' }, { type: 'choose', approach: 'nope' },
    { type: 'waitAction', action: 'wait' }, { type: 'waitAction', action: 'assist' },
  ];

  it('never throw, and a rejected action leaves the state untouched', () => {
    for (const s of playouts(60).flatMap((p) => p.states)) {
      for (const a of junk) {
        const r = tryStep(s, a);
        if (!r.ok) expect(r.state).toBe(s);
      }
    }
  });

  it('a finished run accepts nothing', () => {
    for (const p of playouts(20)) {
      const end = p.states[p.states.length - 1];
      expect(end.ending).not.toBeNull();
      for (const a of junk) expect(tryStep(end, a)).toMatchObject({ ok: false, reason: 'runOver' });
    }
  });
});

describe('replay and save', () => {
  it('replaying the action log reproduces the run exactly', () => {
    for (const p of playouts(200)) {
      const final = replay({ contentVersion: CONTENT_VERSION, setup: p.setup, moves: p.moves });
      expect(final).toEqual(p.states[p.states.length - 1]);
    }
  });

  it('refuses a replay from another content version', () => {
    const p = playouts(1)[0];
    expect(() => replay({ contentVersion: CONTENT_VERSION + 1, setup: p.setup, moves: p.moves })).toThrow(/content v/);
  });

  it('a run saved mid-way and loaded plays on to the same ending', () => {
    for (const p of playouts(100)) {
      const mid = Math.floor(p.moves.length / 2);
      const store = new Map<string, string>();
      save({ get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) }, { ...freshSave(), run: p.states[mid] });
      let s = load({ get: (k) => store.get(k) ?? null, set: () => {} }).run!;
      for (const m of p.moves.slice(mid)) s = tryStep(s, m.action).state;
      expect(s).toEqual(p.states[p.states.length - 1]);
    }
  });
});

describe('too late endings', () => {
  /** An honest bot run from setupFor(i), with every state on the way. */
  const honest = (i: number) => {
    const run = playRun('honest', setupFor(i));
    let s = newRun(setupFor(i));
    const states = [s];
    for (const a of run.actions) states.push((s = step(s, a)));
    return { final: run.final, states };
  };

  it('missing the bus: the hours run out before the last checkpoint is done', () => {
    const { final, states } = honest(2);
    expect(final.ending).toBe('tooLate');
    expect(final.time).toBe(0);
    // The first state with no hours left is still at a desk, not at the ending.
    const out = states.find((x) => x.time === 0)!;
    expect(out.ending).toBeNull();
    expect(endingText(final)).toBe('missedBus');
  });

  it('arriving too late: through the border with hours left, but fewer than the trip', () => {
    const { final } = honest(5);
    expect(final.ending).toBe('tooLate');
    expect(final.time).toBeGreaterThan(0);
    expect(final.time).toBeLessThan(travelOf(final));
    expect(endingText(final)).toBe('tooLate');
  });

  it('gives the two runs different ending text', () => {
    const a = honest(2).final;
    const b = honest(5).final;
    for (const part of ['title', 'body']) {
      const ka = `ending.${endingText(a)}.${part}`;
      const kb = `ending.${endingText(b)}.${part}`;
      expect(ka).not.toBe(kb);
      expect(t(ka)).not.toBe(t(kb));
    }
  });
});

describe('destinations', () => {
  const to = (destination: DestinationId, setup: RunSetup = lenaNoSponsor): RunState => newRun({ ...setup, destination });
  /** Lena with no sponsor for Orvek: no mother's letter packed. */
  const lenaNoSponsor: RunSetup = { character: 'lena', loadout: ['hotel', 'employerLetter', 'hospitalNote'], bulletin: 'records', seed: 7 };

  it('North with no sponsor still has a costly way through', () => {
    const s = at(to('north'), 'p_host', { slot: 1 });
    expect(enforced(s).map((r) => r.id)).toEqual(['north.sponsor']);
    const open = choices(s).filter((o) => !o.blocked && !o.card && o.approach.kind !== 'evidence');
    expect(open.map((o) => o.approach.id).sort()).toEqual(['mother', 'undecided']);
    // Every way through without a sponsor's paper costs something: the permit office's two hours (fqs).
    for (const o of open) expect(costsOf(s, o), o.approach.id).not.toEqual([]);
    const n = step(s, { type: 'choose', approach: 'undecided' });
    expect(s.time - n.time).toBe(2);
    expect(n.reaction?.map((l) => l.key)).toContain('enc.p_host.undecided.destination.north.reaction');
    expect(n.ending).toBeNull();
    // In the Capital the same answer pays the register's hour, not the permit office's two:
    // those are Orvek's rule, not the clerk's (bzo.7).
    const capital = at(to('capital'), 'p_host', { slot: 1 });
    expect(capital.time - step(capital, { type: 'choose', approach: 'undecided' }).time).toBe(1);
  });

  // fqs: in Orvek a booking or her address said aloud sponsors nobody, so they cost the permit
  // office's two hours too. Her letter, shown now or earlier, is the sponsor and costs nothing.
  it.each([
    ['the hotel booking', lenaNoSponsor, { type: 'choose', approach: 'evidence', card: 'hotel' }, 2, 'enc.p_host.evidence.noSponsor.reaction'],
    ["your mother's address", lenaNoSponsor, { type: 'choose', approach: 'mother' }, 2, 'enc.p_host.mother.noSponsor.reaction'],
    ["your mother's letter", { ...lenaNoSponsor, loadout: ['motherLetter', 'hotel', 'hospitalNote'] }, { type: 'choose', approach: 'evidence', card: 'motherLetter' }, 0, 'enc.p_host.evidence.destination.north.motherLetter.reaction'],
  ] as const)('in Orvek, %s at Where will you stay? costs the hours the sponsor rule says', (_, setup, action, hours, reaction) => {
    const s = at(to('north', setup as RunSetup), 'p_host', { slot: 1 });
    const n = step(s, action as Action);
    expect(s.time - n.time).toBe(hours);
    expect(n.reaction?.map((l) => l.key)).toContain(reaction);
    // The south has no rule on where you stay: the same answer costs nothing there.
    const south = at(to('south', setup as RunSetup), 'p_host', { slot: 1 });
    expect(step(south, action as Action).time).toBe(south.time);
  });

  // fqs: the capital wants registered accommodation. With no booking or deed shown, now or
  // earlier, the clerk checks the address register: an hour.
  it.each([
    ['the hotel booking', lenaNoSponsor, { type: 'choose', approach: 'evidence', card: 'hotel' }, 0, 'enc.p_host.evidence.reaction'],
    ["your mother's address", lenaNoSponsor, { type: 'choose', approach: 'mother' }, 1, 'enc.p_host.mother.noRegistration.reaction'],
    ["your mother's letter", { ...lenaNoSponsor, loadout: ['motherLetter', 'employerLetter', 'hospitalNote'] }, { type: 'choose', approach: 'evidence', card: 'motherLetter' }, 1, 'enc.p_host.evidence.destination.capital.motherLetter.reaction'],
    // bzo.7: not deciding is no way round the register, and the booking packed for it still pays.
    ['no place decided', lenaNoSponsor, { type: 'choose', approach: 'undecided' }, 1, 'enc.p_host.undecided.noRegistration.reaction'],
    ['no place decided on a day hosts are phoned', { ...lenaNoSponsor, bulletin: 'accommodation' }, { type: 'choose', approach: 'undecided' }, 1, 'enc.p_host.undecided.noRegistrationFlagged.reaction'],
    ['no place decided with her address on file', lenaNoSponsor, { type: 'choose', approach: 'undecidedOnFile' }, 1, 'enc.p_host.undecidedOnFile.noRegistration.reaction'],
  ] as const)('in the capital, %s at Where will you stay? costs the hours the registration rule says', (name, setup, action, hours, reaction) => {
    const base = to('capital', setup as RunSetup);
    const s = at(name.includes('on file') ? { ...base, facts: { familyAddress: ['passport'] } } : base, 'p_host', { slot: 1 });
    const n = step(s, action as Action);
    expect(s.time - n.time).toBe(hours);
    expect(n.reaction?.map((l) => l.key)).toContain(reaction);
    // The button names what the hour is spent on, as the reaction does, not Orvek's permit office.
    const o = choices(s).find((x) => x.approach.id === action.approach && x.card === ('card' in action ? action.card : undefined))!;
    if (hours) expect(t(eventKey(o, `enc.p_host.${action.approach}`))).toBe('Address register check');
  });

  it('in the capital, a booking shown earlier leaves not deciding free at Where will you stay?', () => {
    const s = at(to('capital'), 'p_stay', { slot: 1 });
    const shown = step(s, { type: 'choose', approach: 'evidence', card: 'hotel' });
    const host = at({ ...shown, reaction: null }, 'p_host', { slot: 1 });
    const n = step(host, { type: 'choose', approach: 'undecided' });
    expect(host.time - n.time).toBe(0);
    expect(n.reaction?.map((l) => l.key)).toContain('enc.p_host.undecided.reaction');
  });

  it('in the capital, a booking shown earlier still counts at Where will you stay?', () => {
    const s = at(to('capital'), 'p_stay', { slot: 1 });
    const shown = step(s, { type: 'choose', approach: 'evidence', card: 'hotel' });
    expect(shown.used).toContain('hotel');
    const host = at({ ...shown, reaction: null }, 'p_host', { slot: 1 });
    const n = step(host, { type: 'choose', approach: 'mother' });
    expect(host.time - n.time).toBe(0);
    expect(n.reaction?.map((l) => l.key)).not.toContain('enc.p_host.mother.noRegistration.reaction');
  });

  it('in Orvek, a sponsor letter shown earlier still counts at Where will you stay?', () => {
    const s = at(to('north', { ...lenaNoSponsor, loadout: ['motherLetter', 'hotel', 'hospitalNote'] }), 'p_purpose');
    const shown = step(s, { type: 'choose', approach: 'evidence', card: 'motherLetter' });
    const host = at({ ...shown, reaction: null }, 'p_host', { slot: 1 });
    const n = step(host, { type: 'choose', approach: 'mother' });
    expect(host.time - n.time).toBe(0);
    expect(n.reaction?.map((l) => l.key)).not.toContain('enc.p_host.mother.noSponsor.reaction');
  });

  it('travel time decides tooLate per region', () => {
    expect(DESTINATION_IDS.map((d) => [d, travelOf(to(d))])).toEqual([['capital', 2], ['north', 3], ['south', 2]]);
    for (const d of DESTINATION_IDS) {
      const s = to(d);
      const travel = DESTINATIONS[d].travel;
      expect(endingFor({ ...s, time: travel }), `${d} with ${travel} hours`).toBe('homeInTime');
      expect(endingFor({ ...s, time: travel - 1 }), `${d} with ${travel - 1} hours`).toBe('tooLate');
    }
    // Two hours left at the last desk: in time for the capital, too late for Orvek.
    expect(endingFor({ ...to('capital'), time: 2 })).toBe('homeInTime');
    expect(endingFor({ ...to('north'), time: 2 })).toBe('tooLate');
  });

  // 70r.2: one letter, three regional rules. Shown at "Where will you stay?", it is phoned on to
  // customs in the capital, stands as her sponsor statement in Orvek, and names the family in the south.
  const letter: RunSetup = { character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'customs', seed: 7 };
  it.each([
    ['capital', { familyAddress: ['passport', 'customs'] }, 'enc.p_host.evidence.destination.capital.motherLetter.reaction', 1],
    ['north', { familyAddress: ['passport'], hostStatement: ['passport'] }, 'enc.p_host.evidence.destination.north.motherLetter.reaction', 0],
    ['south', { familyAddress: ['passport'], relativeNamed: ['passport'] }, 'enc.p_host.evidence.destination.south.motherLetter.reaction', 0],
  ] as const)("the mother's letter at Where will you stay? in the %s", (destination, facts, reaction, hours) => {
    const s = at(to(destination, letter), 'p_host', { slot: 1 });
    const n = step(s, { type: 'choose', approach: 'evidence', card: 'motherLetter' });
    expect(n.facts).toEqual(facts);
    expect(n.reaction?.map((l) => l.key)).toEqual([reaction]);
    // The rule changes what the letter tells. Only the capital also charges the clock: a
    // family address is not registered accommodation, so the clerk checks the register (fqs).
    expect(s.time - n.time).toBe(hours);
  });

  it('in Orvek a hotel you named means your mother is no sponsor, so the letter stays a plain address', () => {
    const s = at(to('north', letter), 'p_host', { slot: 1, claims: ['hotelStay'] });
    expect(step(s, { type: 'choose', approach: 'evidence', card: 'motherLetter' }).facts).toEqual({ familyAddress: ['passport'] });
  });

  it('the employer letter costs no hours at the employment check anywhere, and the regional documents pack only for their region', () => {
    const work: RunSetup = { character: 'lena', loadout: ['employerLetter', 'hotel', 'returnTicket'], bulletin: 'customs', seed: 7 };
    for (const d of DESTINATION_IDS) {
      const s = at(to(d, work), 'p_employer', { slot: 1, claims: ['shortTrip'] });
      const n = step(s, { type: 'choose', approach: 'evidence', card: 'employerLetter' });
      // The letter is the paper the capital's employment check wants: before fqs it cost an
      // hour there, so heeding the briefing was charged.
      expect(s.time - n.time, d).toBe(0);
      expect(n.reaction?.map((l) => l.key), d).toEqual(['enc.p_employer.evidence.reaction']);
      // The customs cash question reads the letter the same everywhere.
      const cash = at(to(d, work), 'c_cash', { checkpoint: 1 });
      expect(step(cash, { type: 'choose', approach: 'evidence', card: 'employerLetter' }).time, d).toBe(cash.time);
    }
    expect(packingFor('capital')).toEqual(EVIDENCE_IDS.filter((id) => !EVIDENCE[id].destination));
    expect(packingFor('north')).toContain('deviceDeclaration');
    expect(packingFor('north')).not.toContain('relationshipDocs');
    expect(packingFor('south')).toContain('relationshipDocs');
    expect(() => newRun({ ...lena, loadout: ['deviceDeclaration', 'hotel', 'motherLetter'], destination: 'south' })).toThrow(/only packed for north/);
  });

  it('in Orvek the declaration hands the phone back for nothing, and an undeclared phone costs an hour more', () => {
    const phone = (d: DestinationId, loadout: RunSetup['loadout']) => at(to(d, { character: 'mark', loadout, bulletin: 'customs', seed: 7 }), 'c_phone', { checkpoint: 1 });
    const declared = phone('north', ['deviceDeclaration', 'hotel', 'motherLetter', 'deed']);
    const n = step(declared, { type: 'choose', approach: 'evidence', card: 'deviceDeclaration' });
    expect(n.time).toBe(declared.time);
    expect(n.reaction?.map((l) => l.key)).toEqual(['enc.c_phone.evidence.reaction']);
    const hours = (d: DestinationId) => {
      const s = phone(d, ['hotel', 'motherLetter', 'deed', 'returnTicket']);
      return s.time - step(s, { type: 'choose', approach: 'unlock' }).time;
    };
    expect(hours('north') - hours('capital')).toBe(1);
    // Only Orvek asks for the declaration.
    expect(choices(phone('capital', ['hotel', 'motherLetter', 'deed', 'returnTicket'])).map((o) => o.approach.id)).not.toContain('evidence');
  });

  it('in the south the relationship documents answer the relatives question in place of asking why', () => {
    const s = at(to('south', { character: 'lena', loadout: ['relationshipDocs', 'hotel', 'motherLetter'], bulletin: 'customs', seed: 7 }), 'i_family', { checkpoint: 2 });
    expect(choices(s).map((o) => o.approach.id)).toEqual(['evidence', 'name', 'deny']);
    const n = step(s, { type: 'choose', approach: 'evidence', card: 'relationshipDocs' });
    expect(n.facts.relativeContact).toEqual(['interview']);
  });

  it('lets cards read the destination, and keeps it through the same setup', () => {
    expect(check({ destination: 'north' }, to('north'))).toBe(true);
    expect(check({ destination: 'north' }, to('south'))).toBe(false);
    expect(setupOf(to('south')).destination).toBe('south');
    expect(newRun(setupOf(to('north'))).travel).toBe(3);
  });

  it('sends an Arrival save from before destinations to the capital, and gives other levels none', () => {
    const { destination: _, travel: __, ...old } = to('north');
    expect(destinationOf(old)).toBe('capital');
    expect(travelOf(old)).toBe(2);
    const file = SAMPLE_FILES.lena;
    const departure = newRun({ level: 'departure', character: 'lena', loadout: ['deed', 'hotel', 'motherLetter'], bulletin: 'records', seed: 7, file });
    expect(departure.destination).toBeUndefined();
    expect(check({ destination: 'capital' }, departure)).toBe(false);
    expect(() => newRun({ level: 'departure', destination: 'north', character: 'lena', loadout: ['deed', 'hotel', 'motherLetter'], bulletin: 'records', seed: 7, file })).toThrow(/no destinations/);
  });
});

describe('contact results', () => {
  const rows = (s: RunState) => (s.changes ?? []).map((c) => (c.n === undefined ? t(c.key, c.vars) : tn(c.key, c.n, c.vars)));

  it('a vouch that passes: the beat alone, the on-file rows naming the desk, then what it settled', () => {
    const s = at(newRun(lena), 'c_shortTrip', { checkpoint: 1, claims: ['shortTrip'] });
    const n = playStep(s, { type: 'choose', approach: 'mother' });
    expect(n.reaction?.map((r) => t(r.key, r.vars))).toEqual(['Your mother answers. He notes her address and who else lives there.']);
    // Asked, she also gives her address and who else lives there (2op.12). On a records day both
    // reach the desks ahead too, which their known-facts line shows, so no row repeats them.
    // What she confirmed is said once, as the question it settles, last.
    expect(rows(n)).toEqual([
      "Customs has your mother's number.",
      'On record: Your family address.', 'Noted: Your mother names another relative.',
      'Reason settled.',
    ]);
  });

  it('a vouch in the waiting room clears the check and reports the same rows', () => {
    // The entry form says you stay with her, so customs has a number to call (HOST_NUMBER).
    let s = playStep(at(newRun(lena), 'c_host', { checkpoint: 1, claims: ['stayingWithFamily'] }), { type: 'choose', approach: 'call' });
    s = playStep(s, { type: 'ack' });
    while (s.screen.kind === 'wait' && s.screen.shown < s.screen.beats.length) s = playStep(s, { type: 'beat' });
    const n = playStep(s, { type: 'waitAction', action: 'assist' });
    expect(rows(n)[0]).toBe("Customs has your mother's number.");
    expect(rows(n)).toContain('Address settled.');
    expect(rows(n)).not.toContain('Address verified.');
  });

  it('a vouch that fails: only the on-file row, no verified row', () => {
    const lines = changeLines([{ type: 'contactExposed', id: 'mother', desk: 'customs', shares: 'number', vouch: { topic: 'accommodation', passed: false } }], 'cousin');
    expect(lines.map((c) => t(c.key, c.vars))).toEqual(["Customs has your mother's number."]);
  });

  it('naming someone who confirms nothing reports only that they were named', () => {
    const n = playStep(at(newRun(lena), 'i_family', { checkpoint: 2 }), { type: 'choose', approach: 'name' });
    expect(rows(n)).toContain('You named your cousin Ilya.');
    expect(rows(n).some((r) => r.includes('verified'))).toBe(false);
  });
});

/** Random full runs with the real seeded dealer: setup, moves, and every state on the way. */
function playouts(n: number): { setup: RunSetup; moves: Move[]; states: RunState[] }[] {
  const setups = allSetups();
  const out = [];
  let r = 12345;
  const roll = (size: number) => {
    const x = nextRandom(r);
    r = x.rng;
    return Math.floor(x.value * size);
  };
  for (let i = 0; i < n; i++) {
    const setup = { ...setups[roll(setups.length)], seed: i + 1 };
    let s = newRun(setup);
    const states = [s];
    const moves: Move[] = [];
    while (!s.ending) {
      const acts = legalActions(s);
      const action = acts[roll(acts.length)];
      // Through tryStep(), as the game and replay() move a run, so the answers are written down too (RunState.answers).
      const r = tryStep(s, action);
      if (!r.ok) throw new Error(`legal action ${JSON.stringify(action)} rejected`);
      s = r.state;
      moves.push({ action });
      states.push(s);
      if (moves.length > 200) throw new Error('run did not end in 200 moves');
    }
    out.push({ setup, moves, states });
  }
  return out;
}
