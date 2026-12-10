// The rules. Pure: newRun() builds a state, step() takes a state and an action
// and returns the next state. The UI only renders state and sends actions.

import type {
  Action, AnswerLabel, Approach, BulletinId, CarriedClaim, DestinationId, CarriedFile, CharacterId, CheckCase, Checkpoint, ClaimId, Cond, ContactId, Effect, Encounter,
  CheckId, EndingId, EvidenceId, FactId, FactMap, Inspection, InspectionReason, InspectionResult, LevelId, LogEntry, OnFileTier, QueueMood, ReactionKind, Role, RunState, Screen, ScrutinyReason, SpotFound, Stayed, Topic, WaitAction,
} from './types';
import { CHECKPOINTS, FACT_IDS } from './types';
import {
  BEAT_COUNT, CHARACTERS, DEFAULT_DESTINATION, DESTINATIONS, EVIDENCE, FACT_TIERS, HARMLESS_FACTS, LAST_HOURS, MAX_SCRUTINY, OFFICERS, SCRUTINY_AFTER_INSPECTION, SPOT_CHECK_HOURS, BULLETIN_TOPICS, canConfirm, coversWarning, packingFor, writesDown,
} from './content/world';
import { CHALLENGES, CHALLENGE_PAIRS, CHECKS, CLARIFIED_BY, CORE_CARDS, ENCOUNTERS, ENCOUNTER_BY_ID, INSPECTIONS, INSPECTION_BY_ID, catchKind } from './content/encounters';
import { DEFAULT_LEVEL, dealsCard, levelOf } from './content/levels';
import { has, own } from '../i18n';
import { nextRandom, randomDealer } from './rng';
import type { Dealer } from './rng';

export interface RunSetup {
  /** The level to play (LEVELS in src/game/content/levels.ts). Unset: Arrival. */
  level?: LevelId;
  /**
   * Where your father's hospital is (DESTINATIONS in src/game/content/world.ts), in a level
   * with destinations (Level.destinations). Unset there: Capital. A level without them refuses one.
   */
  destination?: DestinationId;
  character: CharacterId;
  loadout: EvidenceId[];
  bulletin: BulletinId;
  seed: number;
  /**
   * The file from the crossing before, in a level that reads one (Level.readsFile):
   * the player's own, or a seeded default (defaultFile() in src/game/carry.ts) for a
   * standalone run. It must be this traveler's.
   */
  file?: CarriedFile;
  /**
   * In a level with contact statements (Level.statements), the one given to the
   * border before you came. Unset: drawn from the seed, the way the app draws the bulletin.
   */
  statement?: FactId;
}

/** The contact statement a run starts with, or undefined in a level that has none. */
export function statementOf(setup: RunSetup): FactId | undefined {
  const level = levelOf(setup);
  const statements = level.statements ?? [];
  if (!statements.length) return undefined;
  if (setup.statement && !statements.includes(setup.statement)) throw new Error(`${setup.statement} is not a statement in ${level.id}`);
  return setup.statement ?? statements[Math.abs(Math.floor(setup.seed / 3)) % statements.length];
}

/** A claim a later desk quotes: with its date, desk and card, or only the crossing in a file saved before `said` existed. */
export type FileQuote = CarriedClaim | Pick<CarriedClaim, 'claim' | 'crossing'>;

/**
 * The claims a carried file quotes: its `said` list, or, in a file saved before that
 * list existed, each of its `claims` with only the crossing it came from.
 */
export const fileSaid = (file: CarriedFile | undefined): FileQuote[] =>
  !file ? [] : file.said ?? file.claims.map((claim) => ({ claim, crossing: file.level }));

/**
 * The claim a carried file is quoted on: why you came if it says, else the first thing it
 * has you saying. Never a stay answer: "I don't know yet" does not say why you came.
 */
export function fileClaim(file: CarriedFile | undefined): FileQuote | undefined {
  const said = fileSaid(file).filter((c) => c.claim !== 'stayUndecided' && c.claim !== 'stayUntilRecovered');
  return said.find((c) => c.claim === 'familyVisit' || c.claim === 'shortTrip') ?? said[0];
}

/**
 * Where the entry form on a carried file says you would stay (d_stayed): the place its
 * claim names (hotelStay, stayingWithFamily), else the place the document shown for "Who
 * will you stay with?" names (EvidenceCard.stayed), else none. fileLine() quotes the same.
 */
export function fileStayed(file: CarriedFile | undefined): Stayed {
  const c = fileSaid(file).find((x) => x.claim === 'stayingWithFamily' || x.claim === 'hotelStay');
  if (c) return c.claim === 'hotelStay' ? 'hotel' : 'family';
  const doc = fileStayedDoc(file);
  return (doc && EVIDENCE[doc].stayed) || 'none';
}

/**
 * The document the entry form's stay comes from (the deed, your mother's letter) when no
 * claim names a place: fileLine() quotes it on d_stayed, so a reaction names it too (azv.15).
 */
export function fileStayedDoc(file: CarriedFile | undefined): EvidenceId | undefined {
  if (fileSaid(file).some((x) => x.claim === 'stayingWithFamily' || x.claim === 'hotelStay')) return undefined;
  return file?.shownOn?.p_host;
}

/** What the clerk says when your answer names another place than the entry form (formDiffers()). */
export function formDiffersLine(file: CarriedFile | undefined, differs: Stayed): { key: string; vars?: Record<string, string> } {
  const doc = fileStayedDoc(file);
  return doc ? { key: 'form.differs.shown', vars: { cardThe: doc } } : { key: `form.differs.${differs}` };
}

/** The contact a carried file names that a desk asks about: a relative before your mother. */
export const fileContact = (file: CarriedFile | undefined): ContactId | undefined =>
  file?.named.find((c) => c !== 'mother') ?? file?.named[0];

export function newRun(setup: RunSetup): RunState {
  const ch = CHARACTERS[setup.character];
  if (setup.loadout.length !== ch.evidenceSlots) throw new Error(`${ch.id} takes ${ch.evidenceSlots} evidence cards`);
  const level = levelOf(setup);
  if (level.readsFile && !setup.file) throw new Error(`${level.id} opens with a file from your last crossing`);
  // One traveler's file never opens another's crossing.
  if (setup.file && setup.file.character !== ch.id) throw new Error(`${setup.file.character}'s file cannot open ${ch.id}'s crossing`);
  const statement = statementOf(setup);
  if (setup.destination && !level.destinations) throw new Error(`${level.id} has no destinations`);
  const destination = level.destinations ? setup.destination ?? DEFAULT_DESTINATION : undefined;
  // A document kept for one region's rule is not packed for anywhere else (EvidenceCard.destination).
  const elsewhere = setup.loadout.find((id) => !packingFor(destination).includes(id));
  if (elsewhere) throw new Error(`${elsewhere} is only packed for ${EVIDENCE[elsewhere].destination}`);
  // Old records the passport desk has at once (Character.onFile).
  const onFile = (ch.onFile ?? []).reduce<FactMap>((m, f) => teach(m, f, desksLearning(setup.bulletin, 'passport')), {});
  return {
    ...(level.readsFile && setup.file ? { file: setup.file } : {}),
    v: 2,
    level: setup.level ?? DEFAULT_LEVEL,
    seed: setup.seed,
    rng: setup.seed,
    character: ch.id,
    bulletin: setup.bulletin,
    ...(destination ? { destination } : {}),
    loadout: [...setup.loadout],
    used: [],
    exposed: [],
    calledIn: [],
    time: level.startTime,
    travel: tripTime({ level: level.id, destination }),
    scrutiny: ch.startScrutiny,
    // Leaving, every desk has your entry record from the crossing in.
    // A contact statement was given before you came, so every desk has it too.
    facts: {
      ...onFile,
      ...(level.readsFile ? { entryRecord: [...CHECKPOINTS] } : {}),
      ...(statement ? { [statement]: [...CHECKPOINTS] } : {}),
    },
    claims: [],
    logged: {},
    saidAt: {},
    saidOn: {},
    medicine: true,
    perkUsed: false,
    withdrew: false,
    checkpoint: 0,
    slot: 0,
    seen: [],
    streak: 0,
    pending: [],
    screen: { kind: 'between', next: 0 },
    reaction: null,
    log: [],
    decisions: 0,
    inspections: 0,
    ending: null,
  };
}

/**
 * The setup a run was started from: its level, traveler, packing, bulletin and seed.
 * "Play again with the same setup" starts newRun() from it, so the deal comes out the
 * same and only the player's answers differ.
 */
export const setupOf = (s: RunState): RunSetup => ({
  level: s.level ?? DEFAULT_LEVEL,
  character: s.character,
  loadout: [...s.loadout],
  bulletin: s.bulletin,
  ...(destinationOf(s) ? { destination: destinationOf(s) } : {}),
  seed: s.seed,
  ...(s.file ? { file: s.file } : {}),
  ...(statementIn(s) ? { statement: statementIn(s) } : {}),
});

/** Where the run goes: its destination, Capital in an Arrival save from before destinations, none in a level without them. */
export const destinationOf = (s: { level?: LevelId; destination?: DestinationId }): DestinationId | undefined =>
  levelOf(s).destinations ? s.destination ?? DEFAULT_DESTINATION : undefined;

/**
 * Hours the trip from the border takes before anything delays it: the destination's travel
 * time in a level with destinations, else the level's minTripTime.
 */
export function tripTime(s: { level?: LevelId; destination?: DestinationId }): number {
  const to = destinationOf(s);
  return to ? DESTINATIONS[to].travel : levelOf(s).minTripTime;
}

/** The contact statement on this run's file, if its level has them. */
const statementIn = (s: RunState): FactId | undefined => levelOf(s).statements?.find((f) => s.facts[f]);

// ── What each official knows

/** The desk the run is at: where a fact that comes out now is known. */
export const deskOf = (s: RunState): Checkpoint => CHECKPOINTS[Math.min(s.checkpoint, CHECKPOINTS.length - 1)];

/** Every fact that came out anywhere, in the order it came out. */
export const factIds = (s: RunState): FactId[] => Object.keys(s.facts) as FactId[];

/** Whether the official at `desk` (the current one by default) knows `f`. */
export const knows = (s: RunState, f: FactId, desk: Checkpoint = deskOf(s)): boolean => !!s.facts[f]?.includes(desk);

/**
 * How `f` sits on file: flagged once it was the reason scrutiny rose, else its
 * tier in FACT_TIERS (recorded before you arrived, or confirmed on this crossing).
 */
export const factTier = (s: Pick<RunState, 'flagged'>, f: FactId): OnFileTier =>
  s.flagged?.includes(f) ? 'flagged' : FACT_TIERS[f];

/**
 * The facts on file before this crossing began: the traveler's old records (Character.onFile),
 * the entry record of a level that reads a file, and a contact statement given before you came.
 */
export function oldRecords(s: RunState): FactId[] {
  const level = levelOf(s);
  return [...(CHARACTERS[s.character].onFile ?? []), ...(level.readsFile ? ['entryRecord' as const] : []), ...(level.statements ?? []).filter((f) => s.facts[f])];
}

/**
 * The tier a card line names a fact by (knownLine(), caughtLine()): factTier(), except that
 * a recorded fact put on file on this crossing (your mother's address, given at a desk) is
 * not "Old records": it reads as confirmed, because the line would say it was there before.
 */
export function lineTier(s: RunState, f: FactId): OnFileTier {
  const tier = factTier(s, f);
  return tier === 'recorded' && !oldRecords(s).includes(f) ? 'confirmed' : tier;
}

/** What the official at `desk` knows, in the order it came out. */
export const knownAt = (s: RunState, desk: Checkpoint = deskOf(s)): FactId[] => factIds(s).filter((f) => knows(s, f, desk));

/** The desk after `desk`, or undefined after the last one. */
export const nextDesk = (desk: Checkpoint): Checkpoint | undefined => CHECKPOINTS[CHECKPOINTS.indexOf(desk) + 1];

/** `facts` with `f` known at `desks` too, desks kept in CHECKPOINTS order. */
function teach(facts: FactMap, f: FactId, desks: Checkpoint[]): FactMap {
  const had = facts[f] ?? [];
  if (facts[f] && desks.every((d) => had.includes(d))) return facts;
  return { ...facts, [f]: CHECKPOINTS.filter((d) => had.includes(d) || desks.includes(d)) };
}

/**
 * The desks that learn a fact when it comes out at `desk`: that desk, and with
 * the records bulletin every later one, through the shared records system.
 */
export function desksLearning(bulletin: BulletinId, desk: Checkpoint): Checkpoint[] {
  return bulletin === 'records' ? CHECKPOINTS.slice(CHECKPOINTS.indexOf(desk)) : [desk];
}

/** The desks that wrote `c` down, in CHECKPOINTS order. Empty: only said aloud, or not said. */
export const loggedAt = (s: RunState, c: ClaimId): Checkpoint[] => s.logged?.[c] ?? [];

/** `s` after claiming `c` here: on the record of what you said, and written down if this officer does (writesDown). */
function claim(s: RunState, c: ClaimId): RunState {
  const desk = deskOf(s);
  const card = s.screen.kind === 'encounter' || s.screen.kind === 'inspection' ? s.screen.id : undefined;
  const n = s.claims.includes(c) ? s : {
    ...s, claims: [...s.claims, c], saidAt: { ...s.saidAt, [c]: desk }, ...(card ? { saidOn: { ...s.saidOn, [c]: card } } : {}),
  };
  const had = loggedAt(n, c);
  if (!writesDown(desk, c) || had.includes(desk)) return n;
  return { ...n, logged: { ...n.logged, [c]: CHECKPOINTS.filter((d) => had.includes(d) || d === desk) } };
}

