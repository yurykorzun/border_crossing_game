// How alike five consecutive runs are, and which cards never change (bzo.5).
// `npm run variety`
//
// Each character plays RUNS consecutive Arrival runs with the situational bot
// (src/game/bots.ts), seeds 1..RUNS. Run i goes to DESTINATION_IDS[i % 3] on
// bulletin BULLETINS[(i + floor(i / 3)) % 3], so no two runs in a row share
// either, and packs the way a player who read the briefing would: the packing
// that covers most standing rules and the bulletin's warning, taking a different
// one of the best when the run before packed the same. The comparison is
// src/game/variety.ts. It exits 1 naming each pair of one character's runs that
// differ in fewer than MIN_DIFFERENCES of the 6 main decisions, else 0.
// It only reports: src/game/variety.test.ts does not run it on the real content yet (bzo.4).
import { playRun } from '../src/game/bots';
import { condNeeds } from '../src/game/consequence';
import { legalActions, newRun } from '../src/game/engine';
import type { RunSetup } from '../src/game/engine';
import { CORE_CARDS, ENCOUNTER_BY_ID, INSPECTION_BY_ID } from '../src/game/content/encounters';
import { DEFAULT_LEVEL, levelOf } from '../src/game/content/levels';
import { BULLETINS, CHARACTER_IDS, DESTINATION_IDS, coversWarning } from '../src/game/content/world';
import { playStep } from '../src/game/play';
import type { CharacterId, Cond, RunState } from '../src/game/types';
import { CHECKPOINTS } from '../src/game/types';
import { rulesCovered, walkSetups } from '../src/game/walk';
import {
  MAIN_DECISIONS, MIN_DIFFERENCES, PICK_SHARE_MAX, identicalAcross, mostPacked, neverChanges, neverReturn, pairDiffs, pickShares, tooAlike,
} from '../src/game/variety';
import type { VarietyAnswer, VarietyRun } from '../src/game/variety';

const RUNS = 5;
const LEVEL = DEFAULT_LEVEL;
const SETUPS = walkSetups(LEVEL);

/** The setup for a character's run i (0-based): see the header. */
function setupFor(character: CharacterId, i: number, before?: RunSetup): RunSetup {
  const destination = DESTINATION_IDS[i % DESTINATION_IDS.length];
  const bulletin = BULLETINS[(i + Math.floor(i / DESTINATION_IDS.length)) % BULLETINS.length];
  const here = SETUPS.filter((s) => s.character === character && s.destination === destination && s.bulletin === bulletin);
  const score = (s: RunSetup) => rulesCovered(s.loadout, destination) + (coversWarning(s.loadout, bulletin) ? 1 : 0);
  const top = Math.max(...here.map(score));
  const best = here.filter((s) => score(s) === top);
  const fresh = best.filter((s) => !before || s.loadout.join() !== before.loadout.join());
  const from = fresh.length ? fresh : best;
  return { ...from[i % from.length], seed: i + 1 };
}

const needs = (c: Cond | undefined): string[] => {
  const n = condNeeds(c);
  return [...n.facts.map((f) => `fact:${f}`), ...n.claims.map((x) => `claim:${x}`)];
};

/** What a card was dealt for: its issue and condition, the facts it asks about, the claims an inspection reminds you of. */
function readsOf(card: string): string[] {
  const e = ENCOUNTER_BY_ID.get(card);
  if (e) return [...needs(e.issue), ...needs(e.when), ...(e.asks ?? []).map((f) => `fact:${f}`)];
  const insp = INSPECTION_BY_ID.get(card);
  return insp ? [...needs(insp.when), ...insp.remind.map((x) => `claim:${x}`)] : [];
}

