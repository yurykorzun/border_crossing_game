// The run's counter view, one generated picture per checkpoint (SceneImage): the clerk
// behind the glass, the customs table with your box and bag, the interview room. During a
// check the booth and customs pictures switch to an edit of the same picture with your
// passport or your box taken off the counter, and customs keeps that one once the box is
// confiscated, because a layer cannot erase what the picture paints. A secondary inspection
// switches to an edit with the supervisor painted in, holding your file, because a sprite
// next to the painted officer read as a glitch, not a person. What else changes after you
// act is drawn over the picture as an SVG layer on an 80x88 grid (the picture's shape,
// 9 px a cell): a document you handed over lies on the officer's side, a sheet and a
// moving pen while a fact goes on file, and a bag search opens the suitcase.

import { t } from '../../i18n';
import type { Checkpoint, InspectionKind } from '../../game/types';
import { SceneImage } from './SceneImage';
import type { ArtName } from './pictures';
import { Pixels } from './pixels';

export interface SceneState {
  /** A document was handed over at this checkpoint. */
  handedOver: boolean;
  /** A fact just went on file: the officer is writing. */
  writing: boolean;
  /** A check is running: the officer took your passport (or the box) away. */
  away: boolean;
  /** You still have the medicine. */
  medicine: boolean;
  /** A secondary inspection is open, and which kind; null otherwise. */
  inspection: InspectionKind | null;
}

// A folded sheet of paper with lines of writing: the document you handed over.
const DOCUMENT = [
  'ppppppp',
  'pkkkkpp',
  'ppppppp',
  'pkkkppp',
  'ppppppp',
];

/** The bag search: your suitcase open, lid up, clothes spilling out, its top left corner at x, y. */
function OpenSuitcase({ x, y }: { x: number; y: number }) {
  return (
    <g data-name="open suitcase" transform={`translate(${x} ${y})`}>
      <rect className="art-bag-open" x="1" y="0" width="10" height="6" />
      <rect className="art-bag-lining" x="2" y="1" width="8" height="4" />
      <rect className="art-bag-open" x="0" y="6" width="12" height="5" />
      <rect className="art-bag-lining" x="1" y="6" width="10" height="2" />
      <rect className="art-paper" x="2" y="5" width="4" height="2" />
      <rect className="art-paper-shade" x="6" y="6" width="3" height="1" />
      <rect className="art-paper" x="12" y="10" width="3" height="1" />
    </g>
  );
}

/** A sheet and a moving pen: a fact going on file. */
function Writing({ x, y }: { x: number; y: number }) {
  return (
    <g className="scene-writing" data-writing>
      <rect className="art-paper" x={x} y={y} width="6" height="3" />
      <rect className="art-ink" x={x + 1} y={y + 1} width="3" height="1" />
      <g className="scene-pen"><rect className="art-ink" x={x + 4} y={y - 2} width="1" height="3" /></g>
    </g>
  );
}

/** Your document on the officer's side; it slides there from yours unless motion is reduced.
 * It is drawn in the picture's lamplit paper colour, because the card's bright paper read as a
 * white block, a glitch, on the dark painting. */
function HandedOver({ x, y }: { x: number; y: number }) {
  return (
    <g className="scene-doc" data-doc>
      <Pixels rows={DOCUMENT} palette={{ p: 'art-doc-paper', k: 'art-doc-ink' }} x={x} y={y} />
    </g>
  );
}

type Spot = readonly [number, number];

/** Where each layer goes on each picture, in grid cells from its top left. `taken` is the
 * picture with your passport or box gone, an edit of `art` at the same size so the spots hold.
 * `supervisorFocus` keeps her face in view while she asks the questions; a bag search keeps
 * `focus`, because a phone's band cannot hold her face and the open suitcase at once.
 * `focus` keeps the officer's whole head in the phone's 200 px band (about half the picture's
 * height), so the document and the sheet sit high enough to stay in that band, and on the left,
 * clear of the time budget label on the band's lower right: in the clerk's hands at the booth,
 * in the inspector's hand and on his back table at customs. */
const SPOTS: Record<Checkpoint, { art: ArtName; taken?: ArtName; focus: readonly [number, number]; supervisorFocus: readonly [number, number]; doc: Spot; writing: Spot; suitcase: Spot }> = {
  passport: { art: 'booth', taken: 'boothaway', focus: [50, 26], supervisorFocus: [50, 22], doc: [28, 49], writing: [18, 50], suitcase: [3, 49] },
  customs: { art: 'customs', taken: 'customsaway', focus: [50, 24], supervisorFocus: [50, 22], doc: [26, 37], writing: [7, 33], suitcase: [3, 58] },
  interview: { art: 'interview', focus: [50, 50], supervisorFocus: [50, 20], doc: [18, 60], writing: [49, 56], suitcase: [56, 50] },
};

/** Each counter picture with the supervisor painted in, an edit of it at the same size so the
 * spots hold. boothaway has none, because a check (the wait screen) and an inspection card
 * are never on screen together. */
const WITH_SUPERVISOR: Partial<Record<ArtName, ArtName>> = {
  booth: 'boothsupervisor',
  customs: 'customssupervisor',
  customsaway: 'customsawaysupervisor',
  interview: 'interviewsupervisor',
};

/** The counter without your passport or box while a check has it, and at customs also once
 * the box is confiscated; with the supervisor in it while an inspection is open. */
function counterArt(checkpoint: Checkpoint, s: SceneState): ArtName {
  const at = SPOTS[checkpoint];
  const gone = s.away || (checkpoint === 'customs' && !s.medicine);
  const art = gone && at.taken ? at.taken : at.art;
  return (s.inspection && WITH_SUPERVISOR[art]) || art;
}

/**
 * Fills the run's scene box. The box is 200 px tall on a phone and wider than the picture,
 * so it shows a band around `focus` (officer and counter) and a crowded card shrinks it further.
 */
export function CheckpointScene({ checkpoint, state: s }: { checkpoint: Checkpoint; state: SceneState }) {
  const at = SPOTS[checkpoint];
  const focus = s.inspection && s.inspection !== 'search' ? at.supervisorFocus : at.focus;
  return (
    <SceneImage art={counterArt(checkpoint, s)} label={t(`scene.${checkpoint}`)} scene={checkpoint} className="checkpoint-art" focus={focus} layer={[80, 88]}>
      {s.inspection === 'search' && <OpenSuitcase x={at.suitcase[0]} y={at.suitcase[1]} />}
      {s.writing && <Writing x={at.writing[0]} y={at.writing[1]} />}
      {s.handedOver && <HandedOver x={at.doc[0]} y={at.doc[1]} />}
    </SceneImage>
  );
}