/** The facts a send effect passes on: the ones it names (all by default) that this desk knows. */
export const sentFacts = (s: RunState, e: { facts?: FactId[] }): FactId[] => (e.facts ?? knownAt(s)).filter((f) => knows(s, f));

// ── Conditions

export function check(cond: Cond | undefined, s: RunState): boolean {
  if (!cond) return true;
  const ch = CHARACTERS[s.character];
  if (cond.character && cond.character !== s.character) return false;
  if (cond.background && !ch.background.includes(cond.background)) return false;
  if (cond.bulletin && cond.bulletin !== s.bulletin) return false;
  if (cond.destination && cond.destination !== destinationOf(s)) return false;
  if (cond.facts && !cond.facts.every((f) => knows(s, f))) return false;
  if (cond.noFacts && cond.noFacts.some((f) => knows(s, f))) return false;
  if (cond.claims && !cond.claims.every((c) => s.claims.includes(c))) return false;
  if (cond.noClaims && cond.noClaims.some((c) => s.claims.includes(c))) return false;
  if (cond.contactFree && !cond.contactFree.some((c) => ch.contacts.includes(c) && !s.exposed.includes(c))) return false;
  if (cond.lastHours !== undefined && (s.time <= LAST_HOURS) !== cond.lastHours) return false;
  if (cond.spareAfter && !(spareAfter(s, cond.spareAfter.answer) <= cond.spareAfter.atMost)) return false;
  if (cond.holds && !cardFor(s, cond.holds)) return false;
  if (cond.used && !cond.used.every((c) => s.used.includes(c))) return false;
  if (cond.flagged !== undefined && knownAt(s).some((f) => factTier(s, f) === 'flagged') !== cond.flagged) return false;
  if (cond.any && !cond.any.some((c) => check(c, s))) return false;
  if (cond.not && check(cond.not, s)) return false;
  if (cond.fileSaid) {
    const c = fileClaim(s.file);
    if (!c || !cond.fileSaid.includes(c.claim)) return false;
  }
  if (cond.fileNamed !== undefined && (fileContact(s.file) !== undefined) !== cond.fileNamed) return false;
  if (cond.fileDisproved !== undefined && !!s.file?.disproved?.length !== cond.fileDisproved) return false;
  if (cond.fileDeclared && !(s.file?.declared && cond.fileDeclared.includes(s.file.declared))) return false;
  if (cond.fileClaims && !cond.fileClaims.some((c) => s.file?.claims.includes(c))) return false;
  if (cond.fileStayed && !(s.file && cond.fileStayed.includes(fileStayed(s.file)))) return false;
  return true;
}

// ── What is on screen

/**
 * The checkpoint the screen is at, as an index into CHECKPOINTS. The last
 * reaction at a checkpoint shows with the next queue already set, so until it
 * is acknowledged the strip, scene and officer stay on the one just finished.
 */
export function shownCheckpoint(s: RunState): number {
  if (s.screen.kind === 'between') return Math.max(0, s.screen.next - (s.reaction ? 1 : 0));
  return Math.min(s.checkpoint, CHECKPOINTS.length - 1);
}

/**
 * Who speaks on screen, for the label over the officer: while a reaction shows, whoever
 * gave it (the supervisor's answers to an inspection are `insp.` lines, and they stay hers
 * after the inspection card is gone, dap.46); else the supervisor on an inspection card,
 * and the desk's officer anywhere else.
 */
export function speakerOf(s: RunState): Checkpoint | 'inspection' {
  const first = s.reaction?.[0]?.key;
  if (first ? first.startsWith('insp.') : s.screen.kind === 'inspection') return 'inspection';
  return CHECKPOINTS[shownCheckpoint(s)];
}

export function currentCard(s: RunState): Encounter | Inspection | null {
  if (s.screen.kind === 'encounter') return ENCOUNTER_BY_ID.get(s.screen.id) ?? null;
  if (s.screen.kind === 'inspection') return INSPECTION_BY_ID.get(s.screen.id) ?? null;
  return null;
}

export const topicOf = (card: Encounter | Inspection | null): Topic | undefined => card?.topic;

/**
 * Whether document `id` can ever answer `topic` on card `card` (EvidenceCard.notFor), whatever
 * was said; and the condition that rules it out there when one does (EvidenceCard.blockedBy).
 * answers() and the game map (tools/map.ts) both read it, so the map lists what the engine offers.
 */
export function documentFits(id: EvidenceId, topic: Topic, card?: string): { fits: boolean; blockedBy?: Cond } {
  const c = EVIDENCE[id];
  const fits = c.topics.includes(topic) && !(card && c.notFor?.includes(card));
  return { fits, ...(c.blockedBy && (!c.blockedOn || c.blockedOn.includes(topic)) ? { blockedBy: c.blockedBy } : {}) };
}

/** Whether document `id` answers `topic` now, spent or not; on card `card` when named (EvidenceCard.notFor). */
function answers(s: RunState, id: EvidenceId, topic: Topic, card?: string): boolean {
  const f = documentFits(id, topic, card);
  return f.fits && !(f.blockedBy && check(f.blockedBy, s));
}

/** Every packed, unspent document that answers `topic`, in packing order; on card `card` when named. */
export function cardsFor(s: RunState, topic: Topic, card?: string): EvidenceId[] {
  return s.loadout.filter((id) => !s.used.includes(id) && answers(s, id, topic, card));
}

/**
 * Why an evidence answer on card `card` has no document, when a packed one names
 * its topic (dap.41): 'shown' when that document would answer but was spent on an
 * earlier question, 'notFor' when it does not answer this card (EvidenceCard.notFor),
 * or not while what you said holds (EvidenceCard.blockedBy: the hotel booking once
 * you stay with family, dap.52).
 * Undefined when nothing packed names the topic: then it is "No matching document".
 */
export function emptyReason(s: RunState, topic: Topic, card: string): { blocked: 'shown' | 'notFor'; doc: EvidenceId } | undefined {
  const shown = s.loadout.find((id) => s.used.includes(id) && answers(s, id, topic, card));
  if (shown) return { blocked: 'shown', doc: shown };
  const other = s.loadout.find((id) => EVIDENCE[id].topics.includes(topic) && !answers(s, id, topic, card));
  return other ? { blocked: 'notFor', doc: other } : undefined;
}

/** The first of cardsFor(). */
export const cardFor = (s: RunState, topic: Topic): EvidenceId | undefined => cardsFor(s, topic)[0];

/**
 * The character's contacts from `wanted` (all of them when undefined). With
 * `topic`, only those who can confirm it; null is a topic nobody can confirm.
 */
export function contactsFor(s: RunState, wanted: ContactId[] | undefined, topic?: Topic | null): ContactId[] {
  const ch = CHARACTERS[s.character];
  return (wanted ?? ch.contacts).filter((c) => ch.contacts.includes(c) && (topic === undefined || canConfirm(c, topic ?? undefined)));
}

/** The first unexposed one of contactsFor(). */
export function freeContact(s: RunState, wanted: ContactId[] | undefined, topic?: Topic | null): ContactId | undefined {
  return contactsFor(s, wanted, topic).find((c) => !s.exposed.includes(c));
}

/**
 * noCard: nothing packed answers. shown: a packed document would, but it was shown
 * for an earlier question. notFor: a packed document names the topic but does not
 * answer this card, or not after what you said (blockedBy). noContact: nobody left to name, every contact is named.
 * noOther: someone is still unnamed, but not anyone this answer can name.
 */
export type Unavailable = 'noCard' | 'shown' | 'notFor' | 'noContact' | 'noOther' | null;

export interface Option {
  approach: Approach;
  /** Why it can't be picked right now; null when it can. */
  blocked: Unavailable;
  card?: EvidenceId;
  contact?: ContactId;
  /** contact: what they are asked to confirm (the card's topic). Unset when the answer only names them. */
  vouches?: Topic;
  /** Effects as they would apply now (conditions resolved, character weakness and the officer's reaction added). */
  effects: Effect[];
  /** Facts this answer brings out that the officer here reacts to (officerFlags()). */
  flagged?: FactId[];
  /**
   * A "Show a document" row: the packed documents that answer, in packing order.
   * Choosing it opens their list (documentsOf()) and spends nothing yet.
   */
  documents?: EvidenceId[];
  /** The answer uses a point verified earlier (usesVerified()): it takes its verified effects and opens no check. */
  usesVerified?: true;
  /** A 'shown' or 'notFor' row: the packed document it names (emptyReason()). */
  blockedDoc?: EvidenceId;
  /** An answer that starts a check: the case it will meet (checkCase()), so its line can say so before it is picked. */
  checkResult?: string;
  /**
   * The `.event` text beside the key its label reads (answerKey()), when that wording has one:
   * `enc.p_host.undecided.noRegistration.event` ("Address register check") in the capital.
   */
  event?: string;
}

/**
 * For a contact answer, the topic the contact must be able to confirm: the
 * card's, or null when the card has none. Undefined when no ability is needed.
 */
export const vouchTopic = (a: Approach, topic: Topic | undefined): Topic | null | undefined =>
  a.kind !== 'contact' || a.namesOnly ? undefined : (topic ?? null);

/**
 * The approaches the player sees. Ones that can never apply to this character
 * (a contact they don't have or who can't confirm the card's topic, someone
 * else's perk) are hidden; ones missing a
 * card or an unexposed contact are shown but blocked, so the cost of the loadout
 * is visible.
 */
export function options(s: RunState): Option[] {
  const known = OPTIONS.get(s);
  if (known) return known;
  const out = rowsOf(s);
  OPTIONS.set(s, out);
  return out;
}
/** options() per state object, like CHOICES. */
const OPTIONS = new WeakMap<RunState, Option[]>();

function rowsOf(s: RunState): Option[] {
  const all = choices(s);
  // The list behind "Show a document": only the packed documents that answer, each with its own cost.
  if (s.documentList) return all.filter((o) => o.approach.id === s.documentList && o.card);
  const out: Option[] = [];
  for (const o of all) {
    const docs = o.card && o.approach.kind === 'evidence' ? all.filter((x) => x.approach.id === o.approach.id).map((x) => x.card!) : [];
    if (docs.length < 2) out.push(o);
    // Two or more packed documents answer: one "Show a document" row opens them (documentsOf()).
    else if (docs[0] === o.card) out.push({ approach: o.approach, blocked: null, documents: docs, effects: [] });
  }
  return out;
}

/** The answers behind a "Show a document" row, one per packed document, or [] for any other answer. */
export const documentsOf = (s: RunState, o: Option): Option[] =>
  o.documents ? options({ ...s, documentList: o.approach.id }) : [];

/**
 * choices() for each state object already asked. A state is never changed after it is made
 * (step() returns a new one), so its answers never change either. The walk asks the same
 * state's answers several times per move, and this keeps the destinations walk inside its budget.
 */
const CHOICES = new WeakMap<RunState, Option[]>();

/**
 * Every answer the card has, with one per packed document that fits, before
 * options() puts two or more documents behind one "Show a document" row.
 * The list is shared between callers: read it, never change it.
 */
export function choices(s: RunState): Option[] {
  const known = CHOICES.get(s);
  if (known) return known;
  const out = answersOf(s);
  CHOICES.set(s, out);
  return out;
}

function answersOf(s: RunState): Option[] {
  const card = currentCard(s);
  if (!card) return [];
  const ch = CHARACTERS[s.character];
  const topic = topicOf(card);
  const out: Option[] = [];
  for (const a of card.approaches) {
    if (!check(a.requires, s)) continue;
    if (a.kind === 'perk' && !(topic && ch.perkTopics.includes(topic))) continue;
    const vouches = vouchTopic(a, topic);
    if (a.kind === 'contact' && !contactsFor(s, a.contacts, vouches).length) continue;
    if (a.kind === 'perk' && s.perkUsed) continue;
    // Every packed document that answers the question is its own answer, with its own cost.
    const cards: (EvidenceId | undefined)[] = a.kind === 'evidence' ? cardsFor(s, a.topic!, card.id) : [undefined];
    if (!cards.length) cards.push(undefined);
    for (const ev of cards) {
      let blocked: Unavailable = null;
      let contact: ContactId | undefined;
      // A packed document that names the question says why it is not offered (dap.41).
      const empty = a.kind === 'evidence' && !ev ? emptyReason(s, a.topic!, card.id) : undefined;
      if (a.kind === 'evidence' && !ev) blocked = empty?.blocked ?? 'noCard';
      if (a.kind === 'contact') {
        contact = freeContact(s, a.contacts, vouches);
        // "Nobody left to name" only when every contact is named (dap.46).
        if (!contact) blocked = ch.contacts.every((c) => s.exposed.includes(c)) ? 'noContact' : 'noOther';
      }
      const effects = resolvedEffects(s, a, topic, ev);
      const flagged = officerFlags(s, effects);
      const o: Option = { approach: a, blocked, card: ev, contact, effects: [...effects, ...flagged.map(officerScrutiny(s))] };
      if (vouches) o.vouches = vouches;
      if (empty) o.blockedDoc = empty.doc;
      // The hours read as the wording the label uses: in the capital "I haven't decided yet."
      // is an address register check, not the permit office call it is on the way to Orvek.
      const event = `${answerKey(s, a.id, 'label', ev).replace(/\.label$/, '')}.event`;
      if (has(event)) o.event = event;
      if (flagged.length) o.flagged = flagged;
      if (usesVerified(s, a, topic)) o.usesVerified = true;
      else if (a.check) o.checkResult = checkCase(s, a.check).result;
      out.push(o);
    }
  }
  return out;
}

