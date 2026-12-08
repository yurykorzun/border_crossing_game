// The destination step's map of Veyra: one painted picture (public/art/map.webp, made from
// tools/art/scenes.json) with the industrial north at the top, the capital in the middle and
// the southern border province at the bottom. Nothing is drawn over it, because flat shapes on
// the paintings read as glitches (PRs 106 and 107); the region cards under it are the choice.

import { t } from '../../i18n';
import { ART, artSrc } from './pictures';

export function RegionMap() {
  const [w, h] = ART.map;
  return (
    <div className="region-map" data-scene="map">
      <img src={artSrc('map')} width={w} height={h} alt={t('scene.map')} decoding="async" draggable={false} />
    </div>
  );
}
