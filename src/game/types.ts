// Game data types. Logic and ids only: every player-facing string lives in
// src/i18n, keyed by these ids (see docs/design.md "Languages").

import type { CHALLENGES } from './content/encounters';

export type Checkpoint = 'passport' | 'customs' | 'interview';
export const CHECKPOINTS: readonly Checkpoint[] = ['passport', 'customs', 'interview'];

export type CharacterId = 'lena' | 'mark';
export type BackgroundId = 'foreignEmployer' | 'donation' | 'apartment' | 'secondPassport' | 'brotherAtWar' | 'protestPhoto';
export type EvidenceId =
  | 'hotel' | 'motherLetter' | 'employerLetter' | 'hospitalNote' | 'returnTicket' | 'deed'
  /** Packed only on a run to the region whose standing rule asks for them (EvidenceCard.destination). */
  | 'deviceDeclaration' | 'relationshipDocs';
export type Topic = 'purpose' | 'accommodation' | 'stay' | 'work' | 'money' | 'medicine' | 'identity' | 'history';
export type ContactId = 'mother' | 'cousin' | 'brother';
export type BulletinId = 'customs' | 'accommodation' | 'records';
/** Where in Veyra your father's hospital is (DESTINATIONS in src/game/content/world.ts). */
export type DestinationId = 'capital' | 'north' | 'south';

/** What officials know. Shown to the player as On file cards. */
export type FactId =
  | 'familyAddress'
  | 'employer'
  | 'fatherCondition'
  | 'departureDate'
  | 'property'
  | 'urgency'
  | 'phoneSearched'
  | 'donationRecord'
  | 'brotherAbroad'
  | 'secondPassport'
  | 'phoneRefused'
  | 'cashCount'
  | 'noBooking'
  | 'hostStatement'
  | 'bankNotice'
  | 'relativeContact'
  /** Your mother named another relative on the phone: her account, not a record (TESTIMONY). */
  | 'relativeNamed'
  /** Departure: your entry record from the crossing in, open at every desk from the start (RunState.file). */
  | 'entryRecord'
  /** Contact statements (STATEMENTS in src/game/content/encounters.ts): what your friend's sister told the border before you came. */
  | 'sisterSaysDays'
  | 'sisterSaysWeeks';

export const FACT_IDS: readonly FactId[] = [
  'familyAddress', 'employer', 'fatherCondition', 'departureDate', 'property', 'urgency', 'phoneSearched',
  'donationRecord', 'brotherAbroad', 'secondPassport', 'phoneRefused', 'cashCount',
  'noBooking', 'hostStatement', 'bankNotice', 'relativeContact', 'relativeNamed', 'entryRecord',
  'sisterSaysDays', 'sisterSaysWeeks',
];

/**
 * Which of three an officer's reaction against you is (docs/design.md "Truth,
 * claims, official knowledge"). suspicion: a question raised, the officer's
 * reading of what is on file. testimony: someone said otherwise, which you can
 * explain. disproof: a document or record shows a claim false. A check can
 * establish facts, but it never proves the officer's interpretation, so a
 * reading is always a suspicion and never a fact.
 */
export type ReactionKind = 'suspicion' | 'testimony' | 'disproof';

/** What the player has said. Can be contradicted by facts. */
export type ClaimId =
  | 'familyVisit' | 'shortTrip' | 'hotelStay' | 'noOtherFamily' | 'neverDonated' | 'stayingWithFamily' | 'cashUnderLimit'
  /** Mark's denial (i_family, d_named): no family across the border, which only his brother abroad on file disproves. */
  | 'noFamilyAbroad'
  /** How long you stay (p_days, The funeral). */
  | 'stayDays' | 'stayWeeks'
  /** No date out yet (p_stay): said aloud, kept on the file you carry, written down nowhere. */
  | 'stayUndecided'
  /**
   * Until your father is out of hospital (p_stay): kept on the file you carry like stayUndecided,
   * so "Your file" quotes the answer even when a document made familyVisit first (azv.20).
   */
  | 'stayUntilRecovered';

