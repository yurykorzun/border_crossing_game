import { describe, expect, it } from 'vitest';
import {
  MIN_DIFFERENCES, differences, identicalAcross, mainDecisions, mostPacked, neverChanges, neverReturn, pairDiffs, pickShares, tooAlike,
} from './variety';
import type { VarietyAnswer, VarietyRun } from './variety';
import type { Checkpoint } from './types';

const CORE: [Checkpoint, string][] = [
  ['passport', 'p_purpose'], ['passport', 'p_host'],
  ['customs', 'c_medicine'], ['customs', 'c_cash'],
  ['interview', 'i_family'], ['interview', 'i_employer'],
];

const answer = (desk: Checkpoint, card: string, pick: string, more: Partial<VarietyAnswer> = {}): VarietyAnswer =>
  ({ desk, card, pick, main: false, offered: [], put: [], reads: [], ...more });

/** A run whose six main answers are `picks`, in CORE order, offered with one alternative each. */
function run(character: string, n: number, picks: string[], extra: VarietyAnswer[] = [], loadout: string[] = []): VarietyRun {
  const main = CORE.map(([desk, card], i) => answer(desk, card, picks[i], { main: true, offered: [picks[i].split(':')[0], 'other'] }));
  return { character, n, loadout, answers: [...main, ...extra] };
}

const BASE = ['a', 'a', 'a', 'a', 'a', 'a'];
const differ = (k: number) => BASE.map((p, i) => (i < k ? 'b' : p));

describe('variety: main decisions and the pairwise rule', () => {
  it('reads the six main decisions by slot, as card.pick', () => {
    const m = mainDecisions(run('lena', 1, BASE));
    expect([...m.keys()]).toEqual(['passport.0', 'passport.1', 'customs.0', 'customs.1', 'interview.0', 'interview.1']);
    expect(m.get('customs.1')).toBe('c_cash.a');
  });

  it('a pair two decisions apart is too alike, a pair three apart is not', () => {
    expect(MIN_DIFFERENCES).toBe(3);
    const two = pairDiffs([run('lena', 1, BASE), run('lena', 2, differ(2))]);
    const three = pairDiffs([run('lena', 1, BASE), run('lena', 2, differ(3))]);
    expect(two[0].total).toBe(2);
    expect(tooAlike(two)).toEqual([two[0]]);
    expect(three[0].total).toBe(3);
    expect(tooAlike(three)).toEqual([]);
  });

  it('counts per desk, and names the failing pair', () => {
    const runs = [run('lena', 1, BASE), run('lena', 2, differ(6)), run('lena', 3, differ(1))];
    const pairs = pairDiffs(runs);
    expect(pairs.map((p) => `${p.a}-${p.b}:${p.total}`)).toEqual(['1-2:6', '1-3:1', '2-3:5']);
    expect(pairs[0].byDesk).toEqual({ passport: 2, customs: 2, interview: 2 });
    expect(tooAlike(pairs).map((p) => [p.character, p.a, p.b])).toEqual([['lena', 1, 3]]);
  });

  it('only pairs runs of the same character', () => {
    const pairs = pairDiffs([run('lena', 1, BASE), run('mark', 1, BASE), run('lena', 2, differ(4))]);
    expect(pairs.map((p) => `${p.character} ${p.a}-${p.b}`)).toEqual(['lena 1-2']);
  });

  it('a different document is a different decision, and a missing slot differs from a present one', () => {
    const shown = run('lena', 1, ['show:hotel', 'a', 'a', 'a', 'a', 'a']);
    const other = run('lena', 2, ['show:deed', 'a', 'a', 'a', 'a', 'a']);
    expect(differences(shown, other)).toBe(1);
    const turnedBack: VarietyRun = { character: 'lena', n: 3, loadout: [], answers: [] };
    expect(differences(shown, turnedBack)).toBe(6);
    expect(differences(turnedBack, { ...turnedBack, n: 4 })).toBe(0);
  });
});

