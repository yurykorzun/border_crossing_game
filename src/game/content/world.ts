// Characters, evidence and bulletins for the first mission. No prose here:
// names and descriptions are in src/i18n/en.ts under the same ids.

import type {
  OnFileTier, BulletinId, Character, CharacterId, Checkpoint, ClaimId, Contact, ContactId, Destination, DestinationId, EvidenceCard, EvidenceId, FactId, Officer, Topic,
} from '../types';

export const START_TIME = 8;
/** Hours the trip from the border takes on the crossings that do not go to the hospital (Departure, The funeral). Arrival's comes from its destination (DESTINATIONS). */
export const MISSION_MIN_TIME = 2;
export const MAX_SCRUTINY = 3;
export const SCRUTINY_AFTER_INSPECTION = 1;
/**
 * With this many hours left or fewer, any delay misses the bus, so an
 * inspection stops offering to wait and asks for one sacrifice instead:
 * belongings, a disclosure or a person (Cond.lastHours).
 */
export const LAST_HOURS = 2;
/**
 * Hours a desk's spot-check takes to square a claim with a fact that makes it
 * look odd, when you have since told them the real reason (spotCheckOf() in
 * src/game/engine.ts): the officer phones the desk that wrote it down. Three
 * keeps the liar bot at or under 80 percent homeInTime in `npm run autoplay`.
 */
export const SPOT_CHECK_HOURS = 3;

export const CHARACTERS: Record<CharacterId, Character> = {
  lena: {
    id: 'lena',
    background: ['foreignEmployer', 'donation', 'apartment'],
    contacts: ['mother', 'cousin'],
    protectedContact: 'cousin',
    evidenceSlots: 3,
    startScrutiny: 0,
    perkTopics: ['work'],
    weakTopics: ['work'],
  },
  mark: {
    id: 'mark',
    background: ['secondPassport', 'brotherAtWar', 'protestPhoto'],
    contacts: ['mother', 'brother'],
    protectedContact: 'brother',
    evidenceSlots: 4,
    startScrutiny: 1,
    onFile: ['secondPassport'],
    perkTopics: [],
    weakTopics: [],
  },
};

/**
 * What each person can confirm. Nobody can vouch away data (a phone search, a
 * records scan), so no contact covers history or identity. My story lists them
 * from contact.<id>.can, and an answer's line from contact.<id>.can.<topic>.
 */
export const CONTACTS: Record<ContactId, Contact> = {
  // The address, the visit and the prescription.
  // With her address on file and something about her flagged at a desk (her address,
  // her account against yours, the relative she named), officers visit her the
  // following morning instead of phoning. The address on file alone sends nobody.
  mother: {
    id: 'mother', abilities: ['accommodation', 'purpose', 'medicine'], home: 'familyAddress',
    flaggedBy: ['familyAddress', 'hostStatement', 'relativeNamed'],
  },
  // He can host.
  cousin: { id: 'cousin', abilities: ['accommodation'] },
  // Nothing: only a traveler with an employer abroad is asked about work, and that is
  // never Mark, so no card lets Tom confirm anything.
  // With his record on file and flagged, naming him lists him, not only questions him.
  brother: { id: 'brother', abilities: [], record: 'brotherAbroad' },
};

/** Facts that are a political risk: a second citizenship, a brother across the border, an old donation. */
export const POLITICAL_FACTS: readonly FactId[] = ['secondPassport', 'brotherAbroad', 'donationRecord'];

/**
 * One officer per desk, each with one priority, stated when you reach the desk
 * (officer.<desk>.priority). The clerk's and the inspector's priorities are
 * already in their cards: checking paperwork costs time, and goods are fine
 * once declared. The security officer reacts to politics: an answer that brings
 * a political fact out at the interview costs 1 scrutiny, with that fact as the
 * reason, where the same answer at the passport desk costs nothing extra.
 *
 * Each officer writes down the claims their priority covers, and only those:
 * the clerk puts your reason, address and length of stay on the form, the inspector your cash
 * declaration, the security officer your denials and who you stay with. Any
 * other claim is only said aloud, and My story shows the difference.
 */