/** All fields must hold. Mirrors the Cond pattern in alexis_adventure_game/src/core/dialogue.ts. */
export interface Cond {
  character?: CharacterId;
  background?: BackgroundId;
  bulletin?: BulletinId;
  /** The run's destination (destinationOf() in src/game/engine.ts). Never holds in a level without destinations. */
  destination?: DestinationId;
  /** Known at the current desk (not anywhere on the crossing). */
  facts?: FactId[];
  noFacts?: FactId[];
  claims?: ClaimId[];
  noClaims?: ClaimId[];
  /** At least one of these contacts is still unexposed. */
  contactFree?: ContactId[];
  /** true: LAST_HOURS hours left or fewer (src/game/content/world.ts). false: more than that. */
  lastHours?: boolean;
  /**
   * The card's answer `answer`, taken now, would leave `atMost` hours or fewer beyond this
   * run's trip after the border: hours left minus the hours on that answer's button minus
   * travelOf() (spareAfter() in src/game/engine.ts). Never holds on a card without that answer.
   */
  spareAfter?: { answer: string; atMost: number };
  /** A held, unused card covers this topic. */
  holds?: Topic;
  /** Every one of these cards has been shown on this crossing. */
  used?: EvidenceId[];
  /** true: a fact this desk knows is flagged (factTier() in src/game/engine.ts). */
  flagged?: boolean;
  /** Any of these conditions holds. */
  any?: Cond[];
  /** This condition does not hold. */
  not?: Cond;
  /** The carried file's quoted claim (fileClaim() in src/game/engine.ts) is one of these. Never holds with no file. */
  fileSaid?: ClaimId[];
  /** true: the carried file names a contact. false: it names none, or there is no file. */
  fileNamed?: boolean;
  /** true: the carried file has a claim a record showed false. false: it has none, or there is no file. */
  fileDisproved?: boolean;
  /** What customs kept of the carried file's cash declaration is one of these. Never holds with no file. */
  fileDeclared?: Declaration[];
  /** The carried file holds one of these claims, quoted or not (Departure's where you stayed, d_stayed). Never holds with no file. */
  fileClaims?: ClaimId[];
  /** Where the carried file's entry form says you stayed (fileStayed() in src/game/engine.ts) is one of these. Never holds with no file. */
  fileStayed?: Stayed[];
}

/**
 * Where an entry form says you would stay, as the exit desk reads it (d_stayed): a hotel,
 * with family, or no place. `friends` is only ever said at the exit, never on a form.
 */
export type Stayed = 'hotel' | 'family' | 'friends' | 'none';

/**
 * Why scrutiny goes up, so the player can see it: a fact on file, or the check
 * whose result dealt this card. A scrutiny effect only applies while its reason
 * holds (scrutinyApplies() in src/game/engine.ts), so nothing adds scrutiny
 * because the engine knows your background.
 */
export type ScrutinyReason = FactId | CheckId;

/**
 * How a fact sits on file, which the card names (docs/design.md "Truth, claims,
 * official knowledge"). recorded: the state had it before you arrived (your
 * registered address, your previous crossings) and a desk found it. confirmed:
 * it came out on this crossing. flagged: it is marked for attention, because it
 * is on a list or because it was the reason scrutiny rose.
 */
export type OnFileTier = 'recorded' | 'confirmed' | 'flagged';

/**
 * How a fact reaches another desk (docs/design.md "What each official knows").
 * call: one desk phones the next. printout: a check's report goes with your
 * file to the next desk. The shared records system is not an effect: with the
 * records bulletin every fact reaches the later desks at once.
 */
export type Channel = 'call' | 'printout';

export type Effect =
  | { time: number; when?: Cond }
  | { scrutiny: number; reason: ScrutinyReason; when?: Cond }
  | { fact: FactId; when?: Cond }
  | { claim: ClaimId; when?: Cond }
  | { loseMedicine: true; when?: Cond }
  /** Adds hours to the trip from the border to the bus (a missed connection): the run needs that many more left. */
  | { travel: number; when?: Cond }
  /** Sends these facts (all this desk knows when unset) that this desk knows on to the next desk. */
  | { send: Channel; facts?: FactId[]; when?: Cond };

export type ApproachKind = 'evidence' | 'verify' | 'contact' | 'say' | 'perk' | 'withdraw';

export interface Approach {
  id: string;
  kind: ApproachKind;
  /** evidence: any held, unused card covering this topic. */
  topic?: Topic;
  /**
   * contact: the first unexposed one from this list who can confirm the card's
   * topic (CONTACTS in src/game/content/world.ts) is named.
   */
  contacts?: ContactId[];
  /** contact: the answer only names them (the relatives question), so they confirm nothing and need no ability. */
  namesOnly?: true;
  /** verify: the officer phones your mother and she answers (a second call), which her next message follows (QueueMood). */
  phonesMother?: true;
  requires?: Cond;
  effects: Effect[];
  /** Opens the waiting room for this check after the effects apply. */
  check?: CheckId;
  /**
   * Inspection answers only: the answer that lets the inspection run its course (the
   * full search, the lab test, the call to the hospital, the later shuttle). Its
   * reaction goes on with the inspection's progression lines and ends in one of its
   * three results (Inspection.results, inspectionResult() in src/game/engine.ts).
   */
  runs?: true;
  /**
   * On a desk's card whose point was verified earlier (RunState.verified), these
   * effects replace `effects` and no check opens: the officer uses what is on
   * file instead of asking again. The answer reads `<key>.verified.label`/`.reaction`.
   */
  ifVerified?: Effect[];
  /**
   * With every one of these facts already known at the desk, the officer reads them off
   * the file instead of checking (the answer's hours say so with their own `when`): the
   * answer reads `<key>.onFile.label`/`.reaction` where that text exists.
   */
  onFile?: FactId[];
  /**
   * While `when` holds, the answer reads `<key>.<worded.key>.label`/`.reaction` where that
   * text exists: wording for what the desk already has (c_host's mother answer says
   * "a second number" only when customs had a number for her, HOST_NUMBER). A list is read
   * in order and the first whose `when` holds and whose text exists is used (p_host is
   * worded for Orvek's sponsor rule and for the capital's registration rule, fqs).
   */
  worded?: { when: Cond; key: string } | { when: Cond; key: string }[];
  /**
   * A record check that confirms the card's point at the desk (the employer register):
   * like a document shown, it verifies the point for the later desks (RunState.verified).
   * At an inspection it verifies the open issue the inspection is about (the lab
   * handing the medicine back).
   */
  confirms?: boolean;
  /**
   * An answer the officer holds against you (it adds scrutiny) outside a challenge card:
   * which of three the reaction is. A disproof records the answer's claim as disproved
   * (reactionOf() in src/game/engine.ts). Challenge cards say it for every answer (catchKind()).
   */
  reacts?: ReactionKind;
  /**
   * Where you stayed, as this answer says it (d_stayed). An answer that differs from the
   * entry form on your carried file (fileStayed()) is checked against it: an hour, and a
   * line that says so (formDiffers() in src/game/engine.ts). A document says it with
   * EvidenceCard.stayed.
   */
  stayed?: Stayed;
}