/**
 * The option a choose action picks. Naming a document picks that document's
 * answer (step() takes it straight from the card; legalActions() offers it only
 * from the open list). Without a document it is the answer on screen, so a
 * scripted pick of 'evidence' shows the one packed document, or opens the list
 * when two or more fit. With the list open, an answer that names no document
 * picks nothing, so a double tap on "Show a document" never spends one.
 */
export function optionFor(s: RunState, action: { approach: string; card?: EvidenceId }): Option | undefined {
  if (action.card) return choices(s).find((o) => o.approach.id === action.approach && o.card === action.card);
  return s.documentList ? undefined : options(s).find((o) => o.approach.id === action.approach);
}

/** The choose action for `o`, naming its document when it shows one. */
export const chooseAction = (o: Option): Action =>
  o.card && o.approach.kind === 'evidence' ? { type: 'choose', approach: o.approach.id, card: o.card } : { type: 'choose', approach: o.approach.id };

/**
 * A no-cost answer: it spends no time, adds no scrutiny, names nobody and puts
 * no new fact on file here or at the next desk. Spending a document is allowed,
 * because the document is the preparation that earned it. Walking away is not
 * an answer, and losing the medicine or the bus connection is a cost.
 */
export function noCost(s: RunState, o: Option): boolean {
  return o.approach.kind !== 'withdraw' && costsOf(s, o).every((c) => c === 'document');
}

/**
 * What an answer spends. time: hours, or a longer trip to the bus. scrutiny:
 * officers watch closer. document: a card from the packing. person: a contact
 * named. belongings: the medicine. disclosure: a fact new to this desk, or sent
 * on new to the next one. Walking away spends none of these: it ends the run.
 */
export type Cost = 'time' | 'scrutiny' | 'document' | 'person' | 'belongings' | 'disclosure';

export function costsOf(s: RunState, o: Option): Cost[] {
  const to = nextDesk(deskOf(s));
  const out = new Set<Cost>();
  if (o.card) out.add('document');
  if (o.contact) out.add('person');
  for (const e of o.effects) {
    if (('time' in e && e.time < 0) || ('travel' in e && e.travel > 0)) out.add('time');
    else if ('scrutiny' in e && e.scrutiny > 0) out.add('scrutiny');
    else if ('loseMedicine' in e && s.medicine) out.add('belongings');
    else if (('fact' in e && !knows(s, e.fact)) || ('send' in e && !!to && sentFacts(s, e).some((f) => !knows(s, f, to)))) out.add('disclosure');
  }
  return [...out];
}

/**
 * What showing document `ev` does on a card about `topic`. A document that
 * settles the question keeps its harmless facts off file: the officer reads it
 * and hands it back.
 */
export function documentEffects(ev: EvidenceId, topic: Topic | undefined): Effect[] {
  const card = EVIDENCE[ev];
  if (!topic || !card.settles?.includes(topic)) return card.onUse;
  return card.onUse.filter((e) => !('fact' in e && HARMLESS_FACTS.includes(e.fact)));
}

function resolvedEffects(s: RunState, a: Approach, topic: Topic | undefined, ev: EvidenceId | undefined): Effect[] {
  const list: Effect[] = [];
  if (ev) list.push(...documentEffects(ev, topic));
  list.push(...answerEffects(s, a, topic));
  const weak = topic && CHARACTERS[s.character].weakTopics.includes(topic);
  if (a.kind === 'verify' && weak && !usesVerified(s, a, topic)) list.push({ time: -1 });
  // Checking a statement from someone called in earlier takes an hour each.
  for (let i = callInsDue(s, a, topic).length; i > 0; i--) list.push({ time: -1 });
  // A place that differs from the entry form is checked against it: an hour (formDiffers()).
  if (formDiffers(s, a, ev)) list.push({ time: -1 });
  const card = s.screen.kind === 'encounter' ? s.screen.id : undefined;
  // The document shown with this answer counts as shown for its own conditions (Cond.used).
  const shown = ev ? { ...s, used: [...s.used, ev] } : s;
  return activeEffects(s, list.filter((e) => check(e.when, shown)), { card });
}

/**
 * On a card whose answers say where you stayed (Approach.stayed, d_stayed): the place the
 * entry form on your carried file names (fileStayed()) when answer `a`, with document `ev`,
 * says another one. Undefined when they match, the form names no place, or the card does
 * not ask where you stayed. A difference is no proof of anything: the clerk checks it.
 */
export function formDiffers(s: RunState, a: Approach, ev: EvidenceId | undefined): Stayed | undefined {
  if (!s.file || s.screen.kind !== 'encounter' || !ENCOUNTER_BY_ID.get(s.screen.id)?.approaches.some((x) => x.stayed)) return undefined;
  const said = ev ? EVIDENCE[ev].stayed : a.stayed;
  const form = fileStayed(s.file);
  return said && form !== 'none' && said !== form ? form : undefined;
}

// ── The officer at the desk

/**
 * The facts in `effects` that the officer at this desk reacts to: ones their
 * priority covers that come out here for the first time, and that the answer
 * does not already add scrutiny for. Only on a desk's own cards, not in an
 * inspection, which a supervisor runs.
 */
export function officerFlags(s: RunState, effects: Effect[]): FactId[] {
  if (s.screen.kind !== 'encounter') return [];
  const out: FactId[] = [];
  for (const r of OFFICERS[deskOf(s)].reactions) {
    if (!check(r.when, s)) continue;
    for (const e of effects) {
      if (!('fact' in e) || !r.reveals.includes(e.fact) || knows(s, e.fact) || out.includes(e.fact)) continue;
      if (effects.some((x) => 'scrutiny' in x && x.reason === e.fact)) continue;
      out.push(e.fact);
    }
  }
  return out;
}

/**
 * The facts in `effects` this officer reads something into (Officer.readings) that
 * come out here for the first time. Each goes on file as a fact; the reading is
 * a separate suspicion line, because confirming a fact never proves what the
 * officer infers from it. Only on a desk's own cards, like officerFlags().
 */
export function officerReadings(s: RunState, effects: Effect[]): FactId[] {
  if (s.screen.kind !== 'encounter') return [];
  const readings = OFFICERS[deskOf(s)].readings;
  return [...new Set(effects.flatMap((e) => ('fact' in e && readings.includes(e.fact) && !knows(s, e.fact) ? [e.fact] : [])))];
}

/**
 * Which of three the challenge card on screen is, and the claim it catches
 * (catchKind()). Undefined on any other card.
 */
export function challengeOf(s: RunState): { claim: ClaimId; fact: FactId; kind: ReactionKind } | undefined {
  if (s.screen.kind !== 'encounter') return undefined;
  const id = s.screen.id as (typeof CHALLENGES)[number];
  if (!CHALLENGES.includes(id)) return undefined;
  const c = caught(s, id);
  return c && { claim: c.claim, fact: c.fact, kind: catchKind(id, c.fact) };
}

/**
 * Which of three the reaction to this answer is, and on a disproof the claim it
 * catches and the record that does. A challenge card says it for every answer
 * (challengeOf()); anywhere else an answer that adds scrutiny says it itself
 * (Approach.reacts). Undefined for an answer nobody holds against you.
 */
export function reactionOf(s: RunState, opt: Option): { kind: ReactionKind; claim?: ClaimId; fact?: FactId } | undefined {
  const c = challengeOf(s);
  if (c) return c;
  const kind = opt.approach.reacts;
  const held = opt.effects.find((e): e is Extract<Effect, { scrutiny: number }> => 'scrutiny' in e && e.scrutiny > 0);
  if (!kind || !held) return undefined;
  if (kind !== 'disproof') return { kind };
  const said = opt.effects.find((e): e is Extract<Effect, { claim: ClaimId }> => 'claim' in e);
  const fact = (FACT_IDS as readonly string[]).includes(held.reason) ? (held.reason as FactId) : undefined;
  return { kind, ...(said ? { claim: said.claim } : {}), ...(fact ? { fact } : {}) };
}

/** The scrutiny the officer here adds for a flagged fact, with the fact as the reason. */
const officerScrutiny = (s: RunState) => (f: FactId): Effect => {
  const r = OFFICERS[deskOf(s)].reactions.find((x) => x.reveals.includes(f) && check(x.when, s));
  return { scrutiny: r?.scrutiny ?? 0, reason: f };
};

/** One part of the known-facts line: a text key and its vars. */
export interface KnownPart {
  key: string;
  vars?: Record<string, string>;
}

/**
 * What the officer at this desk already knows, as one line on every desk card,
 * built from the file. A card that asks about some facts (Encounter.asks, or the
 * pair a challenge card caught) names only one of those, or says nothing on file
 * is about it. Any other card names only what bears on it (bearing()): the
 * newest such fact this desk knows, named by how it sits on file (factTier()),
 * else the newest such claim a desk wrote down. With nothing that bears on the
 * card the line says nothing on file is about it, or that the file is empty when
 * it is (docs/design.md "The known-facts line"). On an inspection the line names the
 * issue it is about instead (Inspection.issue): the supervisor has read the
 * whole file, and the line says whether that point is still open, already checked, or
 * checked at a desk and open again because a flag came after (pointVerified()).
 */
export function knownLine(s: RunState): KnownPart[] {
  if (s.screen.kind === 'inspection') {
    const issue = inspectionIssue(s);
    if (!issue) return [];
    if (!s.verified?.[issue]) return [{ key: `insp.issue.${issue}` }];
    if (pointVerified(s, issue)) return [{ key: `insp.issue.${issue}.verified` }];
    // Reopened: the line names the flag that reopened it (dap.49).
    return [{ key: `insp.issue.${issue}.reopened`, vars: { fact: reopenedBy(s, issue)! } }];
  }
  if (s.screen.kind !== 'encounter') return [];
  // A challenge card's line under the question (caughtLine()) already names the fact that
  // caught you, so this line would only say it a second time (azv.9).
  if ((CHALLENGES as readonly string[]).includes(s.screen.id) && caught(s, s.screen.id)) return [];
  const asks = asksAbout(s, s.screen.id);
  const about = asks ? undefined : bearing(s, s.screen.id);
  const fresh = lineFact(s, asks ?? about!.facts);
  if (asks) {
    // The card asks about it, so a fact the card before named is named again before "nothing on file".
    const fact = fresh ?? knownAt(s).filter((f) => asks.includes(f)).at(-1);
    if (fact) return [factPart(s, fact)];
    // What your last crossing put on file is on the record you carry (CarriedFile.facts), never "Nothing on file".
    const kept = s.file?.facts?.filter((f) => asks.includes(f)).at(-1);
    return [kept ? { key: 'known.file', vars: { fact: kept } } : { key: 'known.asked.none' }];
  }
  // A fact on file outranks a claim, because its tier is what the officer acts on.
  if (fresh) return [factPart(s, fresh)];
  const written = s.claims.filter((c) => about!.claims.includes(c) && loggedAt(s, c).length).at(-1);
  // The claim in this traveler's own wording, as the spot-check names it.
  if (written) return [{ key: 'known.claim', vars: { claim: own(`claim.${written}`, s.character).slice('claim.'.length) } }];
  // Saying a fact that bears on the card again beats saying nothing is on file about it.
  const again = knownAt(s).filter((f) => about!.facts.includes(f)).at(-1);
  if (again) return [factPart(s, again)];
  // A fact or claim that has nothing to do with this card is not named, because naming it reads as a hint (azv.10).
  const empty = !knownAt(s).length && !s.claims.some((c) => loggedAt(s, c).length);
  return [{ key: empty ? 'known.none' : 'known.asked.none' }];
}

/**
 * The fact the known-facts line names on the card on screen, if one is new to it:
 * the newest fact this desk knows (among `asks` when the card asks about some),
 * leaving out what the card before it at this desk already showed (RunState.knownShown).
 */
function lineFact(s: RunState, asks?: FactId[]): FactId | undefined {
  const shown = s.knownShown;
  const skip = shown && s.screen.kind === 'encounter' && shown.card === s.screen.id ? shown.skip : [];
  return knownAt(s).filter((f) => (!asks || asks.includes(f)) && !skip.includes(f)).at(-1);
}

/**
 * The facts on file before the traveler said a word: the old records the passport
 * desk has (Character.onFile), the entry record a level that reads a file opens
 * with, and a contact statement given before you came. Any other fact was put on
 * file on this crossing.
 */
export function startFacts(s: RunState): FactId[] {
  const statement = statementIn(s);
  return [
    ...(CHARACTERS[s.character].onFile ?? []),
    ...(levelOf(s).readsFile && s.file ? (['entryRecord'] as FactId[]) : []),
    ...(statement ? [statement] : []),
  ];
}

/**
 * One fact on the known-facts line, named by its tier. A fact the old records hold
 * that a desk turned up on this crossing reads "On record", never "Old records",
 * because the player just saw it go on file (startFacts()).
 */
function factPart(s: RunState, fact: FactId): KnownPart {
  const tier = factTier(s, fact);
  const key = tier === 'recorded' && !startFacts(s).includes(fact) ? 'found' : tier;
  return { key: `known.fact.${key}`, vars: { fact } };
}

