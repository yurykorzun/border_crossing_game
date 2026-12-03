// The generated pictures behind every scene (public/art/, made from tools/art/scenes.json).
// A picture covers its box like `object-fit: cover`, and `focus` says which point of it stays
// in view when the box crops it. The frame inside the box is the picture's own size and shape,
// so an SVG layer drawn over it (`layer`, in the layer's own grid) lands on the same spot of the
// picture whatever the crop: the counter scenes draw what changes after you act this way.

import type { CSSProperties, ReactNode } from 'react';
import { ART, artSrc } from './pictures';
import type { ArtName } from './pictures';

export function SceneImage({ art, label, scene, className = '', focus = [50, 50], layer, children }: {
  art: ArtName;
  /** The scene's name for screen readers; without one the picture is decoration (the queues). */
  label?: string;
  /** data-scene, for tests and the transcript. */
  scene?: string;
  className?: string;
  /** The point of the picture kept in view, in percent from the left and the top. */
  focus?: readonly [number, number];
  /** The grid the SVG layer is drawn in; it is stretched over the whole picture. */
  layer?: readonly [number, number];
  children?: ReactNode;
}) {
  const [w, h] = ART[art];
  const style = { '--ar': w / h, '--fx': `${focus[0]}%`, '--fy': `${focus[1]}%` } as CSSProperties;
  return (
    <div
      className={`art scene-image ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-scene={scene}
      style={style}
    >
      <div className="scene-frame">
        <img src={artSrc(art)} width={w} height={h} alt="" decoding="async" draggable={false} />
        {layer && (
          <svg className="art-layer pixel" viewBox={`0 0 ${layer[0]} ${layer[1]}`} preserveAspectRatio="none" shapeRendering="crispEdges">
            {children}
          </svg>
        )}
      </div>
    </div>
  );
}