/**
 * What a card is in a run's shape (bzo.1). routine: a desk's own question, asked of
 * everyone (the core cards), or a calm breather. background: asked because of what
 * was on file before you spoke (your past, the bulletin, a contact's statement).
 * consequence: asked because of something you said or did (a claim, a check's
 * result, a claim your last crossing showed false). The dealer ranks the follow-up
 * slot by role (slotCard() in src/game/engine.ts); docs/content/matrix.md counts them.
 */
export type Role = 'routine' | 'background' | 'consequence';

export interface Encounter {
  id: string;
  checkpoint: Checkpoint | 'followup';
  /** Its role, or followup: a card only a check's result or a spot-check queues, which is a consequence (roleOf()). */
  kind: Role | 'followup';
  /** Always dealt first at its checkpoint (the title question opens passport control). */
  opening?: boolean;
  /** Drives the character's perk and weakness. */
  topic?: Topic;
  /**
   * routine cards only: a kind or uneventful moment (a helpful inspector, a
   * glass of water). One answer that costs nothing, so it is not counted as a
   * decision. Only the dealer's breather deals one (breather() in src/game/engine.ts).
   */
  calm?: true;
  /**
   * The officer searches your things himself (Departure's bag at customs, d_out), so
   * no contact called in earlier is checked on this card: their hour waits for a
   * later card that asks what they can confirm (callInsDue() in src/game/engine.ts).
   */
  noCallIns?: true;
  /** Background and consequence cards: within one role, higher wins (slotCard() ranks the roles first). */
  priority?: number;
  when?: Cond;
  /**
   * background, consequence and follow-up cards: the open issue on the file that this card is
   * about, a fact this desk knows or a claim you made. It is dealt only while
   * the issue holds, and a queued follow-up whose issue has closed is dropped
   * (advance() in src/game/engine.ts). The content test checks every one has one.
   */
  issue?: Cond;
  /**
   * Interview cards: the facts the officer asks about. The known-facts line names only
   * one of these (knownLine() in src/game/engine.ts), so "Do you have any other
   * relatives here?" never reads "Confirmed: your cash, counted" above it.
   */
  asks?: FactId[];
  approaches: Approach[];
}

export type CheckId = 'hostCall' | 'medicineLab' | 'phoneSearch' | 'recordsCheck';

export interface CheckCase {
  when?: Cond;
  /** Undefined means the check clears. */
  followUp?: string;
  /** Key suffix for the outcome line: check.<id>.<result>. */
  result: string;
  effects?: Effect[];
}

export interface Check {
  id: CheckId;
  /**
   * What a contact could confirm to settle this check. A free contact who can
   * confirm it may vouch for you in the waiting room. None means nobody can
   * vouch away what it finds (a phone search, a records scan).
   */
  topic?: Topic;
  /** First matching case wins; the last case should have no `when`. */
  cases: CheckCase[];
  /** How many ordinary beats to show from the checkpoint's pool. */
  beats: number;
  /**
   * A check in stages: after the beats an observation hints at the direction
   * (check.<id>.observe.<result>), then you answer narrowly (wait), ask what it
   * concerns, or explain first, which applies these effects and answers the
   * follow-up before it is asked. Nothing found is taken off the file.
   */
  explain?: Effect[];
}

/**
 * Why a secondary inspection was dealt: scrutiny reached its maximum, or the
 * supervisor came for the point she announced before the last desk (admission()
 * in src/game/engine.ts). A save from before the field existed has none.
 */
export type InspectionReason = 'scrutiny' | 'announced';

/**
 * What a secondary inspection does to the problem. search: the bag is searched
 * and the cash counted. The other three change something besides time, so a
 * setback is a new decision, not only lost hours: confiscation holds the
 * medicine (wait to get it back, or leave without it), connection moves the
 * bus out of reach (a longer trip, or a contact drives you), verification
 * checks one claim (spend the document that backs it, or a fact goes on file).
 */
export type InspectionKind = 'search' | 'confiscation' | 'connection' | 'verification';