/**
 * What the card before this one at the same desk showed, so the known-facts line
 * on `id` names something else: the fact its line named, and the facts its answer
 * put on file, which the reaction above `id` says. Empty on a desk's first card.
 */
function knownShown(s: RunState, id: string): NonNullable<RunState['knownShown']> {
  const desk = deskOf(s);
  const known = knownAt(s);
  const prev = s.knownShown?.desk === desk ? s.knownShown : undefined;
  const skip = prev ? [...new Set([...(prev.named ? [prev.named] : []), ...known.filter((f) => !prev.known.includes(f))])] : [];
  // The fact knownLine() names on `id`, worked out the same way without building its text.
  const asks = asksAbout(s, id);
  const about = asks ? undefined : bearing(s, id);
  const among = asks ?? about!.facts;
  const fresh = known.filter((f) => among.includes(f) && !skip.includes(f)).at(-1);
  const named = asks ? fresh ?? known.filter((f) => asks.includes(f)).at(-1)
    : fresh ?? (s.claims.some((c) => about!.claims.includes(c) && loggedAt(s, c).length) ? undefined : known.filter((f) => among.includes(f)).at(-1));
  return { card: id, desk, known, skip, ...(named ? { named } : {}) };
}

/** The facts and claims a condition names, wherever they sit in it (any, not). */
function condNames(c: Cond | undefined, out: { facts: Set<FactId>; claims: Set<ClaimId> }): void {
  if (!c) return;
  for (const f of [...(c.facts ?? []), ...(c.noFacts ?? [])]) out.facts.add(f);
  for (const k of [...(c.claims ?? []), ...(c.noClaims ?? []), ...(c.fileSaid ?? []), ...(c.fileClaims ?? [])]) out.claims.add(k);
  for (const x of c.any ?? []) condNames(x, out);
  condNames(c.not, out);
}

const BEARING = new Map<string, { facts: FactId[]; claims: ClaimId[] }>();

/**
 * The facts and claims that bear on card `id`, which the known-facts line on a card
 * with no asks may name (knownLine()): the ones the issue that dealt it names
 * (Encounter.issue), and the ones an answer on it rests on (Approach.requires,
 * Approach.onFile) or can put on file, flag or hold against you, its check
 * included (Effect, Check). An evidence answer counts what each document on its
 * topic puts on file (Evidence.onUse). So the cash card bears on the employer,
 * since a salary explains cash, and never on the father's condition. A contact
 * statement given before you came (the funeral) bears on the opening card too,
 * because the crossing starts from it.
 */
export function bearing(s: RunState, id: string): { facts: FactId[]; claims: ClaimId[] } {
  const got = cardBearing(id);
  const statement = statementIn(s);
  if (!statement || !ENCOUNTER_BY_ID.get(id)?.opening || got.facts.includes(statement)) return got;
  return { facts: [...got.facts, statement], claims: got.claims };
}

/** What bears on card `id` from its content alone (bearing()), worked out once per card. */
function cardBearing(id: string): { facts: FactId[]; claims: ClaimId[] } {
  const hit = BEARING.get(id);
  if (hit) return hit;
  const out = { facts: new Set<FactId>(), claims: new Set<ClaimId>() };
  const effects = (es: readonly Effect[] | undefined) => {
    for (const e of es ?? []) {
      if ('fact' in e) out.facts.add(e.fact);
      if ('claim' in e) out.claims.add(e.claim);
      if ('scrutiny' in e && (FACT_IDS as readonly string[]).includes(e.reason)) out.facts.add(e.reason as FactId);
    }
  };
  const card = ENCOUNTER_BY_ID.get(id);
  if (card) {
    condNames(card.issue, out);
    for (const a of card.approaches) {
      condNames(a.requires, out);
      for (const f of a.onFile ?? []) out.facts.add(f);
      effects(a.effects);
      effects(a.ifVerified);
      if (a.check) {
        for (const k of CHECKS[a.check].cases) effects(k.effects);
        effects(CHECKS[a.check].explain);
      }
      if (a.kind === 'evidence' && a.topic) for (const ev of Object.values(EVIDENCE)) if (ev.topics.includes(a.topic)) effects(ev.onUse);
    }
  }
  const got = { facts: [...out.facts], claims: [...out.claims] };
  BEARING.set(id, got);
  return got;
}

/** The open issue the inspection on screen is about (Inspection.issue), or undefined off one. */
/** The facts card `id` asks about: its own list (Encounter.asks), or on a challenge card the fact it caught. */
function asksAbout(s: RunState, id: string): FactId[] | undefined {
  if ((CHALLENGES as readonly string[]).includes(id)) {
    const c = caught(s, id);
    return c ? [c.fact] : undefined;
  }
  return ENCOUNTER_BY_ID.get(id)?.asks;
}

/**
 * On a desk card at the last desk, once the point the supervisor announced
 * (RunState.supervisor) is settled (pointVerified()), one line says so: she has
 * nothing left to check. While it is open the announcement just read still
 * holds, so nothing repeats it. Undefined anywhere else.
 */
export function supervisorLine(s: RunState): string | undefined {
  const issue = s.supervisor;
  if (!issue || s.inspections || s.screen.kind !== 'encounter' || s.checkpoint !== CHECKPOINTS.length - 1 || !pointVerified(s, issue)) return undefined;
  return `supervisor.settled.${issue}`;
}

/**
 * Whether the inspection card itself is on screen: the "Secondary inspection"
 * header shows only then, not on the reaction to the answer that led to it
 * (dap.49). progressName() in src/ui/parts.tsx and chromeLines() in
 * src/game/transcript.ts both use it, through inspectionReason().
 */
export const onInspectionCard = (s: RunState): boolean => s.screen.kind === 'inspection' && !s.reaction;

/**
 * Why the inspection card on screen was dealt: Scrutiny 3/3, or the point the
 * supervisor announced. Undefined off the inspection card (onInspectionCard()),
 * because on the reaction to its answer choose() has already dropped scrutiny to
 * SCRUTINY_AFTER_INSPECTION. A save from before Screen.reason existed
 * reads as announced when the card is about her point and scrutiny is below the
 * maximum, else as scrutiny.
 */
export function inspectionReason(s: RunState): InspectionReason | undefined {
  if (!onInspectionCard(s)) return undefined;
  if (s.screen.kind === 'inspection' && s.screen.reason) return s.screen.reason;
  return s.supervisor && inspectionIssue(s) === s.supervisor && s.scrutiny < MAX_SCRUTINY ? 'announced' : 'scrutiny';
}

export function inspectionIssue(s: RunState): Topic | undefined {
  return s.screen.kind === 'inspection' ? INSPECTION_BY_ID.get(s.screen.id)?.issue : undefined;
}

/**
 * The inspection card's reminder (dap.17): the first claim in Inspection.remind that you
 * made, in your own wording, so you know what in your file it may touch. Under the
 * known line, on the card's answers only, like that line.
 */
export function remindLine(s: RunState): KnownPart | undefined {
  if (s.screen.kind !== 'inspection' || s.reaction || s.documentList) return undefined;
  const insp = INSPECTION_BY_ID.get(s.screen.id);
  const claim = insp?.remind.find((c) => s.claims.includes(c));
  if (!insp || !claim) return undefined;
  return { key: `insp.${insp.id}.remind`, vars: { claim: own(`claim.${claim}`, s.character).slice('claim.'.length) } };
}

/**
 * How the inspection on screen ends if you let it run (Approach.runs): the first of its
 * results whose `when` holds on the file as the card was dealt. Undefined off one.
 */
export function inspectionResult(s: RunState): InspectionResult | undefined {
  const insp = s.screen.kind === 'inspection' ? INSPECTION_BY_ID.get(s.screen.id) : undefined;
  return insp ? (insp.results.find((r) => check(r.when, s)) ?? { result: 'clear' }).result : undefined;
}

/**
 * The desk the player has just reached: the first card dealt there is on screen,
 * so the officer's priority line shows above it. Undefined anywhere else.
 */
export function deskIntro(s: RunState): Checkpoint | undefined {
  if (s.reaction || s.screen.kind !== 'encounter' || s.slot !== 1) return undefined;
  const card = ENCOUNTER_BY_ID.get(s.screen.id);
  return card && card.checkpoint === CHECKPOINTS[s.checkpoint] ? card.checkpoint : undefined;
}

/**
 * The contacts called in earlier whose statement this card checks: the ones who
 * can confirm its topic. Each costs 1 hour on whatever the player answers, except
 * walking away. Only on a desk's own cards: an inspection is the supervisor's,
 * and its answers keep the price they show, so the statements wait for a
 * later card.
 */
export function callInsDue(s: RunState, a: Approach, topic: Topic | undefined): ContactId[] {
  // A point already verified has nothing left to check, so it takes no hour.
  if (a.kind === 'withdraw' || s.screen.kind === 'inspection' || (topic && pointVerified(s, topic))) return [];
  // A bag search is the officer looking for himself (Encounter.noCallIns), so nobody's statement is checked on it.
  if (s.screen.kind === 'encounter' && ENCOUNTER_BY_ID.get(s.screen.id)?.noCallIns) return [];
  return (s.calledIn ?? []).filter((c) => canConfirm(c, topic));
}

/**
 * The newest fact flagged since `topic` was verified at a desk: the new reason
 * that reopened it. Undefined while the point was never verified or still stands.
 */
export function reopenedBy(s: Pick<RunState, 'verified' | 'flagged'>, topic: Topic): FactId | undefined {
  const v = s.verified?.[topic];
  return v ? (s.flagged ?? []).slice(v.flags).at(-1) : undefined;
}

/**
 * Whether `topic` was verified at a desk and still stands. A point stays
 * resolved until a new reason appears: any fact flagged since it was verified
 * (a reason scrutiny rose) gives the next officer something to point at, so
 * they check it again.
 */
export function pointVerified(s: Pick<RunState, 'verified' | 'flagged'>, topic: Topic): boolean {
  const v = s.verified?.[topic];
  return !!v && v.flags === (s.flagged ?? []).length;
}

/**
 * The points an answer resolves: the card's question when a document answers it
 * or a contact confirms it, and the points the document forwards (EvidenceCard.forwards).
 */
export function pointsResolved(card: EvidenceId | undefined, vouches: Topic | undefined, topic: Topic | undefined): Topic[] {
  const out = new Set<Topic>();
  if (card) {
    if (topic) out.add(topic);
    for (const t of EVIDENCE[card].forwards ?? []) out.add(t);
  }
  if (vouches) out.add(vouches);
  return [...out];
}

/**
 * Whether answer `a` uses a point verified earlier (Approach.ifVerified): on a
 * desk's own card about that point, it takes its verified effects and opens no
 * check. An inspection is the supervisor's, so it never does.
 */
export const usesVerified = (s: RunState, a: Approach, topic: Topic | undefined): boolean =>
  !!a.ifVerified && s.screen.kind === 'encounter' && !!topic && pointVerified(s, topic);

/**
 * Hours left beyond this run's own trip after the border once answer `id` on the card on
 * screen is taken: hours left minus the hours its button shows (resolvedEffects(), so a
 * customs day, a weak topic or a verified point counts as it does there) minus the trip
 * (travelOf(), so Orvek's 3 hours move the line an hour up, azv.3). NaN with no such
 * answer, so no comparison with it holds.
 */
export function spareAfter(s: RunState, id: string): number {
  const card = currentCard(s);
  const a = card?.approaches.find((x) => x.id === id);
  if (!a) return NaN;
  let spent = 0;
  for (const e of resolvedEffects(s, a, topicOf(card), undefined)) {
    if ('time' in e) spent -= e.time;
    else if ('travel' in e) spent += Math.max(0, e.travel);
  }
  return s.time - spent - travelOf(s);
}

/** The answer's own effects, or its verified ones when it uses a verified point. */
const answerEffects = (s: RunState, a: Approach, topic: Topic | undefined): Effect[] =>
  usesVerified(s, a, topic) ? a.ifVerified! : a.effects;

/** Marks `points` verified at this desk, as of the facts flagged now, by document `by` when one settled them. */
function verifyPoints(s: RunState, points: Topic[], by?: EvidenceId): RunState {
  if (!points.length) return s;
  const verified = { ...s.verified };
  for (const t of points) verified[t] = { desk: deskOf(s), flags: (s.flagged ?? []).length, ...(by ? { by } : {}) };
  return { ...s, verified };
}

/** `calledIn` after `c` is exposed: anyone but the protected contact waits to be checked. */
function callIn(s: RunState, c: ContactId): ContactId[] {
  const list = s.calledIn ?? [];
  return c === CHARACTERS[s.character].protectedContact || list.includes(c) ? list : [...list, c];
}

/** Where a scrutiny effect comes from: the card on screen, or the check being resolved. */
export interface ReasonSource {
  card?: string;
  check?: CheckId;
}

/**
 * Whether a scrutiny reason holds: this desk knows the fact (`facts`), or the reason
 * is a check and the effect belongs to its result or to a follow-up only that
 * check deals. Officials need something they can point at.
 */
export function scrutinyApplies(reason: ScrutinyReason, facts: readonly FactId[], from: ReasonSource): boolean {
  if (reason in CHECKS) {
    if (from.check === reason) return true;
    return !!from.card && CHECKS[reason as CheckId].cases.some((c) => c.followUp === from.card);
  }
  return facts.includes(reason as FactId);
}

/**
 * Drops scrutiny effects whose reason this desk does not know. Facts recorded
 * earlier in the same list count, so "Yes, I have both" can put the passport on
 * file and then add scrutiny for it.
 */
