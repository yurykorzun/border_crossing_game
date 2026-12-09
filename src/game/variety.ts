// How alike consecutive runs are (bzo.5). Pure comparison of run transcripts:
// tools/variety.ts plays the runs and prints these rows, and the tests feed fixed
// transcripts. The rule the epic aims at: five consecutive runs of one character
// differ pairwise in at least MIN_DIFFERENCES of their MAIN_DECISIONS main
// decisions, the answers to the six core cards (CORE_CARDS, two per desk).

import type { Checkpoint } from './types';
import { CHECKPOINTS } from './types';

/** One answer a run gave, in the order it was given. */
export interface VarietyAnswer {
  desk: Checkpoint;
  /** The card or inspection it was given on. */
  card: string;
  /** The approach picked, with the document after a colon when one was shown (`show:hotel`). */
  pick: string;
  /** A core card: one of the run's main decisions. */
  main: boolean;
  /** Every approach open on the card when it was answered, the picked one included. */
  offered: readonly string[];
  /** What the answer put on file, as `fact:<id>` or `claim:<id>`. */
  put: readonly string[];
  /** What earlier answers put on file that this card was dealt for (its issue or condition), as in `put`. */
  reads: readonly string[];
}

export interface VarietyRun {
  character: string;
  /** Its number among the character's consecutive runs, from 1. */
  n: number;
  /** The documents packed. */
  loadout: readonly string[];
  answers: readonly VarietyAnswer[];
}

export const MAIN_DECISIONS = 6;
/** Two runs of one character must differ in at least this many main decisions. */
export const MIN_DIFFERENCES = 3;
/** An approach picked in more than this share of the offers where it had alternatives is flagged. */
export const PICK_SHARE_MAX = 0.6;

const MAIN_PER_DESK = MAIN_DECISIONS / CHECKPOINTS.length;

/** The approach of a pick, without the document (`show:hotel` is `show`). */
export const approachOf = (pick: string): string => pick.split(':')[0];

/** The document a pick showed, if any. */
const documentOf = (pick: string): string | undefined => pick.split(':')[1];

/**
 * The run's main decisions by slot (`passport.0`, `passport.1`, ...), each as
 * `card.pick`. A slot the run never reached (a run that turned back, a core card
 * skipped by its condition) is absent.
 */
export function mainDecisions(run: VarietyRun): Map<string, string> {
  const out = new Map<string, string>();
  for (const desk of CHECKPOINTS)
    run.answers.filter((a) => a.main && a.desk === desk).slice(0, MAIN_PER_DESK)
      .forEach((a, i) => out.set(`${desk}.${i}`, `${a.card}.${a.pick}`));
  return out;
}

/** In how many main slots two runs differ, at one desk or across all of them. An absent slot differs from a present one. */
export function differences(a: VarietyRun, b: VarietyRun, desk?: Checkpoint): number {
  const ma = mainDecisions(a);
  const mb = mainDecisions(b);
  let n = 0;
  for (const d of desk ? [desk] : CHECKPOINTS)
    for (let i = 0; i < MAIN_PER_DESK; i++) if (ma.get(`${d}.${i}`) !== mb.get(`${d}.${i}`)) n++;
  return n;
}

export interface PairDiff {
  character: string;
  a: number;
  b: number;
  byDesk: Record<Checkpoint, number>;
  total: number;
}

/** Every pair of one character's runs, in run order, with their differences. */
export function pairDiffs(runs: readonly VarietyRun[]): PairDiff[] {
  const out: PairDiff[] = [];
  for (const character of charactersOf(runs)) {
    const mine = runsOf(runs, character);
    for (let i = 0; i < mine.length; i++)
      for (let j = i + 1; j < mine.length; j++) {
        const byDesk = Object.fromEntries(CHECKPOINTS.map((d) => [d, differences(mine[i], mine[j], d)])) as Record<Checkpoint, number>;
        out.push({ character, a: mine[i].n, b: mine[j].n, byDesk, total: differences(mine[i], mine[j]) });
      }
  }
  return out;
}

/** The pairs that break the rule: fewer than MIN_DIFFERENCES main decisions apart. */
export const tooAlike = (pairs: readonly PairDiff[]): PairDiff[] => pairs.filter((p) => p.total < MIN_DIFFERENCES);

export interface Unchanging {
  card: string;
  character: string;
  pick: string;
  /** How many of the character's runs answered it. */
  runs: number;
}

/**
 * Cards at a desk whose answer never changes across one character's runs: answered in
 * at least two of them, always the same way.
 */
export function neverChanges(runs: readonly VarietyRun[], desk: Checkpoint): Unchanging[] {
  const out: Unchanging[] = [];
  for (const character of charactersOf(runs)) {
    const picks = new Map<string, string[]>();
    for (const r of runsOf(runs, character))
      for (const a of r.answers) if (a.desk === desk) picks.set(a.card, [...(picks.get(a.card) ?? []), a.pick]);
    for (const [card, list] of picks)
      if (list.length >= 2 && new Set(list).size === 1) out.push({ card, character, pick: list[0], runs: list.length });
  }
  return out.sort((x, y) => x.card.localeCompare(y.card) || x.character.localeCompare(y.character));
}