export interface Inspection {
  id: string;
  kind: InspectionKind;
  /**
   * The open issue on the file this inspection is about: a point no desk has
   * verified (pointVerified() in src/game/engine.ts). It is dealt only while that
   * point is open, and the screen names it (knownLine()). An answer that shows a
   * paper, has a contact confirm it or runs a check that confirms it
   * (Approach.confirms) settles the point; any other answer
   * changes it instead (a fact goes on file, the medicine is held, the trip is longer).
   */
  issue: Topic;
  /** What a contact could confirm here. Without one, nobody can be named. */
  topic?: Topic;
  when?: Cond;
  /**
   * The build-up (dap.17). The card reminds you of the first of these claims you made
   * that is on file (`insp.<id>.remind`, remindLine() in src/game/engine.ts), so you
   * know what the inspection may touch. Every file that gets the card has one.
   */
  remind: ClaimId[];
  /** How many progression lines (`insp.<id>.step.<n>`) follow the answer that lets it run: 2 or 3. */
  steps: 2 | 3;
  /** How it ends after that answer: first matching case wins, and the last has no `when`. */
  results: InspectionCase[];
  approaches: Approach[];
}

/**
 * How an inspection that ran its course ends (`insp.<id>.result.<result>`): it clears,
 * it finds an ordinary detail you explain, or it finds what you feared.
 */
export type InspectionResult = 'clear' | 'explained' | 'found';

export interface InspectionCase {
  when?: Cond;
  result: InspectionResult;
}

export interface Character {
  id: CharacterId;
  background: BackgroundId[];
  contacts: ContactId[];
  protectedContact: ContactId;
  evidenceSlots: number;
  startScrutiny: number;
  /**
   * Old records the passport desk has before you say a word (FACT_TIERS
   * 'recorded'): Mark's exit record shows he left on his second passport.
   */
  onFile?: FactId[];
  /** Topics the once-per-run perk can answer for free. */
  perkTopics: Topic[];
  /** Topics that cost 1 extra time when verified. */
  weakTopics: Topic[];
}

/**
 * What an officer cares about. passport: complete, accurate paperwork. customs:
 * goods declared by the rules. interview: political risk (history, contacts, the phone).
 */
export type OfficerPriority = 'paperwork' | 'goods' | 'politics';

/**
 * How an officer reacts to an answer at their desk: each listed fact the answer
 * puts on file here for the first time adds `scrutiny`, with that fact as the
 * reason, unless the answer already adds scrutiny for it. Only while `when` holds.
 */
export interface OfficerReaction {
  reveals: FactId[];
  scrutiny: number;
  when?: Cond;
}

/** The official at a desk. Their priority is stated on screen (officer.<desk>.priority). */
export interface Officer {
  desk: Checkpoint;
  priority: OfficerPriority;
  /** The answers this officer reacts to. Empty: their priority is already in what their cards cost. */
  reactions: OfficerReaction[];
  /** The claims this officer writes down when you make them here. Any other claim is only said aloud. */
  writesDown: ClaimId[];
  /**
   * Facts this officer reads something into when they come out here: the fact goes
   * on file, and the reading is a separate suspicion line (`reading.<fact>.<desk>`),
   * never a fact. Lena's employer is confirmed; political involvement is not.
   */
  readings: FactId[];
}

/** A person the traveler can name, and what they can confirm. */
export interface Contact {
  id: ContactId;
  /** Topics they can confirm. A contact answer shows only on a card or check with one of these. */
  abilities: Topic[];
  /**
   * The fact that puts their home on file. On file alone it sends nobody: a call-in
   * becomes a visit (a worse exposure) only once one of `flaggedBy` is flagged too.
   */
  home?: FactId;
  /**
   * Facts about them that, flagged at a desk, give officers a reason to visit their
   * home (`exposure.<id>.home.reason.<fact>` names which, and where).
   */
  flaggedBy?: FactId[];
  /**
   * The record that makes naming them worse: on file and flagged (factTier()), the ending
   * reads `exposure.<id>.protected.record` (listed), else `exposure.<id>.protected`.
   */
  record?: FactId;
}

/** How badly something on the ending's list hurts: 1 minor, 2 serious, 3 severe. It orders the list, and no tag shows it. */
export type Severity = 1 | 2 | 3;

/** One line of the ending's list, worst first (consequences() in src/game/consequence.ts). Its heading is `<key>.title`. */
export interface EndingLine {
  kind: 'medicine' | 'contact';
  key: string;
  vars?: Record<string, string | number>;
  severity: Severity;
  /**
   * A contact line's stated reason: why naming them does this harm ("Ilya was
   * already questioned about the fundraiser"). Every contact line has one.
   */
  reason?: string;
}