export const OFFICERS: Record<Checkpoint, Officer> = {
  // The clerk and the security officer read a foreign salary as a question about
  // loyalty. The employer is a fact once confirmed; that reading stays a suspicion.
  passport: {
    desk: 'passport', priority: 'paperwork', reactions: [],
    writesDown: ['familyVisit', 'shortTrip', 'hotelStay', 'stayingWithFamily', 'stayDays', 'stayWeeks'],
    readings: ['employer'],
  },
  customs: { desk: 'customs', priority: 'goods', reactions: [], writesDown: ['cashUnderLimit'], readings: [] },
  interview: {
    desk: 'interview', priority: 'politics', reactions: [{ reveals: [...POLITICAL_FACTS], scrutiny: 1 }],
    writesDown: ['noOtherFamily', 'noFamilyAbroad', 'neverDonated', 'stayingWithFamily'],
    readings: ['employer'],
  },
};

/** Whether the officer at `desk` writes `claim` down when you make it there. */
export const writesDown = (desk: Checkpoint, claim: ClaimId): boolean => OFFICERS[desk].writesDown.includes(claim);

export const canConfirm = (c: ContactId, topic: Topic | undefined): boolean => !!topic && CONTACTS[c].abilities.includes(topic);

/**
 * Facts nothing on the crossing reacts to: no card, check or officer asks about
 * them. Only these may stay off file when a document settles a question (settles).
 */
export const HARMLESS_FACTS: readonly FactId[] = ['departureDate', 'property'];

/**
 * How each fact sits on file before anything flags it (factTier() in
 * src/game/engine.ts). Lena and Mark are citizens, so the state already has some
 * of their life: the registered family address, the apartment in the land
 * register, and the exit record that shows which passport they left on. A desk
 * that finds one of these found it in the old records. A donation to a listed
 * fund and a refused search are flagged the moment they are on file. Everything
 * else came out on this crossing. Any fact becomes flagged once it is the
 * reason scrutiny rises.
 */
export const FACT_TIERS: Record<FactId, OnFileTier> = {
  familyAddress: 'recorded',
  property: 'recorded',
  secondPassport: 'recorded',
  employer: 'confirmed',
  fatherCondition: 'confirmed',
  departureDate: 'confirmed',
  urgency: 'confirmed',
  phoneSearched: 'confirmed',
  brotherAbroad: 'confirmed',
  cashCount: 'confirmed',
  noBooking: 'confirmed',
  hostStatement: 'confirmed',
  bankNotice: 'confirmed',
  relativeContact: 'confirmed',
  relativeNamed: 'confirmed',
  entryRecord: 'recorded',
  sisterSaysDays: 'confirmed',
  sisterSaysWeeks: 'confirmed',
  donationRecord: 'flagged',
  phoneRefused: 'flagged',
};