export function activeEffects(s: RunState, effects: Effect[], from: ReasonSource): Effect[] {
  const facts = knownAt(s);
  const out: Effect[] = [];
  for (const e of effects) {
    if ('fact' in e && !facts.includes(e.fact)) facts.push(e.fact);
    if ('scrutiny' in e && !scrutinyApplies(e.reason, facts, from)) continue;
    out.push(e);
  }
  return out;
}

/** The effects a check result applies, with conditions and scrutiny reasons resolved. */
export function checkEffects(s: RunState, checkId: CheckId, result: CheckCase): Effect[] {
  return activeEffects(s, (result.effects ?? []).filter((e) => check(e.when, s)), { check: checkId });
}

/** What explaining first applies in a check in stages (Check.explain), conditions and reasons resolved. */
export function explainEffects(s: RunState, checkId: CheckId): Effect[] {
  return activeEffects(s, (CHECKS[checkId].explain ?? []).filter((e) => check(e.when, s)), { check: checkId });
}

/** The facts a check result puts on file. A contact can explain them, never erase them. */
export function checkFindings(s: RunState, checkId: CheckId, result: CheckCase): Effect[] {
  return checkEffects(s, checkId, result).filter((e) => 'fact' in e);
}

// ── Applying things

/**
 * Applies effects whose `when` was already resolved against the state before the
 * action (resolvedEffects, checkEffects, explainEffects). It does not check `when`
 * again, because an earlier effect in the list could change the answer, and the
 * preview the player saw must be what happens.
 */
function apply(s: RunState, effects: Effect[]): RunState {
  let n = s;
  for (const e of effects) {
    if ('time' in e) n = { ...n, time: Math.max(0, n.time + e.time) };
    // Capped at the max, because anything at the max already means an inspection.
    else if ('scrutiny' in e) {
      // A fact that is the reason scrutiny rises reads as flagged from now on (factTier()).
      const reason = e.reason in FACT_TIERS ? (e.reason as FactId) : undefined;
      const flag = e.scrutiny > 0 && reason && !(n.flagged ?? []).includes(reason);
      n = {
        ...n, scrutiny: Math.min(MAX_SCRUTINY, Math.max(0, n.scrutiny + e.scrutiny)),
        ...(flag ? { flagged: [...(n.flagged ?? []), reason], flaggedAt: { ...n.flaggedAt, [reason]: deskOf(n) } } : {}),
      };
    }
    else if ('fact' in e) n = { ...n, facts: teach(n.facts, e.fact, desksLearning(n.bulletin, deskOf(n))) };
    else if ('send' in e) {
      const to = nextDesk(deskOf(n));
      if (to) for (const f of sentFacts(n, e)) n = { ...n, facts: teach(n.facts, f, [to]) };
    }
    else if ('claim' in e) n = claim(n, e.claim);
    else if ('loseMedicine' in e) n = { ...n, medicine: false };
    else if ('travel' in e) n = { ...n, travel: travelOf(n) + Math.max(0, e.travel) };
  }
  return n;
}

/** Hours the trip from the border to the bus takes: the run needs at least this many left. */
export const travelOf = (s: Pick<RunState, 'travel' | 'level' | 'destination'>): number => s.travel ?? tripTime(s);

/**
 * The bus is out of reach: fewer hours left than the trip takes. Time never
 * comes back and the trip never gets shorter, so only Too late or walking away
 * can follow (the walk checks it on every state), and the player may finish quickly.
 */
export const doomed = (s: RunState): boolean => !s.ending && !s.withdrew && s.time < travelOf(s);

/**
 * The hours this crossing can still spend and make the bus: hours left minus the
 * trip after the border. Shown next to the answers as one line (afford()).
 */
export const spareHours = (s: Pick<RunState, 'time' | 'travel' | 'level' | 'destination'>): number => s.time - travelOf(s);

/** The time budget line next to the answers ("You can afford 1 hour."), or undefined once the bus is lost. */
export function afford(s: RunState): { key: string; n: number } | undefined {
  const n = spareHours(s);
  if (n < 0) return undefined;
  return n === 0 ? { key: 'ui.afford.none', n } : { key: 'ui.afford', n };
}

function say(s: RunState, lines: LogEntry[]): RunState {
  return { ...s, reaction: [...(s.reaction ?? []), ...lines], log: [...s.log, ...lines] };
}

export function endingFor(s: RunState): EndingId {
  if (s.withdrew) return 'turnedBack';
  if (s.time < travelOf(s)) return 'tooLate';
  if (!s.medicine || s.exposed.includes(CHARACTERS[s.character].protectedContact)) return 'homeAtCost';
  return 'homeInTime';
}

/**
 * Which text the ending shows, as the part after `ending.` in the key. Too late
 * splits on what the engine knows: no hours left at all means the bus left while
 * you were still at the desks; some hours but fewer than the trip means you got
 * through and arrive after visiting hours. Time never comes back, so 0 at the end
 * means it ran out before the last checkpoint was done.
 */
export function endingText(s: RunState): string {
  const ending = s.ending ?? endingFor(s);
  // Leaving the exit desk without your passport (d_hold): free to go, for now.
  if (ending === 'turnedBack' && s.log.some((l) => /^enc\.d_hold\.(\w+\.)?leave\./.test(l.key))) return 'held';
  return ending === 'tooLate' && s.time === 0 ? 'missedBus' : ending;
}

function finish(s: RunState): RunState {
  return { ...s, screen: { kind: 'ending' }, ending: endingFor(s) };
}

// ── The director

function eligible(s: RunState, e: Encounter): boolean {
  return !s.seen.includes(e.id) && dealsCard(s, e.id) && check(e.when, s) && check(e.issue, s);
}

/** Whether the open issue a follow-up, background or consequence card is about is still on the file (Encounter.issue). */
export const issueOpen = (s: RunState, id: string): boolean => check(ENCOUNTER_BY_ID.get(id)?.issue, s);

/**
 * This desk's core cards in this level: its own (Level.core), else CORE_CARDS,
 * without one whose condition does not hold for this traveler (Encounter.when):
 * the employer abroad is asked only of a traveler who has one.
 */
export const coreCards = (s: RunState): readonly string[] => {
  const desk = deskOf(s) as keyof typeof CORE_CARDS;
  return (levelOf(s).core?.[desk] ?? CORE_CARDS[desk]).filter((id) => check(ENCOUNTER_BY_ID.get(id)?.when, s));
};

/** The next of this desk's two core cards still to be asked, in coreCards() order. */
export function coreLeft(s: RunState): Encounter | undefined {
  const id = coreCards(s).find((c) => !s.seen.includes(c) && dealsCard(s, c));
  return id ? ENCOUNTER_BY_ID.get(id) : undefined;
}

/**
 * The slot a desk's follow-up is dealt in: after both core cards. A desk asks at
 * most one, so a run has 0-3 of them.
 */
export const FOLLOW_UP_SLOT = 2;

/** A calm card has one answer, so tapping it is not a decision. */
export const isCalm = (id: string): boolean => !!ENCOUNTER_BY_ID.get(id)?.calm;

/** Background and consequence cards, follow-ups and inspections escalate; a routine card is a breather. */
export const escalates = (id: string): boolean => ENCOUNTER_BY_ID.get(id)?.kind !== 'routine';

function show(s: RunState, id: string): RunState {
  return { ...s, seen: [...s.seen, id], streak: escalates(id) ? (s.streak ?? 0) + 1 : 0, screen: { kind: 'encounter', id }, knownShown: knownShown(s, id) };
}

/** The routine cards still to be asked at this desk. */
export function routinesLeft(s: RunState): Encounter[] {
  const cp = CHECKPOINTS[Math.min(s.checkpoint, CHECKPOINTS.length - 1)];
  return ENCOUNTERS.filter((e) => e.checkpoint === cp && e.kind === 'routine' && eligible(s, e));
}

/**
 * Follow-ups a run deals at most (background, consequence and follow-up cards; the challenges come
 * on top). A check's own follow-up (its result queued it) may be one more, so a
 * run has 0-3 and what a check found is always asked about.
 */
export const MAX_FOLLOW_UPS = 2;

/** How many follow-ups this run has dealt so far. */
export function followUpsDealt(s: RunState): number {
  const challenges: readonly string[] = CHALLENGES;
  return s.seen.filter((id) => { const k = ENCOUNTER_BY_ID.get(id)?.kind; return !!k && k !== 'routine' && !challenges.includes(id); }).length;
}

/** Checks a run can have run and still be dealt a follow-up that starts one. */
export const MAX_CHECKS_BEFORE_FOLLOW_UP = 2;

const followUpRoom = (s: RunState, checkFound = false): boolean => followUpsDealt(s) < MAX_FOLLOW_UPS + (checkFound && !s.inspections ? 1 : 0);

/** A queued card that a check's result asked for, not a challenge a spot-check put. */
const fromCheck = (id: string): boolean => !(CHALLENGES as readonly string[]).includes(id);

/** A card's role in the run's shape (Role). A follow-up a check or spot-check queued is a consequence. */
export const roleOf = (e: Pick<Encounter, 'kind'>): Role | undefined =>
  e.kind === 'followup' ? 'consequence' : (ROLE_ORDER as readonly string[]).includes(e.kind) ? e.kind : undefined;

/**
 * The follow-up slot's order of roles (bzo.1): a consequence of what you said before
 * a question about your background, before a routine one. Causal relevance beats
 * novelty, so an eligible consequence card beats an unseen routine card.
 */
export const ROLE_ORDER: readonly Role[] = ['consequence', 'background', 'routine'];

/** The shape a run aims at: two cards of each role among the cards it deals (docs/content/matrix.md). */
export const ROLE_TARGET: Readonly<Record<Role, number>> = { routine: 2, background: 2, consequence: 2 };

/** How many cards of each role this run has dealt (inspections have none). */
export function rolesDealt(seen: readonly string[]): Record<Role, number> {
  const out: Record<Role, number> = { routine: 0, background: 0, consequence: 0 };
  for (const id of seen) {
    const e = ENCOUNTER_BY_ID.get(id);
    const role = e && roleOf(e);
    if (role) out[role]++;
  }
  return out;
}

/**
 * The card the follow-up slot deals from `candidates`, given the roles dealt so far:
 * the first role in ROLE_ORDER the run has fewer than ROLE_TARGET of and that has a
 * card, else (every such role full or empty) the first role in ROLE_ORDER with a card.
 * Within a role the highest priority wins, then content order. Undefined only when
 * there is no candidate at all, so the slot never runs dry while a card is left.
 */
export function pickForSlot(candidates: readonly Encounter[], dealt: Readonly<Record<Role, number>>): Encounter | undefined {
  const best = (role: Role) => [...candidates].filter((e) => roleOf(e) === role).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
  for (const role of ROLE_ORDER) {
    const card = dealt[role] < ROLE_TARGET[role] ? best(role) : undefined;
    if (card) return card;
  }
  for (const role of ROLE_ORDER) {
    const card = best(role);
    if (card) return card;
  }
  return undefined;
}

/**
 * The cards the follow-up slot can deal at this desk: background and consequence cards
 * whose open issue is on the file, and routine cards that are neither this desk's core
 * cards nor calm (only the breather deals those).
 */
export function slotCandidates(s: RunState): Encounter[] {
  if (!followUpRoom(s)) return [];
  // After two checks (wait screens) a follow-up that could start a third is not
  // dealt, because three waits in one run push it past the play-time ceiling.
  const checked = (s.checkedAt ?? []).length >= MAX_CHECKS_BEFORE_FOLLOW_UP;
  const cp = CHECKPOINTS[s.checkpoint];
  const core = coreCards(s);
  return ENCOUNTERS.filter((e) => e.checkpoint === cp && e.kind !== 'followup' && !e.calm && !core.includes(e.id) && eligible(s, e)
    && !(checked && e.approaches.some((a) => a.check)));
}

/** The desk's follow-up: the card pickForSlot() takes from slotCandidates(). */
export const slotCard = (s: RunState): Encounter | undefined => pickForSlot(slotCandidates(s), rolesDealt(s.seen));

/** Whether advance() would deal an escalating card next: an inspection, a follow-up, a challenge or the slot's card. */
function escalatesNext(s: RunState): boolean {
  if (inspectionDue(s) || s.pending.some((id) => !s.seen.includes(id) && followUpRoom(s, fromCheck(id)))) return true;
  if (coreLeft(s)) return false;
  if (s.slot <= FOLLOW_UP_SLOT && slotCard(s)) return true;
  return !!pendingChallenge(s);
}

/**
 * The pacing rule: after 2 escalating cards in a row, a routine card still left
 * at this desk comes first, a calm one if there is one. It is one more card, and
 * whatever was next still comes after it. Calm cards are only dealt here.
 */
function breather(s: RunState): Encounter | undefined {
  if ((s.streak ?? 0) < 2 || !escalatesNext(s)) return undefined;
  return restCard(s);
}

/**
 * The card a breather deals: a calm one if any is left at this desk, else a
 * routine card left that is not a core card, else the next core card, so the
 * core cards keep their order. After an inspection the calm cards come in
 * reverse order, so the interruption differs between runs (the officer's
 * phone, not the water).
 */
function restCard(s: RunState): Encounter | undefined {
  const left = routinesLeft(s);
  const calm = left.filter((e) => e.calm);
  const core = coreCards(s);
  return (s.inspections ? calm[calm.length - 1] : calm[0]) ?? left.find((e) => !core.includes(e.id)) ?? coreLeft(s);
}