export interface EvidenceCard {
  id: EvidenceId;
  topics: Topic[];
  onUse: Effect[];
  /**
   * The questions this document answers outright. Shown for one of these, the
   * officer reads it and hands it back, so its facts stay off file. Only for
   * harmless facts (HARMLESS_FACTS in src/game/content/world.ts).
   */
  settles?: Topic[];
  /** The card can't back an answer while this holds. Its row then reads "Not answered by ...", like notFor. */
  blockedBy?: Cond;
  /** The questions blockedBy applies to; every question when unset. */
  blockedOn?: Topic[];
  /**
   * Cards (by id) where the document does not answer, though it names their topic:
   * the question asks something the document cannot show. Its row there reads
   * "Not answered by ..." (Option.blockedDoc), never "No matching document".
   */
  notFor?: string[];
  /**
   * Points this document verifies wherever it is shown, besides the question it
   * answers: the hospital note at passport verifies the prescription too, and the
   * clerk forwards its details, so customs uses them instead of asking again.
   */
  forwards?: Topic[];
  /** Where you stayed, as the document says it when shown for that (Approach.stayed). */
  stayed?: Stayed;
  /**
   * Packed only on a run to this destination, whose standing rule asks for it (the device
   * declaration for Orvek). Every other run leaves it off the packing (packingFor() in
   * src/game/content/world.ts), so it never takes a slot where nothing reads it.
   */
  destination?: DestinationId;
}

/**
 * A standing entry rule of one destination (fictional, DESTINATIONS in src/game/content/world.ts):
 * published before packing, and learnable across runs, unlike the bulletin.
 */
export interface Requirement {
  id: string;
  /** What the rule asks about. */
  topic: Topic;
  /** i18n key of the briefing line, shown before packing. */
  briefing: string;
  /** Documents that satisfy it. */
  evidence: readonly EvidenceId[];
  /** Facts that satisfy it once on file. */
  facts: readonly FactId[];
  /**
   * The encounter that enforces it. It always has an answer that needs no document, at a cost,
   * so the rule is never a wall (fairnessProblems() in src/game/walk.ts).
   */
  enforcedBy: string;
}

/** One region of Veyra: the hospital town, the hours from the last desk to it, and its standing rules. */
export interface Destination {
  id: DestinationId;
  /** i18n key of the hospital town. */
  town: string;
  /** Hours the trip from the border to the hospital takes: the run needs at least this many left. */
  travel: number;
  /** Its standing rules: two at most (fairnessProblems() in src/game/walk.ts). */
  requirements: readonly Requirement[];
}

/** A level: one crossing, with its own clock, goal and cards (LEVELS in src/game/content/levels.ts). */
export type LevelId = 'arrival' | 'departure' | 'funeral';

/**
 * The one new rule a level adds (docs/research/2026-11-09-balance-and-levels.md,
 * "Levels"). `heeds` lists the picks a player who follows the rule makes, as
 * `card.approach` (or `check.waitAction` in the waiting room). A bot that
 * ignores the rule never makes them while another pick is open, so the walk
 * can show that ignoring it gets home in time less often (ruleShares() in
 * src/game/walk.ts).
 */
export interface LevelRule {
  id: string;
  heeds: readonly string[];
  /**
   * Picks heeded only while `when` holds, for a rule whose right answer depends on
   * the run: in Departure the answer that agrees with your carried file (Cond.fileSaid).
   */
  heedsWhen?: readonly { pick: string; when: Cond }[];
}

export interface Level {
  id: LevelId;
  /** Shown as "Level <number>" on the level list. */
  number: number;
  /** i18n key of the level's name on the level list. */
  title: string;
  /** i18n key of the one line under the name on the level list. */
  blurb: string;
  /** i18n keys of the goal on the begin screen: its heading and its body ({hours}, {travel}). */
  goalTitle: string;
  goalBody: string;
  /** Hours until the last bus when the run starts. */
  startTime: number;
  /**
   * Hours the trip from the border takes: the run needs at least this many left. In a level
   * with destinations the destination's travel time replaces it (tripTime() in src/game/engine.ts).
   */
  minTripTime: number;
  /** The run goes to one of DESTINATIONS (RunSetup.destination): Arrival, to your father's hospital. */
  destinations?: true;
  /** Encounter and inspection ids this level can deal. Follow-ups and challenges come from what was dealt. */
  cards: readonly string[];
  /** The rules this level adds. Level 1 adds none. */
  rules: readonly LevelRule[];
  /** Each desk's two core cards here, when they differ from CORE_CARDS (src/game/content/encounters.ts). */
  core?: Partial<Record<Checkpoint, readonly [string, string]>>;
  /**
   * Each desk's spot-check takes the claim by rule, the worst finding first (spotRank() in
   * src/game/engine.ts), and the seed only breaks ties: Arrival, so the teaching level repeats.
   */
  spotByRule?: true;
  /** The level opens with the file from your last crossing (RunSetup.file): Departure. */
  readsFile?: true;
  /**
   * Contact statements, one of them on file at every desk before you arrive. The
   * setup picks which (statementOf() in src/game/engine.ts), so the walk tries
   * each and one memorised answer list cannot learn the run. A phone message in
   * the first queue says it (QueueBeat.fact).
   */
  statements?: readonly FactId[];
  /**
   * Left off the level list until it has its own story: its content, saves and tests
   * stay, and a saved run on it still resumes (LISTED_LEVELS in src/game/content/levels.ts).
   */
  hidden?: true;
}

/**
 * The file from your last finished crossing, which a later level can read
 * (src/game/carry.ts). It is what the officials have on you next time: what you
 * claimed, who you named, which documents you still hold and which you spent.
 */