export interface Unreturned {
  /** `fact:<id>` or `claim:<id>`. */
  item: string;
  /** How many runs put it on file at this desk. */
  runs: number;
}

/**
 * Facts and claims put on file at a desk that never come back: in no run is a
 * later card dealt for them (VarietyAnswer.reads).
 */
export function neverReturn(runs: readonly VarietyRun[], desk: Checkpoint): Unreturned[] {
  const put = new Map<string, number>();
  const back = new Set<string>();
  for (const r of runs) {
    const here = new Set<string>();
    r.answers.forEach((a, i) => {
      if (a.desk !== desk) return;
      for (const item of a.put) {
        here.add(item);
        if (r.answers.slice(i + 1).some((later) => later.reads.includes(item))) back.add(item);
      }
    });
    for (const item of here) put.set(item, (put.get(item) ?? 0) + 1);
  }
  return [...put].filter(([item]) => !back.has(item)).map(([item, n]) => ({ item, runs: n }))
    .sort((x, y) => y.runs - x.runs || x.item.localeCompare(y.item));
}

export interface Identical {
  card: string;
  /** The two characters compared, in the order the runs list them. */
  characters: [string, string];
  /** Runs with the same number where both answered the card, and in how many of those the answers matched. */
  same: number;
  of: number;
}

/**
 * Cards at a desk that two characters answer the same way in every pair of runs with
 * the same number (same destination and bulletin) where both were asked it, at
 * least twice.
 */
export function identicalAcross(runs: readonly VarietyRun[], desk: Checkpoint): Identical[] {
  const out: Identical[] = [];
  const chars = charactersOf(runs);
  for (let i = 0; i < chars.length; i++)
    for (let j = i + 1; j < chars.length; j++) {
      const tally = new Map<string, { same: number; of: number }>();
      for (const ra of runsOf(runs, chars[i])) {
        const rb = runsOf(runs, chars[j]).find((x) => x.n === ra.n);
        if (!rb) continue;
        for (const a of ra.answers) {
          if (a.desk !== desk) continue;
          const b = rb.answers.find((x) => x.desk === desk && x.card === a.card);
          if (!b) continue;
          const t = tally.get(a.card) ?? { same: 0, of: 0 };
          tally.set(a.card, { same: t.same + (a.pick === b.pick ? 1 : 0), of: t.of + 1 });
        }
      }
      for (const [card, t] of tally)
        if (t.of >= 2 && t.same === t.of) out.push({ card, characters: [chars[i], chars[j]], ...t });
    }
  return out.sort((x, y) => x.card.localeCompare(y.card));
}

export interface Packed {
  document: string;
  /** Runs that packed it. */
  packed: number;
  /** Runs that showed it at this desk. */
  shown: number;
}

/** Every packed document, most packed first, with how often it was shown at this desk. */
export function mostPacked(runs: readonly VarietyRun[], desk: Checkpoint): Packed[] {
  const docs = new Map<string, Packed>();
  for (const r of runs) {
    for (const d of r.loadout) {
      const p = docs.get(d) ?? { document: d, packed: 0, shown: 0 };
      docs.set(d, { ...p, packed: p.packed + 1 });
    }
    const shown = new Set(r.answers.filter((a) => a.desk === desk).map((a) => documentOf(a.pick)).filter((d): d is string => !!d));
    for (const d of shown) {
      const p = docs.get(d) ?? { document: d, packed: 0, shown: 0 };
      docs.set(d, { ...p, shown: p.shown + 1 });
    }
  }
  return [...docs.values()].sort((x, y) => y.packed - x.packed || y.shown - x.shown || x.document.localeCompare(y.document));
}

export interface PickShare {
  /** `card.approach`. */
  key: string;
  picked: number;
  offers: number;
  share: number;
  /** Picked in more than PICK_SHARE_MAX of its offers. */
  over: boolean;
}

/**
 * For every approach offered at a desk alongside at least one other, the share of
 * those offers where it was picked. Highest share first.
 */
export function pickShares(runs: readonly VarietyRun[], desk: Checkpoint): PickShare[] {
  const tally = new Map<string, { picked: number; offers: number }>();
  for (const r of runs)
    for (const a of r.answers) {
      if (a.desk !== desk || a.offered.length < 2) continue;
      const picked = approachOf(a.pick);
      for (const o of new Set(a.offered)) {
        const key = `${a.card}.${o}`;
        const t = tally.get(key) ?? { picked: 0, offers: 0 };
        tally.set(key, { picked: t.picked + (o === picked ? 1 : 0), offers: t.offers + 1 });
      }
    }
  return [...tally].map(([key, t]) => ({ key, ...t, share: t.picked / t.offers, over: t.picked / t.offers > PICK_SHARE_MAX }))
    .sort((x, y) => y.share - x.share || y.offers - x.offers || x.key.localeCompare(y.key));
}

function charactersOf(runs: readonly VarietyRun[]): string[] {
  return [...new Set(runs.map((r) => r.character))];
}

function runsOf(runs: readonly VarietyRun[], character: string): VarietyRun[] {
  return runs.filter((r) => r.character === character).sort((x, y) => x.n - y.n);
}