/** Hours a desk takes, at least, for the queue after it to read as a delay (QueueMood). */
export const DELAY_HOURS = 2;

/**
 * How the desk just finished went, for your mother's next message: an officer
 * phoned her (you named her to vouch for you, or the host call reached her; a
 * lift you arranged with her is not a call; callRelative when you named your
 * relative at that desk too), it took
 * DELAY_HOURS or more, or neither. Only the message changes: nothing here
 * costs time or adds a choice.
 */
export function queueMood(s: RunState): QueueMood {
  const start = s.deskStart;
  if (!start) return 'smooth';
  const answered = s.log.slice(start.log).some((l) => l.key === 'check.hostCall.clear');
  if (start.phoned || answered) return relativeNamedHere(s) ? 'callRelative' : 'call';
  return start.time - s.time >= DELAY_HOURS ? 'delay' : 'smooth';
}

/**
 * Whether you named your relative (Ilya or Tom) at this desk. Only then can your mother
 * say the officer asked about him: when she names the family on the host call, he did
 * not ask. A save from before deskStart.exposed existed reads as not named.
 */
function relativeNamedHere(s: RunState): boolean {
  const start = s.deskStart;
  if (start?.exposed === undefined) return false;
  return s.exposed.slice(start.exposed).some((c) => c !== 'mother');
}

/** Marks that an officer phoned your mother at this desk (queueMood). */
const phoned = (s: RunState): RunState => (s.deskStart ? { ...s, deskStart: { ...s.deskStart, phoned: true } } : s);

/**
 * Scrutiny 3/3 sends you to an inspection, once per desk: one bounded resolution
 * slot per desk (Branching Rules, page 3). At a desk that already ran one, scrutiny
 * stays where it is and the next desk inspects instead (the walk's state rules).
 */
const inspectionDue = (s: RunState): boolean => s.scrutiny >= MAX_SCRUTINY && !(s.inspectedAt ?? []).includes(deskOf(s));

/** Deal the next card: a pending follow-up, an inspection, the next slot, or the end. */
function advance(s: RunState, dealer: Dealer, touched: ClaimId[] = []): RunState {
  if (s.withdrew) return finish(s);
  const rest = breather(s);
  if (rest) return show(s, rest.id);
  if (inspectionDue(s)) return inspect(s, dealer);
  while (s.pending.length) {
    const [id, ...rest] = s.pending;
    s = { ...s, pending: rest };
    // A follow-up whose issue has closed since it was queued is dropped.
    if (!s.seen.includes(id) && issueOpen(s, id) && followUpRoom(s, fromCheck(id))) return show(s, id);
  }
  if (!coreLeft(s) && (s.slot > FOLLOW_UP_SLOT || !slotCard(s))) {
    if (!(s.spotChecked ?? []).includes(deskOf(s))) return advance(spotCheck(s, dealer, touched), dealer);
    const challenge = pendingChallenge(s);
    if (challenge) return show(s, challenge);
    const next = s.checkpoint + 1;
    if (next >= CHECKPOINTS.length) return admission(s, dealer);
    const moved: RunState = { ...s, checkpoint: next, slot: 0, screen: { kind: 'between', next }, after: { ...s.after, [next]: queueMood(s) } };
    // On the way to the last desk the supervisor says what she will check before admission.
    return next === CHECKPOINTS.length - 1 ? announce(moved) : moved;
  }
  return deal(s);
}

/**
 * On the way to the last desk the supervisor names the one open point she will
 * check before admission, with what happens if it is still open then (dap.13).
 * Only a run with no inspection yet gets one, and only while an issue an
 * inspection could take up is still open (inspectionsFitting()): the one the
 * bulletin warned about first, else the first in INSPECTIONS order. A paper on
 * the warned-about topic, shown and verified on the way, settles her (4qd.11).
 * Nothing here is drawn, so the same file always gets the same point.
 */
function announce(s: RunState): RunState {
  if (s.inspections) return s;
  // A paper on the topic the bulletin warned about, shown and verified on the way, settles her (4qd.11).
  if (coversWarning(s.used, s.bulletin) && pointVerified(s, BULLETIN_TOPICS[s.bulletin])) return s;
  const fits = inspectionsFitting(s);
  const warned = BULLETIN_TOPICS[s.bulletin];
  const chosen = fits.find((i) => i.issue === warned) ?? fits[0];
  if (!chosen) return s;
  const issue = chosen.issue;
  // A point a desk settled and a later flag reopened says which flag (dap.49).
  const by = reopenedBy(s, issue);
  return say({ ...s, supervisor: issue }, [by ? { key: `supervisor.announce.${issue}.reopened`, vars: { fact: by } } : { key: `supervisor.announce.${issue}` }]);
}

/**
 * Before admission there is no hidden re-read: below Scrutiny 3/3 the
 * supervisor inspects only for the point she announced before the last desk
 * (announce()), only while it is still open, and only with scrutiny above 0,
 * the scrutiny a character starts with included (Mark's second passport is on
 * file before he says a word, 2op.9). The announcement says both conditions. A
 * point settled on the way stays settled unless a new flag reopens it
 * (pointVerified()). A run already
 * inspected, or one that can no longer make the bus, is waved through, because
 * one more card changes nothing. Nothing here is drawn: the same file always
 * gets the same decision, and inspect() picks the inspection the same way.
 *
 * Eval rule 9 wants an inspection in a quarter to a third of runs (`npm run
 * autoplay`). The pacing rule still holds: after 2 escalating cards a routine
 * card left comes first, and the supervisor looks again after it.
 */
function admission(s: RunState, dealer: Dealer): RunState {
  const issue = s.supervisor;
  if (s.inspections || !issue || s.scrutiny <= 0 || pointVerified(s, issue) || doomed(s) || !inspectionsFitting(s).some((i) => i.issue === issue)) return finish(s);
  const rest = (s.streak ?? 0) >= 2 ? restCard(s) : undefined;
  if (rest) return show(s, rest.id);
  return inspect(s, dealer, issue);
}

/**
 * A challenge card for this checkpoint that applies and has not been dealt yet.
 * Once a run has been inspected, one per desk: an inspection answer (a phone
 * search, say) can put a new fact on file, and a second challenge on top would
 * push the run past the decision budget.
 */
function pendingChallenge(s: RunState): string | undefined {
  const cp = CHECKPOINTS[s.checkpoint];
  if (s.inspections && CHALLENGES.some((id) => s.seen.includes(id) && ENCOUNTER_BY_ID.get(id)?.checkpoint === cp)) return undefined;
  return CHALLENGES.find((id) => {
    const e = ENCOUNTER_BY_ID.get(id);
    return !!e && e.checkpoint === cp && eligible(s, e);
  });
}

/**
 * What a spot-check of claim `c` finds at this desk. clear: no fact this desk
 * knows speaks against it. Otherwise there is a flaw, a disproof before an
 * inconsistency, and the check decides: answered when its challenge card was
 * already put to you; explained when it is an inconsistency and you have since
 * said what the clarify answer says (CLARIFIED_BY), so checking that takes
 * SPOT_CHECK_HOURS; else flaw, and `card` is the challenge to answer.
 */
/**
 * The claims `effects` touch: the ones they make, and the ones a fact they put on
 * file is paired against (CHALLENGE_PAIRS). A spot-check's clean pass names only these.
 */
export function claimsTouched(effects: Effect[]): ClaimId[] {
  const facts = effects.flatMap((e) => ('fact' in e ? [e.fact] : []));
  const made = effects.flatMap((e) => ('claim' in e ? [e.claim] : []));
  const paired = Object.values(CHALLENGE_PAIRS).flatMap((pairs) => pairs.flatMap(([c, f]) => (facts.includes(f) ? [c] : [])));
  return [...new Set([...made, ...paired])];
}

export type SpotResult = { result: 'clear' | 'answered' | 'explained' } | { result: 'flaw'; card: (typeof CHALLENGES)[number] };

export function spotCheckOf(s: RunState, c: ClaimId): SpotResult {
  const card = CHALLENGES.find((id) => CHALLENGE_PAIRS[id].some(([claim, f]) => claim === c && knows(s, f)));
  if (!card) return { result: 'clear' };
  if (s.seen.includes(card)) return { result: 'answered' };
  if (card === 'i_clarify' && s.claims.includes(CLARIFIED_BY)) return { result: 'explained' };
  return { result: 'flaw', card };
}

/**
 * What a challenge card puts to you: the claim, the desk where you first said
 * it, and the fact on file that catches it. The pair is the first that holds
 * here, the one an answer is charged for (firstCaught). Undefined on any other
 * card. A save from before saidAt existed names the first desk that wrote the
 * claim down, else this one.
 */
export function caught(s: RunState, card: string): { claim: ClaimId; desk: Checkpoint; fact: FactId } | undefined {
  const pairs = (CHALLENGE_PAIRS as Record<string, readonly (readonly [ClaimId, FactId])[]>)[card];
  const pair = pairs?.find(([c, f]) => s.claims.includes(c) && knows(s, f));
  if (!pair) return undefined;
  const [claim, fact] = pair;
  return { claim, desk: saidDesk(s, claim), fact };
}

/**
 * The text key for an answer on the card showing, `part` being its label or its
 * reaction. A challenge card can word an answer for the pair that dealt it
 * (caught()): `enc.i_clarify.hotelStay.familyAddress.accept.label`, because
 * "It's just a short trip" is the wrong answer to a hotel booking. Else the
 * day's wording, when the bulletin changes what the answer does
 * (`enc.c_cash.under.bulletin.customs.reaction`: on a customs day the cash is
 * counted anyway). Else the destination's wording, for the document `card` shown when one
 * has it (`enc.p_host.evidence.destination.north.motherLetter.reaction`: Orvek reads your
 * mother's letter as a sponsor), else for the answer. Else the traveler's own wording (own()),
 * else the key itself.
 */
export function answerKey(s: RunState, approach: string, part: 'label' | 'reaction', card?: EvidenceId): string {
  const sc = s.screen;
  const id = sc.kind === 'encounter' || sc.kind === 'inspection' ? sc.id : '';
  const prefix = sc.kind === 'inspection' ? 'insp' : 'enc';
  const pair = sc.kind === 'encounter' ? caught(s, id) : undefined;
  const paired = pair && `${prefix}.${id}.${pair.claim}.${pair.fact}.${approach}.${part}`;
  if (paired && has(paired)) return paired;
  // A challenge about words said at this desk checks them here, with no call to it; said at
  // another desk, the call names that desk (`enc.i_clarify.clarify.at.customs`, dap.46).
  const said = pair && (pair.desk === deskOf(s) ? `${prefix}.${id}.${approach}.here.${part}` : `${prefix}.${id}.${approach}.at.${pair.desk}.${part}`);
  if (said && has(said)) return said;
  // An answer that uses a point verified earlier says so (Approach.ifVerified), naming the
  // document that verified it when there is wording for it (the hotel booking, not "the address").
  const a = currentCard(s)?.approaches.find((x) => x.id === approach);
  const topic = topicOf(currentCard(s));
  const verified = `${prefix}.${id}.${approach}.verified.${part}`;
  if (a && topic && usesVerified(s, a, topic)) {
    const by = s.verified?.[topic]?.by;
    const named = by && `${prefix}.${id}.${approach}.verified.${by}.${part}`;
    if (named && has(named)) return named;
    if (has(verified)) return verified;
  }
  // An answer whose point is already on file here reads it off the file (Approach.onFile).
  const onFile = `${prefix}.${id}.${approach}.onFile.${part}`;
  if (a?.onFile && a.onFile.every((f) => knows(s, f)) && has(onFile)) return onFile;
  // An answer worded for what the desk already has (Approach.worded). The document shown counts
  // as shown, as it does for the answer's effects (resolvedEffects()).
  const wordedFor = card ? { ...s, used: [...s.used, card] } : s;
  const worded = [a?.worded ?? []].flat()
    .map((w) => (check(w.when, wordedFor) ? `${prefix}.${id}.${approach}.${w.key}.${part}` : ''))
    .find((k) => k && has(k));
  if (worded) return worded;
  // The carried file's cash declaration (`enc.d_declared.count.file.under.reaction`): the count
  // compared with it. Before the day's wording, because the entry record is why it is asked again.
  const filed = s.file?.declared && `${prefix}.${id}.${approach}.file.${s.file.declared}.${part}`;
  if (filed && has(filed)) return filed;
  const daily = own(`${prefix}.${id}.${approach}.bulletin.${s.bulletin}.${part}`, s.character);
  if (has(daily)) return daily;
  // The destination's wording, when its standing rule changes what the answer, or the document
  // shown with it, does (DESTINATIONS).
  const to = destinationOf(s);
  const shown = to && card && own(`${prefix}.${id}.${approach}.destination.${to}.${card}.${part}`, s.character);
  if (shown && has(shown)) return shown;
  const regional = to && own(`${prefix}.${id}.${approach}.destination.${to}.${part}`, s.character);
  if (regional && has(regional)) return regional;
  return own(`${prefix}.${id}.${approach}.${part}`, s.character);
}

/** Where you first said `c`; a save from before saidAt existed names the first desk that wrote it down, else this one. */
const saidDesk = (s: RunState, c: ClaimId): Checkpoint => s.saidAt?.[c] ?? loggedAt(s, c)[0] ?? deskOf(s);