export interface CarriedFile {
  /** The crossing it came from. */
  level: LevelId;
  character: CharacterId;
  ending: EndingId;
  claims: ClaimId[];
  /**
   * Each claim as it went on file: when, on which crossing, at which desk and on which
   * card, so a later desk can quote it. Unset in files from before it existed.
   */
  said?: CarriedClaim[];
  /** Claims a record showed false on that crossing (RunState.disproved). Unset in files from before it existed. */
  disproved?: ClaimId[];
  /** What customs kept of your cash declaration (Declaration). Unset in files from before it existed. */
  declared?: Declaration;
  /** Contacts you named to an official. */
  named: ContactId[];
  /** Documents you packed and did not show. */
  kept: EvidenceId[];
  /** Documents you showed at a desk, so they are on file and used up. */
  spent: EvidenceId[];
  /** The document shown on each card, by card id (RunState.shownOn). Unset in files from before it existed. */
  shownOn?: Partial<Record<string, EvidenceId>>;
  /** Whether the medicine came through. */
  medicine: boolean;
  /**
   * The facts that came out on that crossing, so a later desk that asks about one reads it
   * from the file instead of "Nothing on file" (knownLine() in src/game/engine.ts). Unset
   * in files from before it existed.
   */
  facts?: FactId[];
  /** What came back days after you got home (laterBeat() in src/game/consequence.ts), so the next crossing opens with it. */
  later?: LaterBeat;
  /** Set when no crossing was saved and the file was built from a seed (defaultFile()). */
  seeded?: true;
}

/** One claim on a carried file: the date of the crossing (YYYY-MM-DD), the crossing, the desk and the card it was said on. */
export interface CarriedClaim {
  claim: ClaimId;
  date: string;
  crossing: LevelId;
  desk: Checkpoint;
  /** The card it was said on: its question is the context the callback quotes. */
  context: string;
  /** The document that made it, when you showed it and never said it: quoted as that document, not your words. */
  shown?: EvidenceId;
  /**
   * The answer that made it, as it read on screen: a spoken answer is quoted in its own
   * words, and one that was an act (giving your mother's address) says what you did
   * (saidPart() in src/game/consequence.ts). Unset in files saved before it existed.
   */
  answer?: AnswerLabel;
}

/** An answer as it read on screen: its approach, its label key and the vars that filled it. */
export interface AnswerLabel {
  id: string;
  key: string;
  vars?: Record<string, string>;
}

/**
 * The cash declaration customs kept: under (you said it was under the limit), counted
 * (the total went on file), shown (a paper answered it), none (you never reached customs).
 */
export type Declaration = 'under' | 'counted' | 'shown' | 'none';

/**
 * What comes back after a crossing that got you home, days later and somewhere
 * else (docs/research/2026-11-10-present-day-accounts.md): a statement a record
 * disproved, another relative flagged, an old donation on file, or a stay with
 * family the local office checks. Mechanisms only, no real case.
 */
export type LaterId = 'statement' | 'relative' | 'donation' | 'registration';
export const LATER_IDS: readonly LaterId[] = ['statement', 'relative', 'donation', 'registration'];

/** One later beat: its text is `later.<id>` with its time at `later.<id>.when` and the choice that caused it at `later.<id>.reason`. */
export interface LaterBeat {
  id: LaterId;
  vars: Record<string, string>;
}

export type WaitAction = 'wait' | 'ask' | 'assist' | 'explain';

export type Screen =
  | { kind: 'encounter'; id: string }
  | { kind: 'inspection'; id: string; reason?: InspectionReason }
  | { kind: 'wait'; check: CheckId; beats: number[]; shown: number; resolved: CheckCase; asked: boolean }
  | { kind: 'between'; next: number }
  | { kind: 'ending' };

export type EndingId = 'homeInTime' | 'homeAtCost' | 'tooLate' | 'turnedBack';

/**
 * How a desk went, which picks your mother's next message (src/game/content/queues.ts).
 * call: an officer phoned her there. callRelative: an officer phoned her there, and
 * your relative (Ilya or Tom) was named at that desk too, so she says they asked about him.
 * delay: the desk took 2 hours or more. smooth: none of these.
 */
export type QueueMood = 'call' | 'callRelative' | 'delay' | 'smooth';

export interface LogEntry {
  /** i18n key of the line shown after a choice. */
  key: string;
  vars?: Record<string, string | number>;
  /** Set on a reaction against you: a challenge answered, a fact the officer flags or reads something into. */
  kind?: ReactionKind;
}

/** One "what changed" line under the officer's reaction (changeLines() in src/game/consequence.ts). */
export interface ChangeLine {
  key: string;
  vars?: Record<string, string | number>;
  /** Plural count: render with tn(key, n). */
  n?: number;
  /** amber: attention or escalation. red: a confirmed serious consequence. */
  tone: 'plain' | 'amber' | 'red';
  /** What the answer resolves for later (a question now settled), not what it changed. */
  resolves?: true;
  /**
   * Said at the end of this same line, so the reaction does not grow a line: a point
   * settled again, or a document spent when nothing else names it ("Scrutiny 1/3. Address
   * settled."). changeText() in src/game/consequence.ts joins them.
   */
  also?: { key: string; vars?: Record<string, string | number> }[];
}