/** Replays a bot run with playStep(), which writes each answer down, and reads the answers with the approaches that were open. */
function transcript(setup: RunSetup, character: CharacterId, n: number): { run: VarietyRun; ending: string } {
  const run = playRun('situational', setup);
  const core = (desk: (typeof CHECKPOINTS)[number]) => levelOf({ level: LEVEL }).core?.[desk] ?? CORE_CARDS[desk];
  let s: RunState = newRun(setup);
  const offered = new Map<string, string[]>();
  const answers: VarietyAnswer[] = [];
  for (const action of run.actions) {
    const sc = s.screen;
    const onCard = sc.kind === 'encounter' || sc.kind === 'inspection';
    // The approaches open on the card, read before "Show a document" opens its list.
    if (onCard && !s.documentList)
      offered.set(sc.id, [...new Set(legalActions(s).flatMap((a) => (a.type === 'choose' ? [a.approach] : [])))]);
    const before = s.answers?.length ?? 0;
    s = playStep(s, action);
    const added = s.answers?.length ?? 0;
    if (!onCard || added <= before) continue;
    const a = s.answers![added - 1];
    answers.push({
      desk: a.desk, card: a.card, pick: a.vars?.card ? `${a.pick}:${a.vars.card}` : a.pick,
      main: !a.inspection && core(a.desk).includes(a.card),
      offered: offered.get(a.card) ?? [],
      put: [...(a.recorded ?? []).map((f) => `fact:${f}`), ...(a.claimed ?? []).map((x) => `claim:${x}`)],
      reads: a.about ? [`claim:${a.about.claim}`, `fact:${a.about.fact}`] : readsOf(a.card),
    });
  }
  if (s.ending !== run.final.ending) throw new Error(`replay of ${character} run ${n} ended ${s.ending}, the bot's ended ${run.final.ending}`);
  return { run: { character, n, loadout: setup.loadout, answers }, ending: s.ending ?? '-' };
}

const runs: VarietyRun[] = [];
const setups: { character: CharacterId; n: number; setup: RunSetup; ending: string }[] = [];
for (const character of CHARACTER_IDS) {
  let before: RunSetup | undefined;
  for (let i = 0; i < RUNS; i++) {
    const setup = setupFor(character, i, before);
    before = setup;
    const { run, ending } = transcript(setup, character, i + 1);
    runs.push(run);
    setups.push({ character, n: i + 1, setup, ending });
  }
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const pairs = pairDiffs(runs);

console.log(`Variety: ${RUNS} consecutive situational runs per character, level ${LEVEL}`);
for (const x of setups)
  console.log(`  ${x.character} #${x.n}  seed ${x.setup.seed}  ${x.setup.destination} / ${x.setup.bulletin} / ${x.setup.loadout.join(' + ')}  -> ${x.ending}`);

for (const desk of CHECKPOINTS) {
  console.log(`\n== ${desk}`);
  console.log(`  pairwise differences in this desk's ${MAIN_DECISIONS / CHECKPOINTS.length} main decisions:`);
  for (const character of CHARACTER_IDS)
    console.log(`    ${character.padEnd(6)} ${pairs.filter((p) => p.character === character).map((p) => `${p.a}-${p.b}:${p.byDesk[desk]}`).join('  ')}`);

  const never = neverChanges(runs, desk);
  console.log(`  never changes (${new Set(never.map((x) => x.card)).size} cards):`);
  for (const x of never) console.log(`    ${x.card.padEnd(18)} ${x.character.padEnd(6)} always ${x.pick} (${x.runs} runs)`);

  const unreturned = neverReturn(runs, desk);
  console.log(`  put on file here and never come back (${unreturned.length}):`);
  for (const x of unreturned) console.log(`    ${x.item.padEnd(28)} put in ${x.runs} runs`);

  const same = identicalAcross(runs, desk);
  console.log(`  identical across characters (${same.length}):`);
  for (const x of same) console.log(`    ${x.card.padEnd(18)} ${x.characters.join(' = ')} in ${x.same} of ${x.of} paired runs`);

  console.log('  most packed (runs packed, runs shown here):');
  for (const x of mostPacked(runs, desk).slice(0, 5)) console.log(`    ${x.document.padEnd(20)} packed ${x.packed}  shown here ${x.shown}`);

  const shares = pickShares(runs, desk);
  const over = shares.filter((x) => x.over);
  console.log(`  approach pick shares, offered beside another (${over.length} over ${pct(PICK_SHARE_MAX)}):`);
  for (const x of shares) console.log(`    ${x.key.padEnd(34)} ${`${x.picked}/${x.offers}`.padStart(6)} ${pct(x.share).padStart(5)}${x.over ? '  OVER' : ''}`);
}

console.log(`\nPairwise differences in all ${MAIN_DECISIONS} main decisions (the rule: at least ${MIN_DIFFERENCES}):`);
for (const character of CHARACTER_IDS)
  console.log(`  ${character.padEnd(6)} ${pairs.filter((p) => p.character === character).map((p) => `${p.a}-${p.b}:${p.total}`).join('  ')}`);
const bad = tooAlike(pairs);
for (const p of bad) console.log(`  TOO ALIKE ${p.character} runs ${p.a} and ${p.b}: ${p.total} of ${MAIN_DECISIONS} differ`);
console.log(bad.length ? `${bad.length} of ${pairs.length} pairs are too alike` : `all ${pairs.length} pairs differ in at least ${MIN_DIFFERENCES}`);
if (bad.length) process.exitCode = 1;
