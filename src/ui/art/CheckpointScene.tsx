// The run's counter view, one generated picture per checkpoint (SceneImage): the clerk
// behind the glass, the customs table with your box and bag, the interview room. During a
// check the booth and customs pictures switch to an edit of the same picture with your
// passport or your box taken off the counter, and customs keeps that one once the box is
// confiscated, because a layer cannot erase what the picture paints. A secondary inspection
// switches to an edit with the supervisor painted in, holding your file, because a sprite
// next to the painted officer read as a glitch, not a person, and a bag search to a further
// edit with your suitcase open in it, for the same reason. Nothing is drawn over these
// pictures: a handed-over document and a sheet with a pen used to be, and both read as
// broken pixels on the painting, so the card's text says what happened instead.

import { t } from '../../i18n';
import type { Checkpoint, InspectionKind } from '../../game/types';
import { SceneImage } from './SceneImage';
import type { ArtName } from './pictures';

export interface SceneState {
  /** A check is running: the officer took your passport (or the box) away. */
  away: boolean;
  /** You still have the medicine. */
  medicine: boolean;
  /** A secondary inspection is open, and which kind; null otherwise. */
  inspection: InspectionKind | null;
}

/** Which picture each checkpoint shows, and where it looks. `taken` is the picture with your
 * passport or box gone, an edit of `art` at the same size. `supervisorFocus` keeps her face in
 * view while she asks the questions. `focus` keeps the officer's whole head in the phone's
 * 200 px band (about half the picture's height). */
const SPOTS: Record<Checkpoint, { art: ArtName; taken?: ArtName; focus: readonly [number, number]; supervisorFocus: readonly [number, number] }> = {
  passport: { art: 'booth', taken: 'boothaway', focus: [50, 26], supervisorFocus: [50, 22] },
  customs: { art: 'customs', taken: 'customsaway', focus: [50, 24], supervisorFocus: [50, 22] },
  interview: { art: 'interview', focus: [50, 50], supervisorFocus: [50, 20] },
};

/** Each counter picture with the supervisor painted in, an edit of it at the same size so the
 * focus points hold. boothaway has none, because a check (the wait screen) and an inspection card
 * are never on screen together. */
const WITH_SUPERVISOR: Partial<Record<ArtName, ArtName>> = {
  booth: 'boothsupervisor',
  customs: 'customssupervisor',
  customsaway: 'customsawaysupervisor',
  interview: 'interviewsupervisor',
};

/** Each supervisor picture again with your suitcase open on the counter, an edit of it at the
 * same size, for a bag search. This picture and SEARCH_FOCUS take the place of `art` and
 * `focus` in SPOTS while a bag search is open. */
const WITH_SUITCASE: Partial<Record<ArtName, ArtName>> = {
  boothsupervisor: 'boothsearch',
  customssupervisor: 'customssearch',
  customsawaysupervisor: 'customsawaysearch',
  interviewsupervisor: 'interviewsearch',
};

/** Where a bag search looks: the open suitcase, with the officer above it, in the phone's band. */
const SEARCH_FOCUS: Record<Checkpoint, readonly [number, number]> = {
  passport: [50, 75],
  customs: [50, 75],
  interview: [50, 50],
};

/** The counter without your passport or box while a check has it, and at customs also once
 * the box is confiscated; with the supervisor in it while an inspection is open, and your
 * suitcase open too on a bag search. */
function counterArt(checkpoint: Checkpoint, s: SceneState): ArtName {
  const at = SPOTS[checkpoint];
  const gone = s.away || (checkpoint === 'customs' && !s.medicine);
  const art = gone && at.taken ? at.taken : at.art;
  const withHer = (s.inspection && WITH_SUPERVISOR[art]) || art;
  return (s.inspection === 'search' && WITH_SUITCASE[withHer]) || withHer;
}

/**
 * Fills the run's scene box. The box is 200 px tall on a phone and wider than the picture,
 * so it shows a band around `focus` (officer and counter) and a crowded card shrinks it further.
 */
export function CheckpointScene({ checkpoint, state: s }: { checkpoint: Checkpoint; state: SceneState }) {
  const at = SPOTS[checkpoint];
  const focus = s.inspection === 'search' ? SEARCH_FOCUS[checkpoint] : s.inspection ? at.supervisorFocus : at.focus;
  return <SceneImage art={counterArt(checkpoint, s)} label={t(`scene.${checkpoint}`)} scene={checkpoint} className="checkpoint-art" focus={focus} />;
}