/**
 * One answer the player picked, and what it moved: the run's own record, read
 * from the step's events (answered() in src/game/play.ts), so the ending can name
 * the answers that decided the run (decisive() in src/game/consequence.ts).
 * A plain wait in the waiting room adds what it moved to the answer that started the check.
 */
export interface Answered {
  desk: Checkpoint;
  /** The card or check it was given on. */
  card: string;
  /** The approach picked there, or the wait action. */
  pick: string;
  /** i18n key of the answer's label, as the button read, with its vars. */
  key: string;
  vars?: Record<string, string>;
  /** Hours lost on this answer. */
  hours: number;
  /** Hours the trip to the bus grew by (a missed connection). */
  travel: number;
  /** Scrutiny gained (0 when it fell or stayed). */
  scrutiny: number;
  /** Contacts it put on file. */
  named: ContactId[];
  /** The medicine was taken on this answer. */
  medicine: boolean;
  /** Claims a record showed false on this answer. */
  caught: ClaimId[];
  /** Documents it spent. */
  used: EvidenceId[];
  /** Questions it settled for the desks ahead. */
  settled: Topic[];
  /** Facts it put on file for the first time on this crossing (dap.18): what a later follow-up can be about. */
  recorded?: FactId[];
  /** Claims it wrote down. */
  claimed?: ClaimId[];
  /**
   * On a challenge card, the pair it was dealt for (caught() in src/game/engine.ts): the claim
   * a fact on file spoke against. The ending's follow-up line names this claim (azv.12), not
   * the first earlier claim the card's condition could match.
   */
  about?: { claim: ClaimId; fact: FactId };
  /**
   * It used a point verified at an earlier desk (Approach.ifVerified): the hours its own
   * effects would have cost, where the point was verified and by which document (dap.18).
   */
  saved?: { hours: number; from: Checkpoint; by?: EvidenceId };
  /** Given to the supervisor at a secondary inspection, not to the desk's officer (azv.16). */
  inspection?: true;
}

/**
 * What each official knows: every fact that came out, and the desks that know
 * it, in CHECKPOINTS order. A fact is known where it came out and travels on
 * only through a channel (Channel, or the records bulletin).
 */
export type FactMap = Partial<Record<FactId, Checkpoint[]>>;

/** Where a point was verified, and how many facts were flagged at that moment (RunState.verified). */
export interface VerifiedPoint {
  desk: Checkpoint;
  flags: number;
  /** The document that settled it, when one did: a later desk names it, not "the address" (answerKey()). */
  by?: EvidenceId;
}