export const EVIDENCE: Record<EvidenceId, EvidenceCard> = {
  hotel: {
    id: 'hotel',
    topics: ['accommodation', 'stay'],
    // With family as where you stay, the booking only gives its dates: no hotel stay on file.
    // Your mother's account that you stay with her (hostStatement) counts the same, so
    // the booking shown after her call is not a new claim her account then catches.
    onUse: [{ claim: 'hotelStay', when: { noClaims: ['stayingWithFamily'], noFacts: ['hostStatement'] } }],
    // Only staying with family rules out a hotel, said by you or by your mother on the
    // host call; visiting family does not. It rules out the hotel as where you stay,
    // not the three nights as how long (p_stay).
    blockedBy: { any: [{ claims: ['stayingWithFamily'] }, { facts: ['hostStatement'] }] },
    blockedOn: ['accommodation'],
    // The exit desk's stay question quotes its three nights and asks why you stayed
    // twelve days: the booking holds no later date to answer with (dap.41).
    notFor: ['d_stay'],
    stayed: 'hotel',
  },
  motherLetter: {
    id: 'motherLetter',
    topics: ['purpose', 'accommodation'],
    onUse: [
      { fact: 'familyAddress' }, { claim: 'familyVisit' },
      // Each region's rule changes what her invitation does (DESTINATIONS). The capital's is on
      // the card that asks where you stay (p_host). Orvek needs a sponsor (north.sponsor): the
      // letter is her word that she hosts you, unless a hotel you named says she does not.
      { fact: 'hostStatement', when: { destination: 'north', noClaims: ['hotelStay'] } },
      // The south watches cross-border contacts (south.contacts): the clerk notes the family she names.
      { fact: 'relativeNamed', when: { destination: 'south' } },
    ],
    stayed: 'family',
  },
  employerLetter: {
    id: 'employerLetter',
    // Where your cash is from (c_cash), never how much you take out (d_declared has no document answer).
    topics: ['work', 'money'],
    // The capital checks it against the register where its rule asks (p_employer, capital.employment).
    onUse: [{ fact: 'employer' }],
  },
  hospitalNote: {
    id: 'hospitalNote',
    topics: ['medicine', 'purpose'],
    onUse: [{ fact: 'fatherCondition' }, { claim: 'familyVisit' }],
    // Shown for why you came, it verifies the prescription too: customs uses its details.
    forwards: ['medicine'],
  },
  returnTicket: {
    id: 'returnTicket',
    // A flight out answers how long you stay. It says nothing about the cash you
    // carry: the employer letter (income) or a declaration answers that.
    topics: ['stay'],
    onUse: [{ fact: 'departureDate' }],
    // Asked how long you are staying, the date on the ticket is the whole answer.
    settles: ['stay'],
  },
  deed: {
    id: 'deed',
    topics: ['identity', 'accommodation'],
    onUse: [{ fact: 'property' }],
    // Asked who you are or where you will stay, the registered owner's name and house are the whole answer.
    settles: ['identity', 'accommodation'],
    // Shown for where you stay, it confirms who you are too: the registered owner's name and ID number.
    forwards: ['identity'],
    stayed: 'family',
  },
  deviceDeclaration: {
    id: 'deviceDeclaration',
    // Your phone and its serial number, stamped as declared: Orvek's electronics rule
    // (north.electronics). The inspector matches the number instead of searching the phone (c_phone).
    topics: ['history'],
    onUse: [],
    destination: 'north',
  },
  relationshipDocs: {
    id: 'relationshipDocs',
    // Birth and marriage records that show who your family is: the south's rule on
    // cross-border contacts (south.contacts). The officer reads your relatives off them (i_family).
    topics: ['history'],
    onUse: [{ fact: 'relativeContact' }],
    destination: 'south',
  },
};

export const EVIDENCE_IDS = Object.keys(EVIDENCE) as EvidenceId[];

/**
 * The documents a run can pack: every one, except those kept for another destination's
 * standing rule (EvidenceCard.destination). A level without destinations packs none of those.
 */
export const packingFor = (destination: DestinationId | undefined): EvidenceId[] =>
  EVIDENCE_IDS.filter((id) => !EVIDENCE[id].destination || EVIDENCE[id].destination === destination);
export const BULLETINS: BulletinId[] = ['customs', 'accommodation', 'records'];

/**
 * The topic each bulletin's warning (bulletin.<id> in i18n) points at, without
 * naming a document. A packing covers it with any document on that topic, and
 * the walk checks those packings get home in time more often than the same
 * character's packings that ignore it (warningShares).
 */
export const BULLETIN_TOPICS: Record<BulletinId, Topic> = {
  // The medicine lab: a medical note saves the wait.
  customs: 'medicine',
  // Every host is phoned at customs (c_host): a paper that says where you stay answers it.
  accommodation: 'accommodation',
  // The records scan takes longer: a paper that proves who you are skips it.
  records: 'identity',
};

/**
 * The three regions of Veyra your father's hospital can be in (epic border_crossing_game-70r).
 * Each gives the hours from the last desk to the hospital, which replace the one trip time
 * Arrival had, and exactly two standing rules. The rules are fictional: no real country's law.
 * They stay the same from run to run, so a player can learn them, while the bulletin changes.
 * Names, towns and briefings are in src/i18n/en.ts (destination.<id>.*, requirement.<id>).
 */