/** The line a spot-check of `claimed` shows, with what `found` says. */
export function spotLine(s: RunState, claimed: ClaimId, found: SpotResult): LogEntry {
  // The claim in this traveler's own wording when there is one: Mark's denial is
  // claim.noOtherFamily.mark, about the border, not Lena's relatives here.
  const vars: Record<string, string | number> = { claim: own(`claim.${claimed}`, s.character).slice('claim.'.length), n: SPOT_CHECK_HOURS };
  if (found.result === 'explained') {
    // Like a challenge card (caught()): your words, where you said them, and the fact
    // that makes them look odd. No inconsistency claim has a traveler's own wording,
    // so `said` is the claim id (spotcheck.test.ts checks that).
    const [, fact] = CHALLENGE_PAIRS.i_clarify.find(([c, f]) => c === claimed && knows(s, f))!;
    Object.assign(vars, { said: claimed, desk: saidDesk(s, claimed), fact });
    // A claim only a document made (the hotel booking) is that document, not words you said.
    const doc = s.shownBy?.[claimed];
    if (doc) return { key: 'spot.explained.shown', vars: { ...vars, cardThe: doc } };
  }
  return { key: `spot.${found.result}`, vars };
}

/**
 * How a spot-check that finds `found` ranks, lowest first: a flaw (the open issue
 * the Branching Rules put first), then a claim explained, then one answered, then
 * a clean pass. Flaws rank by their card (CHALLENGES order), so claims tied on a
 * rank open the same check and differ only in the claim the line names.
 */
export function spotRank(found: SpotResult): number {
  if (found.result === 'flaw') return CHALLENGES.indexOf(found.card);
  return CHALLENGES.length + PASSES.indexOf(found.result);
}

const PASSES = ['explained', 'answered', 'clear'] as const;

/** Added to the rank of a claim an earlier desk already found the same thing on, so it ranks after every rank spotRank() gives. */
const CHECKED_BEFORE = CHALLENGES.length + PASSES.length;

/** What a check found on a claim, as RunState.spotClaims keeps it: the challenge card of a flaw, or 'explained'. Undefined for a pass that costs nothing. */
function spotFound(c: ClaimId, found: SpotResult): SpotFound | undefined {
  if (found.result === 'flaw') return { claim: c, found: found.card };
  if (found.result === 'explained') return { claim: c, found: 'explained' };
  return undefined;
}

/** Whether an earlier desk already found `found` on claim `c` (RunState.spotClaims). */
function foundBefore(s: RunState, c: ClaimId, found: SpotResult): boolean {
  const f = spotFound(c, found);
  return !!f && (s.spotClaims ?? []).some((d) => d.claim === f.claim && d.found === f.found);
}

/**
 * The claims a level that checks by rule draws its spot-check from: the best ranked
 * (spotRank()), with a claim an earlier desk found the same thing on (RunState.spotClaims)
 * after every other claim, because an explained claim would otherwise be billed again at
 * every desk, and a flaw whose card was dropped (followUpRoom()) would repeat its line at
 * every desk with no card after it. A claim explained before that a record now
 * contradicts is a new finding, so it ranks as the flaw it is. Tied flaws open the same
 * card, so when the claim caught() names is among them that claim alone is drawn and the
 * line names what the card asks right now (a card dealt later can ask about another).
 * Tied explained claims are taken in file order, because the one billed is kept in
 * spotClaims and the seed may only pick where nothing but the line differs.
 */
function byRule(s: RunState, onFile: ClaimId[]): ClaimId[] {
  const ranked = onFile.map((c) => {
    const found = spotCheckOf(s, c);
    return { c, found, rank: spotRank(found) + (foundBefore(s, c, found) ? CHECKED_BEFORE : 0) };
  });
  const best = Math.min(...ranked.map((x) => x.rank));
  const tied = ranked.filter((x) => x.rank === best);
  const first = tied[0].found;
  const named = first.result === 'flaw' ? caught(s, first.card)?.claim : undefined;
  if (named && tied.some((x) => x.c === named)) return [named];
  if (first.result === 'flaw' || first.result === 'explained') return [tied[0].c];
  return tied.map((x) => x.c);
}

/**
 * Each desk spot-checks one claim you made before you leave it, once: the
 * dealer picks which, among the claims on file (written down at some desk, so
 * one only said aloud to an officer who does not write it down is never
 * checked). In a level that checks by rule (Level.spotByRule: Arrival) the best
 * ranked claim is checked (spotRank()), and the dealer picks only among claims
 * tied on that rank. A claim that fits what this desk has on file passes
 * cleanly, at no cost. A flaw opens a check and the check decides
 * (spotCheckOf()): the challenge card is queued like a follow-up, so the pacing
 * rule still puts a routine card first, and its answers keep the price they
 * show. The check shows under the last answer, so a clean pass says "Checks
 * out" only when that answer touched the claim (`touched`, claimsTouched()).
 * Randomness picks the problem (in Arrival only among ties); the answer is a known cost. A challenge
 * that applies at the interview is still always dealt there (pendingChallenge()).
 */
function spotCheck(s: RunState, dealer: Dealer, touched: ClaimId[]): RunState {
  const n: RunState = { ...s, spotChecked: [...(s.spotChecked ?? []), deskOf(s)] };
  // After a secondary inspection the whole file has been read, so the desks stop
  // spot-checking. It also keeps a long run inside the decision budget.
  const onFile = s.claims.filter((c) => loggedAt(s, c).length);
  if (!onFile.length || s.inspections) return n;
  // In a level that checks by rule (Level.spotByRule) only the best ranked claims are drawn from.
  const ruled = levelOf(s).spotByRule;
  const drawn = ruled ? byRule(s, onFile) : onFile;
  const r = dealer(s.rng, drawn.length);
  const claimed = drawn[r.index];
  const found = spotCheckOf(s, claimed);
  // Only a level that checks by rule keeps which claims a check found something on, because only
  // byRule() reads it. A clean or answered pass costs nothing, so checking it again does no harm.
  const kept = ruled && !foundBefore(s, claimed, found) ? spotFound(claimed, found) : undefined;
  const m: RunState = kept ? { ...n, rng: r.rng, spotClaims: [...(s.spotClaims ?? []), kept] } : { ...n, rng: r.rng };
  // A clean pass costs nothing, so its line shows only after an answer that touched the
  // claim (claimsTouched()): under any other answer it would read as that answer's result.
  if (found.result === 'clear' && !touched.includes(claimed)) return m;
  const checked = say(m, [spotLine(s, claimed, found)]);
  if (found.result === 'explained') return { ...checked, time: Math.max(0, checked.time - SPOT_CHECK_HOURS) };
  if (found.result === 'flaw') return { ...checked, pending: [...checked.pending, found.card] };
  return checked;
}

/**
 * Deal this desk's next card: its core cards in order, then the follow-up on
 * an open issue (slotCard(), ranked by role), if there is one. Queued follow-ups
 * never reach here: advance() deals them first. Nothing here is random, so
 * every run asks each desk's core questions in the same order.
 */
function deal(s: RunState): RunState {
  const core = coreLeft(s);
  if (core) return show({ ...s, slot: s.slot + 1 }, core.id);
  const follow = slotCard(s);
  if (!follow) throw new Error(`no card left for ${deskOf(s)} slot ${s.slot}`);
  return show({ ...s, slot: FOLLOW_UP_SLOT + 1 }, follow.id);
}

/**
 * The inspections that can be dealt now: the open issue each is about is still
 * open (no desk verified that point), their condition holds, and a confiscation
 * needs the medicine.
 */
const inspectionsFitting = (s: RunState): Inspection[] =>
  INSPECTIONS.filter((i) => !pointVerified(s, i.issue) && dealsCard(s, i.id) && check(i.when, s) && (i.kind !== 'confiscation' || s.medicine) && offersTwo(s, i.id));

/**
 * Whether inspection `id`, dealt now, would show at least two answers you can
 * pick (dap.49): one answer is no choice, so a card that would show only one is
 * not dealt. Its `when` keeps that rare; this is the rule that holds whatever the file.
 */
function offersTwo(s: RunState, id: string): boolean {
  const at: RunState = { ...s, screen: { kind: 'inspection', id }, reaction: null, documentList: undefined };
  return options(at).filter((o) => !o.blocked).length >= 2;
}

/**
 * Deal an inspection, decided by the file alone: one not asked yet before one
 * asked again, then the one on the point the bulletin warned about, then the
 * first in INSPECTIONS order. Nothing here is random, so the same file always
 * gets the same inspection.
 */
function inspect(s: RunState, dealer: Dealer, issue?: Topic): RunState {
  const fits = inspectionsFitting(s).filter((i) => !issue || i.issue === issue);
  const fresh = fits.filter((i) => !s.seen.includes(i.id));
  const pool = fresh.length ? fresh : fits;
  // Nothing left to ask for: no open issue an inspection could take up. The
  // supervisor reads the file and sends you back, and scrutiny drops as after an inspection.
  if (!pool.length) return advance(say({ ...s, scrutiny: SCRUTINY_AFTER_INSPECTION }, [{ key: 'insp.none' }]), dealer);
  const warned = BULLETIN_TOPICS[s.bulletin];
  const chosen = pool.find((i) => i.issue === warned) ?? pool[0];
  const id = chosen.id;
  // At Scrutiny 3/3 she may take up another point than the one she named before the last
  // desk (announce()): she says which before she asks, so the card never asks about a
  // point she did not name (dap.49).
  if (s.supervisor && chosen.issue !== s.supervisor) s = say({ ...s, supervisor: chosen.issue }, [{ key: `supervisor.instead.${chosen.issue}` }]);
  return {
    ...s,
    seen: s.seen.includes(id) ? s.seen : [...s.seen, id],
    streak: (s.streak ?? 0) + 1,
    inspections: s.inspections + 1,
    inspectedAt: [...(s.inspectedAt ?? []), deskOf(s)],
    // The announced point is the only reason inspect() gets an issue (admission()).
    screen: { kind: 'inspection', id, reason: issue ? 'announced' : 'scrutiny' },
  };
}

// ── Waiting room

/** The case a check meets on this run: the first whose condition holds, else a clear. */
export const checkCase = (s: RunState, checkId: CheckId): CheckCase =>
  CHECKS[checkId].cases.find((k) => check(k.when, s)) ?? { result: 'clear' };

function startWait(s: RunState, checkId: NonNullable<Approach['check']>): RunState {
  const c = CHECKS[checkId];
  const resolved = checkCase(s, checkId);
  let rng = s.rng;
  const beats: number[] = [];
  while (beats.length < c.beats) {
    const r = nextRandom(rng);
    rng = r.rng;
    const b = Math.floor(r.value * BEAT_COUNT);
    if (!beats.includes(b)) beats.push(b);
  }
  return {
    ...s, rng, checkedAt: [...(s.checkedAt ?? []), deskOf(s)],
    screen: { kind: 'wait', check: checkId, beats, shown: 0, resolved, asked: false },
  };
}

export function waitActions(s: RunState): { action: WaitAction; blocked: Unavailable; contact?: ContactId; vouches?: Topic }[] {
  if (s.screen.kind !== 'wait') return [];
  const done = s.screen.shown >= s.screen.beats.length;
  if (!done) return [];
  // Every check can be waited out, and asked about once: the hint comes before
  // you decide whether to wait or call someone. Someone can vouch only when a
  // free contact can confirm what the check is about; nobody vouches away data.
  const out: { action: WaitAction; blocked: Unavailable; contact?: ContactId; vouches?: Topic }[] = [
    { action: 'wait', blocked: null },
    ...(CHECKS[s.screen.check].explain ? [{ action: 'explain' as const, blocked: null }] : []),
    ...(s.screen.asked ? [] : [{ action: 'ask' as const, blocked: null }]),
  ];
  const contact = assistContact(s);
  // vouches: the check's topic, so the option can say what the contact may confirm.
  const vouches = CHECKS[s.screen.check].topic;
  return contact && vouches ? [...out, { action: 'assist', blocked: null, contact, vouches }] : out;
}

/** The text key of a waiting-room answer: a check in stages words its own (Check.explain). */
export const waitKey = (check: CheckId, action: WaitAction, part: 'label' | 'detail' | 'reaction'): string =>
  CHECKS[check].explain ? `check.${check}.${action}.${part}` : `wait.${action}.${part}`;

/** What you notice once the beats are done in a check in stages, before its result. */
export function observation(s: RunState): string | undefined {
  if (s.screen.kind !== 'wait' || !CHECKS[s.screen.check].explain || s.screen.shown < s.screen.beats.length) return undefined;
  return `check.${s.screen.check}.observe.${s.screen.resolved.result}`;
}

/** Who could vouch on the check in the waiting room, if anyone. */
function assistContact(s: RunState): ContactId | undefined {
  if (s.screen.kind !== 'wait') return undefined;
  const topic = CHECKS[s.screen.check].topic;
  return topic ? freeContact(s, undefined, topic) : undefined;
}

