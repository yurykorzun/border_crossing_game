// The queue scenes, one generated picture per checkpoint (SceneImage), decoration under
// the beat you read. The passport queue (QueueScene): travelers between rope posts and the
// row of booths; the one booth light that changes, red until "Next.", then green, is drawn
// over the lit booth in the picture.

import { SceneImage } from './SceneImage';

export type BoothLight = 'red' | 'green';

const FOCUS = [50, 62] as const;

export function QueueScene({ light }: { light: BoothLight }) {
  return (
    <SceneImage art="queue" className="queue-art" focus={FOCUS} layer={[108, 102]}>
      <g className={`booth-light ${light === 'green' ? 'go' : ''}`} data-light={light}>
        <rect x="74" y="40" width="4" height="3" />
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