export const DESTINATIONS: Record<DestinationId, Destination> = {
  capital: {
    id: 'capital',
    town: 'destination.capital.town',
    travel: 2,
    requirements: [
      // Registered accommodation: a booking, a deed, or a registered family address.
      { id: 'capital.accommodation', topic: 'accommodation', briefing: 'requirement.capital.accommodation', evidence: ['hotel', 'deed'], facts: ['familyAddress'], enforcedBy: 'p_host' },
      // Extra checks on foreign employment: the clerk wants paper or the register.
      { id: 'capital.employment', topic: 'work', briefing: 'requirement.capital.employment', evidence: ['employerLetter'], facts: ['employer'], enforcedBy: 'p_employer' },
    ],
  },
  north: {
    id: 'north',
    town: 'destination.north.town',
    // Orvek is a restricted town further away: an hour more than the others.
    travel: 3,
    requirements: [
      // A resident or institution must sponsor a visit to a restricted town: your mother's invitation, or her word on the phone.
      { id: 'north.sponsor', topic: 'accommodation', briefing: 'requirement.north.sponsor', evidence: ['motherLetter'], facts: ['hostStatement'], enforcedBy: 'p_host' },
      // Foreign electronics must be declared: the device declaration, or the phone searched.
      { id: 'north.electronics', topic: 'history', briefing: 'requirement.north.electronics', evidence: ['deviceDeclaration'], facts: ['phoneSearched'], enforcedBy: 'c_phone' },
    ],
  },
  south: {
    id: 'south',
    town: 'destination.south.town',
    travel: 2,
    requirements: [
      // Cross-border contacts get scrutiny: relatives on record, shown on paper, named or found.
      { id: 'south.contacts', topic: 'history', briefing: 'requirement.south.contacts', evidence: ['relationshipDocs'], facts: ['relativeContact', 'brotherAbroad'], enforcedBy: 'i_family' },
      // Some medicines need authorization: the hospital's note, or the prescription on file.
      { id: 'south.medicine', topic: 'medicine', briefing: 'requirement.south.medicine', evidence: ['hospitalNote'], facts: ['fatherCondition'], enforcedBy: 'c_medicine' },
    ],
  },
};
export const DESTINATION_IDS = Object.keys(DESTINATIONS) as DestinationId[];
/** Where an Arrival run goes when nothing picked a destination: a save from before destinations, a test fixture. */
export const DEFAULT_DESTINATION: DestinationId = 'capital';
/** At most this many standing rules per destination, so the briefing stays learnable (epic 70r non-goals). */
export const MAX_REQUIREMENTS = 2;

/** Whether a packing has a document on the topic the bulletin warns about. */
export const coversWarning = (loadout: readonly EvidenceId[], bulletin: BulletinId): boolean =>
  loadout.some((id) => EVIDENCE[id].topics.includes(BULLETIN_TOPICS[bulletin]));
export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

/**
 * The first run, while no ending is seen yet: Start goes straight to the begin
 * screen as Lena with this packing, so the player crosses once before choosing
 * anything (Setup in src/App.tsx). It covers every bulletin's warning
 * (coversWarning), so the random bulletin never leaves a first run unwarned.
 * Bots in npm run walk and npm run autoplay still pick their own setups.
 */
export const FIRST_RUN: { character: CharacterId; loadout: readonly EvidenceId[] } = {
  character: 'lena',
  loadout: ['motherLetter', 'hospitalNote', 'deed'],
};

/** Ordinary procedural beats per checkpoint, keyed beat.<checkpoint>.<n> in i18n. */
export const BEAT_COUNT = 6;

/** How long a waiting-room beat stays before the next one: 2-5 s, or 0.6 s with shorter waits. */
export const beatDelayMs = (beat: number, reduceWait = false) => (reduceWait ? 600 : 2000 + ((beat * 613) % 3000));
