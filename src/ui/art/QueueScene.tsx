// The queue scenes, one generated picture per checkpoint (SceneImage), decoration under
// the beat you read. The passport queue (QueueScene): travelers between rope posts and the
// row of booths; the one booth light that changes, amber until "Next.", then green, is a soft
// glow drawn over the painted lamp of the lit booth.

import { useId } from 'react';
import { SceneImage } from './SceneImage';

export type BoothLight = 'red' | 'green';

const FOCUS = [50, 62] as const;

/** The painted booth lamp's centre on the 108x102 layer grid (10 px a cell of the picture). */
const LAMP = [74, 40.5] as const;

export function QueueScene({ light }: { light: BoothLight }) {
  const glow = useId();
  return (
    <SceneImage art="queue" className="queue-art" focus={FOCUS} layer={[108, 102]}>
      <g className={`booth-light ${light === 'green' ? 'go' : ''}`} data-light={light}>
        <defs>
          <radialGradient id={glow}>
            <stop offset="0" stopOpacity="0.85" />
            <stop offset="0.35" stopOpacity="0.5" />
            <stop offset="1" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={LAMP[0]} cy={LAMP[1]} r="6" fill={`url(#${glow})`} />
      </g>
    </SceneImage>
  );
}

/** The customs queue (queue 2): travelers with suitcases at the steel table, an officer opening a bag. */
export function CustomsQueueScene() {
  return <SceneImage art="customsqueue" className="queue-art" focus={FOCUS} />;
}

/** The interview queue (queue 3): a corridor with a bench, a door with light under it. */
export function InterviewQueueScene() {
  return <SceneImage art="interviewqueue" className="queue-art" focus={FOCUS} />;
}