describe('variety: the rows', () => {
  it('never changes: a card answered the same in every run of a character, twice or more', () => {
    const runs = [
      run('lena', 1, ['a', 'x', 'a', 'a', 'a', 'a'], [answer('passport', 'p_stay', 'unsure')]),
      run('lena', 2, ['a', 'y', 'a', 'a', 'a', 'a']),
      run('mark', 1, ['b', 'x', 'a', 'a', 'a', 'a']),
      run('mark', 2, ['c', 'x', 'a', 'a', 'a', 'a']),
    ];
    expect(neverChanges(runs, 'passport').map((x) => `${x.card} ${x.character} ${x.pick} ${x.runs}`))
      .toEqual(['p_host mark x 2', 'p_purpose lena a 2']);
  });

  it('never come back: put on file at a desk and read by no later card in any run', () => {
    const runs = [
      run('lena', 1, BASE, [
        answer('passport', 'p_stay', 'family', { put: ['claim:hotelStay', 'fact:familyAddress'] }),
        answer('customs', 'c_shortTrip', 'admit', { reads: ['fact:familyAddress'] }),
      ]),
      run('lena', 2, BASE, [
        answer('customs', 'c_x', 'a', { reads: ['claim:hotelStay'] }),
        answer('passport', 'p_stay', 'family', { put: ['claim:hotelStay'] }),
      ]),
    ];
    // hotelStay is read once, but before it was said, so it does not come back.
    expect(neverReturn(runs, 'passport')).toEqual([{ item: 'claim:hotelStay', runs: 2 }]);
  });

  it('identical across characters: the same answer in every paired run, at least twice', () => {
    const runs = [
      run('lena', 1, BASE), run('lena', 2, ['a', 'x', 'a', 'a', 'a', 'a']),
      run('mark', 1, BASE), run('mark', 2, ['a', 'y', 'a', 'a', 'a', 'a']),
    ];
    expect(identicalAcross(runs, 'passport').map((x) => `${x.card} ${x.characters.join('=')} ${x.same}/${x.of}`))
      .toEqual(['p_purpose lena=mark 2/2']);
  });

  it('most packed: documents by runs packed, with how often each was shown at the desk', () => {
    const runs = [
      run('lena', 1, ['show:hotel', 'a', 'a', 'a', 'a', 'a'], [], ['hotel', 'deed']),
      run('lena', 2, BASE, [], ['hotel']),
    ];
    expect(mostPacked(runs, 'passport')).toEqual([
      { document: 'hotel', packed: 2, shown: 1 },
      { document: 'deed', packed: 1, shown: 0 },
    ]);
    expect(mostPacked(runs, 'customs')[0]).toEqual({ document: 'hotel', packed: 2, shown: 0 });
  });

  it('pick shares: only offers with an alternative count, and over 60 percent is flagged', () => {
    const runs = [1, 2, 3, 4, 5].map((n) => {
      const r = run('lena', n, [n <= 3 ? 'a' : 'b', 'a', 'a', 'a', 'a', 'a'], [answer('passport', 'p_alone', 'only', { offered: ['only'] })]);
      return { ...r, answers: r.answers.map((a) => (a.card === 'p_purpose' ? { ...a, offered: ['a', 'b'] } : a)) };
    });
    const shares = pickShares(runs, 'passport');
    const of = (key: string) => shares.find((x) => x.key === key);
    // Three of five is exactly 60 percent: not over.
    expect(of('p_purpose.a')).toMatchObject({ picked: 3, offers: 5, share: 0.6, over: false });
    expect(of('p_purpose.b')).toMatchObject({ picked: 2, offers: 5, over: false });
    expect(of('p_host.a')).toMatchObject({ picked: 5, offers: 5, share: 1, over: true });
    expect(of('p_host.other')).toMatchObject({ picked: 0, offers: 5, over: false });
    expect(shares[0].key).toBe('p_host.a');
    expect(of('p_alone.only')).toBeUndefined();
  });
});