export interface RunState {
  v: 2;
  /** The level being played (LEVELS in src/game/content/levels.ts). Unset in saves from before it existed: Arrival. */
  level?: LevelId;
  seed: number;
  rng: number;
  character: CharacterId;
  bulletin: BulletinId;
  /** Where the hospital is, in a level with destinations. Unset in other levels; unset in an Arrival save from before it existed: Capital. */
  destination?: DestinationId;
  loadout: EvidenceId[];
  used: EvidenceId[];
  exposed: ContactId[];
  /**
   * Contacts called in whose statement is still to be checked: the next card that
   * asks about something they can confirm costs 1 hour for each. Never the protected
   * contact, whose cost is the ending. Unset in saves from before it existed.
   */
  calledIn?: ContactId[];
  time: number;
  /**
   * Hours the trip from the border to the bus takes: the level's minTripTime, or more
   * after a missed connection. The run needs at least this many left (travelOf()
   * in src/game/engine.ts). Unset in saves from before it existed.
   */
  travel?: number;
  scrutiny: number;
  facts: FactMap;
  claims: ClaimId[];
  /**
   * The desks that wrote each claim down (Officer.writesDown), in CHECKPOINTS order.
   * A claim in `claims` with no desk here was only said aloud. Unset in saves from before it existed.
   */
  logged?: Partial<Record<ClaimId, Checkpoint[]>>;
  /**
   * The desk where each claim was first said, written down or not, so a card that
   * catches it can name where you said it (caughtLine() in src/game/engine.ts).
   * Unset in saves from before it existed.
   */
  saidAt?: Partial<Record<ClaimId, Checkpoint>>;
  /** The card each claim was first said on, for the carried file (CarriedClaim.context). Unset in saves from before it existed. */
  saidOn?: Partial<Record<ClaimId, string>>;
  /**
   * The claims only a shown document has made so far, with the document, so the carried
   * file quotes it as shown, not said (CarriedClaim.shown). Saying one aloud on the card it answered removes it.
   * Unset in saves from before it existed.
   */
  shownBy?: Partial<Record<ClaimId, EvidenceId>>;
  /**
   * The answer each claim was first said with (CarriedClaim.answer), so the file quotes
   * the words you chose, not a stock line for the claim. Unset in saves from before it existed.
   */
  saidAs?: Partial<Record<ClaimId, AnswerLabel>>;
  /**
   * The document shown on each card, by card id, so the carried file knows what answered
   * a question even when the document made no claim (the deed for where you stay, dap.39).
   * Unset in saves from before it existed.
   */
  shownOn?: Partial<Record<string, EvidenceId>>;
  /** The file from the crossing before, in a level that reads one (Level.readsFile). */
  file?: CarriedFile;
  /**
   * Facts that were the reason scrutiny rose, so they read as flagged on file
   * (factTier() in src/game/engine.ts). Unset in saves from before it existed.
   */
  flagged?: FactId[];
  /** The desk where each flagged fact was flagged, so the ending can name it. Unset in saves from before it existed. */
  flaggedAt?: Partial<Record<FactId, Checkpoint>>;
  /**
   * Claims a document or record has shown false (catchKind() 'disproof'), recorded
   * when the contradiction card is answered. Conflicting testimony and suspicion
   * never land here. Unset in saves from before it existed.
   */
  disproved?: ClaimId[];
  medicine: boolean;
  perkUsed: boolean;
  withdrew: boolean;
  checkpoint: number;
  slot: number;
  seen: string[];
  /**
   * Escalating cards (background, consequence, follow-up, inspection) dealt in a row since the
   * last routine card. At 2, the dealer deals a routine card first if one is left
   * (breather() in src/game/engine.ts). Unset in saves from before it existed.
   */
  streak?: number;
  /**
   * The desks that have spot-checked one of your claims (spotCheck() in
   * src/game/engine.ts), once each before you leave. Unset in saves from before it existed.
   */
  spotChecked?: Checkpoint[];
  /**
   * What spot-checks found, in order: a claim with the challenge card of its flaw, or
   * 'explained' when the check billed it. Kept only in a level that checks by rule
   * (Level.spotByRule), where a claim found the same way again ranks after every other
   * claim (byRule() in src/game/engine.ts). Unset elsewhere and in older saves.
   */
  spotClaims?: SpotFound[];
  /**
   * The desk each inspection started at, in order (inspect() in src/game/engine.ts).
   * One bounded resolution slot per desk: no desk appears twice (the walk's state
   * rules). Unset in saves from before it existed.
   */
  inspectedAt?: Checkpoint[];
  /**
   * The open point the supervisor said she will check before admission, announced
   * on the way to the last desk (announce() in src/game/engine.ts). Below Scrutiny
   * 3/3 she inspects only for this point, and only while it is still open.
   */
  supervisor?: Topic;
  /** The desk of each check run so far (a wait screen), in order (slotCandidates() in src/game/engine.ts). */
  checkedAt?: Checkpoint[];
  /**
   * Points resolved at a desk: a document answered them, or a contact confirmed
   * them. Each keeps the desk and how many facts were flagged then, because a
   * point stays resolved only until a new reason appears (pointVerified() in
   * src/game/engine.ts). Unset in saves from before it existed.
   */
  verified?: Partial<Record<Topic, VerifiedPoint>>;
  /**
   * Where the current desk started: the hours left and how long the log was, and
   * whether an officer has phoned your mother there, so the queue after it can follow what happened
   * there (queueMood() in src/game/engine.ts). Unset before the first desk and in
   * saves from before it existed.
   */
  deskStart?: { time: number; log: number; phoned?: boolean; exposed?: number };
  /** How each desk went, by the index of the queue after it (QueueMood). Unset in saves from before it existed. */
  after?: Partial<Record<number, QueueMood>>;
  /**
   * The card on screen's known-facts line (knownLine() in src/game/engine.ts), set
   * when it is dealt: its desk, the facts that desk knew then, the fact the line
   * names, and the facts it may not name because the card before it at this desk
   * already showed them (that card's line named one, or its answer put one on file).
   * Unset in saves from before it existed.
   */
  knownShown?: { card: string; desk: Checkpoint; known: FactId[]; named?: FactId; skip: FactId[] };
  /** Follow-ups waiting to be dealt before the next slot. */
  pending: string[];
  screen: Screen;
  /**
   * The approach whose "Show a document" list is open on this card: the packed
   * documents that answer it, each with its own cost (options() in src/game/engine.ts).
   */
  documentList?: string;
  /** Reaction to the last choice, shown above the next screen until acknowledged. */
  reaction: LogEntry[] | null;
  /** What the last action changed, shown under the reaction. Set by playStep() in src/game/play.ts. */
  changes?: ChangeLine[] | null;
  /** Every answer picked so far, in order (Answered). Unset in saves from before it existed. */
  answers?: Answered[];
  log: LogEntry[];
  decisions: number;
  inspections: number;
  ending: EndingId | null;
}

export type Action =
  | { type: 'choose'; approach: string; card?: EvidenceId }
  /** Back from the list behind "Show a document" (RunState.documentList). Not in legalActions(), so the walk and bots never loop on it. */
  | { type: 'back' }
  | { type: 'beat' }
  | { type: 'waitAction'; action: WaitAction }
  | { type: 'ack' }
  /** Only in the passport queue (canTurnBack()): you leave before the first desk, Turned back. */
  | { type: 'turnBack' }
  /** Only once the bus is out of reach (doomed()): the rest of the crossing plays out, Too late. */
  | { type: 'finish' };

/** One thing a spot-check found on a claim (RunState.spotClaims): the challenge card a flaw opens, or 'explained'. */
export type SpotFound = { claim: ClaimId; found: (typeof CHALLENGES)[number] | 'explained' };