function resolveWait(s: RunState, how: WaitAction, dealer: Dealer): RunState {
  if (s.screen.kind !== 'wait') return s;
  const w = s.screen;
  let result = w.resolved;
  let n = s;
  // What this move put on file, so a clean spot-check after it names only a claim it touched.
  const touched: Effect[] = [];
  // Asking puts your urgency on file and tells you how it is going. You stay in
  // the waiting room, so the hint can decide whether to wait or call someone.
  if (how === 'ask') {
    n = say(apply(n, [{ fact: 'urgency' }]), [{ key: `check.${w.check}.hint.${result.result}` }]);
    return { ...n, decisions: n.decisions + 1, screen: { ...w, asked: true } };
  }
  if (how === 'assist') {
    const c = assistContact(n);
    if (!c) return s;
    n = { ...n, exposed: [...n.exposed, c], calledIn: callIn(n, c) };
    if (c === 'mother') n = phoned(n);
    n = say(n, [{ key: 'wait.assist.reaction', vars: { contact: c } }]);
    // The finding stays on file; the contact only settles what it means, so
    // the check clears with no follow-up and no scrutiny from it.
    const found = checkFindings(n, w.check, result);
    touched.push(...found);
    n = apply(n, found);
    // What the contact confirmed stays verified for the desks after this one.
    const vouched = CHECKS[w.check].topic;
    if (vouched) n = verifyPoints(n, [vouched]);
    result = { result: 'clear' };
  }
  // Explaining first: you say it before he asks, so the follow-up is already answered.
  if (how === 'explain' && CHECKS[w.check].explain) {
    const explained = explainEffects(n, w.check);
    touched.push(...explained);
    n = say(apply(n, explained), [{ key: waitKey(w.check, how, 'reaction') }]);
    result = { ...result, followUp: undefined };
  }
  const effects = checkEffects(n, w.check, result);
  touched.push(...effects);
  n = apply(n, effects);
  const line = `check.${w.check}.${result.result}`;
  n = say(n, [{ key: how === 'explain' && has(`${line}.explained`) ? `${line}.explained` : line }]);
  if (result.followUp && !n.seen.includes(result.followUp)) n = { ...n, pending: [result.followUp, ...n.pending] };
  return advance({ ...n, decisions: n.decisions + (how === 'wait' ? 0 : 1) }, dealer, claimsTouched(touched));
}

// ── Choosing

/**
 * `n` after answer `opt`, with each claim it made marked by where it came from: a claim
 * a shown document made for the first time is on file as that document (RunState.shownBy),
 * and one you then say aloud on the same card is yours, with the answer you said it with
 * (RunState.saidAs). A later answer on another card that makes the same claim leaves the
 * document as its record: the hospital note answered why you came, and giving your mother's
 * address for where you stay does not turn that into the address. So the carried file never
 * quotes a document's claim as your words, and quotes your words as the answer you chose.
 */
function shownOrSpoken(s: RunState, n: RunState, opt: Option, topic: Topic | undefined): RunState {
  const claimsIn = (effects: Effect[]) => effects.flatMap((e) => ('claim' in e ? [e.claim] : []));
  const fromDoc = opt.card ? claimsIn(documentEffects(opt.card, topic)) : [];
  const card = s.screen.kind === 'encounter' || s.screen.kind === 'inspection' ? s.screen.id : undefined;
  let out = n;
  const vars: Record<string, string> = {};
  if (opt.card) vars.card = vars.cardThe = opt.card;
  if (opt.contact) vars.contact = vars.contactMine = opt.contact;
  // Worked out only for an answer that makes a claim, because most answers make none.
  let answer: AnswerLabel | undefined;
  const label = (): AnswerLabel =>
    (answer ??= { id: opt.approach.id, key: answerKey(s, opt.approach.id, 'label'), ...(opt.card || opt.contact ? { vars } : {}) });
  for (const c of claimsIn(opt.effects)) {
    // Only a document made it so far, on this same card: said aloud here, it becomes yours.
    const sayOver = !!s.shownBy?.[c] && card !== undefined && s.saidOn?.[c] === card;
    // Said here for the first time, or said aloud over a document on the card it answered.
    if (!fromDoc.includes(c) && out.claims.includes(c) && (!s.claims.includes(c) || sayOver))
      out = { ...out, saidAs: { ...out.saidAs, [c]: label() } };
    if (fromDoc.includes(c)) {
      if (!s.claims.includes(c) && opt.card) out = { ...out, shownBy: { ...out.shownBy, [c]: opt.card } };
    } else if (sayOver) {
      const rest = { ...out.shownBy };
      delete rest[c];
      out = { ...out, shownBy: rest, saidAt: { ...out.saidAt, [c]: deskOf(s) }, ...(card ? { saidOn: { ...out.saidOn, [c]: card } } : {}) };
    }
  }
  return out;
}

function choose(s: RunState, approachId: string, dealer: Dealer, cardId?: EvidenceId): RunState {
  const card = currentCard(s);
  const opt = optionFor(s, { approach: approachId, card: cardId });
  if (!card || !opt || opt.blocked) return s;
  // "Show a document" only opens the list: nothing is said, spent or decided yet.
  if (opt.documents) return { ...s, documentList: opt.approach.id };
  const topic = topicOf(card);
  // The statements this card checks are settled now, whatever the answer.
  const due = callInsDue(s, opt.approach, topic);
  const reacted = reactionOf(s, opt);
  const readings = officerReadings(s, opt.effects);
  const decided = s.screen.kind === 'encounter' && isCalm(s.screen.id) ? 0 : 1;
  let n: RunState = { ...s, documentList: undefined, reaction: null, decisions: s.decisions + decided, calledIn: (s.calledIn ?? []).filter((c) => !due.includes(c)) };
  if (opt.card) n = { ...n, used: [...n.used, opt.card], ...(card ? { shownOn: { ...n.shownOn, [card.id]: opt.card } } : {}) };
  if (opt.contact) n = { ...n, exposed: [...n.exposed, opt.contact], calledIn: callIn(n, opt.contact) };
  // Named to vouch for you, your mother gets the officer's call; named only for a lift, she doesn't.
  if ((opt.contact === 'mother' && !opt.approach.namesOnly) || opt.approach.phonesMother) n = phoned(n);
  if (opt.approach.kind === 'perk') n = { ...n, perkUsed: true };
  n = shownOrSpoken(s, apply(n, opt.effects), opt, topic);
  // A document shown or a contact who confirmed the point at a desk settles it for the later
  // desks. At an inspection the point settled is the open issue it is about (Inspection.issue),
  // and a check there that confirms it (the lab handing the medicine back) settles it too.
  // On the day the bulletin orders that point checked (every host phoned), a name given at a
  // desk is not yet a confirmation: the check is what confirms it, so it settles nothing here.
  const vouched = opt.contact && opt.vouches !== BULLETIN_TOPICS[s.bulletin] ? opt.vouches : undefined;
  let settles = false;
  if (s.screen.kind === 'encounter') {
    const points = pointsResolved(opt.card, vouched, topic);
    // A record check that confirmed the point (Approach.confirms) settles it like a document.
    if (opt.approach.confirms && topic && !points.includes(topic)) points.push(topic);
    n = verifyPoints(n, points, opt.card);
    settles = points.length > 0;
  } else if (opt.card || vouched || opt.approach.confirms) {
    const issue = inspectionIssue(s);
    if (issue) n = verifyPoints(n, [issue], opt.card);
  }
  const vars: Record<string, string> = {};
  if (opt.card) vars.card = opt.card;
  if (opt.contact) vars.contact = opt.contact;
  // An answer that uses a point verified earlier names the desk that verified it (dap.46).
  const earlier = topic && usesVerified(s, opt.approach, topic) ? s.verified?.[topic] : undefined;
  if (earlier) vars.deskAt = earlier.desk;
  // Let run, an inspection goes on line by line (its progression, then the answer's own
  // reaction) and ends in one of its three results, decided by the file (dap.17).
  const insp = opt.approach.runs && s.screen.kind === 'inspection' ? INSPECTION_BY_ID.get(s.screen.id) : undefined;
  if (insp) n = say(n, Array.from({ length: insp.steps }, (_, i) => ({ key: `insp.${insp.id}.step.${i + 1}` })));
  // A reaction against you says which of three it is, and only a disproof records the claim as disproved.
  n = say(n, [{ key: answerKey(s, approachId, 'reaction', opt.card), vars, ...(reacted ? { kind: reacted.kind } : {}) }]);
  if (insp) n = say(n, [{ key: `insp.${insp.id}.result.${inspectionResult(s)}` }]);
  // A place that differs from the entry form: the clerk says she checks it against the form.
  const differs = formDiffers(s, opt.approach, opt.card);
  if (differs) n = say(n, [formDiffersLine(s.file, differs)]);
  if (reacted?.kind === 'disproof' && reacted.claim && !(n.disproved ?? []).includes(reacted.claim))
    n = { ...n, disproved: [...(n.disproved ?? []), reacted.claim] };
  // The officer's priority is the reason for the scrutiny, so the reaction says it.
  for (const f of opt.flagged ?? []) n = say(n, [{ key: `officer.${deskOf(s)}.flags`, vars: { fact: f }, kind: 'suspicion' }]);
  // What the officer reads into a confirmed fact is their suspicion, a line of its own,
  // unless the same answer settled the question: a paper or record that settles the job
  // and a doubt about the same employer would say two opposite things at once.
  if (!settles) for (const f of readings) n = say(n, [{ key: `reading.${f}.${deskOf(s)}`, kind: 'suspicion' }]);
  // The call-in hour is a real cost too, so the reaction names whose statement it checks.
  for (const c of due) n = say(n, [{ key: 'calledIn.reaction', vars: { contact: c } }]);
  // The weakness hour is a real cost, so the reaction says what it is spent on.
  if (opt.approach.kind === 'verify' && topic && CHARACTERS[s.character].weakTopics.includes(topic) && !usesVerified(s, opt.approach, topic)) {
    n = say(n, [{ key: `weak.${topic}.reaction` }]);
  }
  if (opt.approach.kind === 'withdraw') return finish({ ...n, withdrew: true });
  if (s.screen.kind === 'inspection') n = { ...n, scrutiny: SCRUTINY_AFTER_INSPECTION };
  if (opt.approach.check && !usesVerified(s, opt.approach, topic)) return startWait(n, opt.approach.check);
  return advance(n, dealer, claimsTouched(opt.effects));
}

/**
 * The only way a run moves. `dealer` picks routine cards and inspections; the
 * game uses the seeded one, tests pass a scripted one to try every pick.
 */
export function step(s: RunState, action: Action, dealer: Dealer = randomDealer): RunState {
  switch (action.type) {
    case 'choose':
      return choose(s, action.approach, dealer, action.card);
    case 'back':
      // Back from the document list to the card's answers.
      return s.documentList ? { ...s, documentList: undefined } : s;
    case 'beat':
      if (s.screen.kind !== 'wait' || s.screen.shown >= s.screen.beats.length) return s;
      return { ...s, reaction: null, screen: { ...s.screen, shown: s.screen.shown + 1 } };
    case 'waitAction': {
      const a = waitActions(s).find((w) => w.action === action.action);
      // After an ask, its hint is read (ack) before anything else is chosen.
      if (!a || a.blocked || s.reaction) return s;
      return resolveWait({ ...s, reaction: null }, action.action, dealer);
    }
    case 'ack':
      if (s.reaction) return { ...s, reaction: null };
      if (s.screen.kind === 'between') return deal({ ...s, deskStart: { time: s.time, log: s.log.length, exposed: s.exposed.length } });
      return s;
    case 'turnBack':
      if (!canTurnBack(s)) return s;
      // You step out of the passport queue before any desk has asked you anything.
      return say(finish({ ...s, withdrew: true, decisions: s.decisions + 1 }), [{ key: 'turnBack.reaction' }]);
    case 'finish':
      if (!canFinish(s)) return s;
      // Nothing more is asked or spent: the remaining desks wave you through, too late for the bus.
      // Finished at an inspection, the line is the supervisor's, so it is an `insp.` line (speakerOf(), azv.17).
      return say(finish({ ...s, documentList: undefined, reaction: null, pending: [] }), [{ key: s.screen.kind === 'inspection' ? 'insp.finish.reaction' : 'finish.reaction' }]);
  }
}

/**
 * The one early point where you can still turn back: the queue before the
 * passport desk, before that desk has asked or decided anything. After it, no
 * desk card offers a way out, and an inspection offers "Ask to return" only
 * where its situation allows (the withdraw answers in INSPECTIONS).
 */
export const TURN_BACK_QUEUE = 0;

/** Whether turning back is open now: in the passport queue, with nothing else to read first. */
export const canTurnBack = (s: RunState): boolean =>
  !s.ending && !s.reaction && s.screen.kind === 'between' && s.screen.next === TURN_BACK_QUEUE;

/** The finish-quickly option shows on a card once the bus is out of reach. */
export const canFinish = (s: RunState): boolean =>
  doomed(s) && !s.reaction && (s.screen.kind === 'encounter' || s.screen.kind === 'inspection');

/** Everything the player can do right now, for tests and the autoplay bot. */
export function legalActions(s: RunState): Action[] {
  const known = LEGAL.get(s);
  if (known) return known;
  const out = actionsOf(s);
  LEGAL.set(s, out);
  return out;
}
/** legalActions() per state object, like CHOICES: shared between callers, never changed. */
const LEGAL = new WeakMap<RunState, Action[]>();

function actionsOf(s: RunState): Action[] {
  if (s.ending) return [];
  if (s.reaction) return [{ type: 'ack' }];
  const sc: Screen = s.screen;
  if (sc.kind === 'between') return canTurnBack(s) ? [{ type: 'ack' }, { type: 'turnBack' }] : [{ type: 'ack' }];
  if (sc.kind === 'wait') {
    if (sc.shown < sc.beats.length) return [{ type: 'beat' }];
    return waitActions(s).filter((w) => !w.blocked).map((w) => ({ type: 'waitAction', action: w.action }));
  }
  const answers: Action[] = options(s).filter((o) => !o.blocked).map(chooseAction);
  return canFinish(s) ? [...answers, { type: 'finish' }] : answers;
}
