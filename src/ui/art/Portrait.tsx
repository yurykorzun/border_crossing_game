// Passport-style portraits: a painted head and shoulders picture of each traveler, made with
// the scenes (public/art/, tools/art/scenes.json), so they match the painted counters.

import { t } from '../../i18n';
import type { CharacterId } from '../../game/types';
import { ART, artSrc } from './pictures';
import type { ArtName } from './pictures';

const PICTURE = { lena: 'portraitlena', mark: 'portraitmark' } as const satisfies Record<CharacterId, ArtName>;

export function Portrait({ id, className = '' }: { id: CharacterId; className?: string }) {
  const art = PICTURE[id];
  const [w, h] = ART[art];
  const label = t('ui.portraitOf', { name: t(`char.${id}.name`) });
  return (
    <img
      className={`art portrait-art ${className}`}
      src={artSrc(art)}
      width={w}
      height={h}
      role="img"
      alt={label}
      aria-label={label}
      data-portrait={id}
      decoding="async"
      draggable={false}
    />
  );
}
