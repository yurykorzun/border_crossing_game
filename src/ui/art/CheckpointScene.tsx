// The run's counter view, one generated picture per checkpoint (SceneImage): the clerk
// behind the glass, the customs table with your box and bag, the interview room. What
// changes after you act is drawn over the picture as an SVG layer on an 80x88 grid (the
// picture's shape, 9 px a cell): your passport or medicine box lies on the counter until a
// check takes it away, a document you handed over lies on the officer's side,
// a sheet and a moving pen while a fact goes on file, the supervisor comes in with your
// file for a secondary inspection, and a bag search opens the suitcase.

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

// Your passport lying on the counter: red cover, amber emblem.
const PASSPORT = [
  'rrrrrrr',
  'rrryrrr',
  'rryyyrr',
  'rrrrrrr',
  'rryyyrr',
];

// The medicine box: a pale carton with a green band.
const BOX = [
  'wwwwwww',
  'wgggggw',
  'wwwwwww',
  'wwwwwww',
  'wwwwwww',
];

// A folded sheet of paper with lines of writing: the document you handed over.
const DOCUMENT = [
  'ppppppp',
  'pkkkkpp',
  'ppppppp',
  'pkkkppp',
  'ppppppp',
];

// The supervisor standing, your file under her arm (p). o: uniform, a: amber badge.
const SUPERVISOR = [
  '..oooo..',
  '.oooooo.',
  '..oooo..',
  '..oooo..',
  '..oooo..',
  '...oo...',
  '.oooooo.',
  'oooooooo',
  'oaoooppp',
  'oooooppp',
  'oooooppp',
  'oooooooo',
  'oooooooo',
  '.oooooo.',
  '.oo..oo.',
  '.oo..oo.',
  '.oo..oo.',
  '.oo..oo.',
];

/** A secondary inspection: the supervisor comes in with your file. */
function Supervisor({ x, y }: { x: number; y: number }) {
  return (
    <g data-name="supervisor">
      <Pixels rows={SUPERVISOR} palette={{ o: 'art-officer', a: 'art-amber', p: 'art-paper' }} x={x} y={y} />
    </g>
  );
}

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

/** Your document on the officer's side; it slides there from yours unless motion is reduced. */
function HandedOver({ x, y }: { x: number; y: number }) {
  return (
    <g className="scene-doc" data-doc>
      <Pixels rows={DOCUMENT} palette={{ p: 'art-paper', k: 'art-ink' }} x={x} y={y} />
    </g>
  );
}

type Spot = readonly [number, number];

/** Where each layer goes on each picture, in grid cells from its top left. */
// `yours` is what lies on the counter until a check takes it away: the passport at the booth,
// the medicine box at customs (also gone once it is confiscated). The interview has neither.
const SPOTS: Record<Checkpoint, { art: ArtName; focus: readonly [number, number]; doc: Spot; writing: Spot; supervisor: Spot; suitcase: Spot; yours?: Spot }> = {
  passport: { art: 'booth', focus: [50, 42], doc: [34, 55], writing: [22, 55], supervisor: [69, 30], suitcase: [3, 49], yours: [46, 52] },
  customs: { art: 'customs', focus: [50, 75], doc: [19, 70], writing: [8, 66], supervisor: [40, 33], suitcase: [3, 58], yours: [26, 64] },
  interview: { art: 'interview', focus: [50, 50], doc: [18, 60], writing: [49, 56], supervisor: [65, 27], suitcase: [56, 50] },
};

/**
 * Fills the run's scene box. The box is 200 px tall on a phone and wider than the picture,
 * so it shows a band around `focus` (officer and counter) and a crowded card shrinks it further.
 */
export function CheckpointScene({ checkpoint, state: s }: { checkpoint: Checkpoint; state: SceneState }) {
  const at = SPOTS[checkpoint];
  return (
    <SceneImage art={at.art} label={t(`scene.${checkpoint}`)} scene={checkpoint} className="checkpoint-art" focus={at.focus} layer={[80, 88]}>
      {checkpoint === 'passport' && at.yours && !s.away && (
        <g data-name="your passport">
          <Pixels rows={PASSPORT} palette={{ r: 'art-passport', y: 'art-emblem' }} x={at.yours[0]} y={at.yours[1]} />
        </g>
      )}
      {checkpoint === 'customs' && at.yours && !s.away && s.medicine && (
        <g data-name="medicine box">
          <Pixels rows={BOX} palette={{ w: 'art-box', g: 'art-box-band' }} x={at.yours[0]} y={at.yours[1]} />
        </g>
      )}
      {s.inspection && <Supervisor x={at.supervisor[0]} y={at.supervisor[1]} />}
      {s.inspection === 'search' && <OpenSuitcase x={at.suitcase[0]} y={at.suitcase[1]} />}
      {s.writing && <Writing x={at.writing[0]} y={at.writing[1]} />}
      {s.handedOver && <HandedOver x={at.doc[0]} y={at.doc[1]} />}
    </SceneImage>
  );
}
