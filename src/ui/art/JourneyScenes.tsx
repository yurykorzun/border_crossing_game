// The scenes around the run: the border post on the traveler screen, the desk you
// pack at, the road to the border on Before you cross, and the ending (the hospital ward when you get home, or the plane window when
// you make the flight in Departure, the night bus when you arrive too late, the empty stop
// if the bus left without you, or the border post again if you turned back). Each is a
// generated picture (SceneImage) that covers its box; `focus` keeps the part that matters
// in view when a short box crops it.

import { t } from '../../i18n';
import { SceneImage } from './SceneImage';

/** Setup 1, and the turned-back ending: the border post in snow. `closed` is night, the barrier down, the car gone. */
export function BorderPost({ closed = false }: { closed?: boolean }) {
  return (
    <SceneImage art={closed ? 'turnedback' : 'traveler'} label={t(closed ? 'scene.turnedBack' : 'scene.traveler')}
      scene={closed ? 'turnedBack' : 'traveler'} className="journey-art" focus={[50, 75]} />
  );
}

/** Setup 2: a desk with a stack of papers, a passport and a mug by a snowy window. */
export function Desk() {
  return <SceneImage art="preparation" label={t('scene.preparation')} scene="preparation" className="journey-art" focus={[50, 60]} />;
}

/** Setup, Before you cross: the road to the border at dawn through the bus windscreen. */
export function RoadToBorder() {
  return <SceneImage art="begin" label={t('scene.begin')} scene="begin" className="journey-art" focus={[50, 55]} />;
}

/** The missed-bus ending: the empty stop at night, the medicine box left on the bench when you kept it. */
export function EmptyStop({ medicine }: { medicine: boolean }) {
  return (
    <SceneImage art={medicine ? 'stop' : 'stopempty'} label={t(medicine ? 'scene.emptyStop' : 'scene.emptyStopEmpty')}
      scene="emptyStop" className="journey-art" focus={[50, 60]} />
  );
}

/**
 * The ending after admission: your hand on the medicine box on a night bus (or empty hands),
 * the hospital through a rainy window. Departure's way out to the airport shows the same bus.
 */
export function NightBus({ medicine }: { medicine: boolean }) {
  return (
    <SceneImage art={medicine ? 'bus' : 'busempty'} label={t(medicine ? 'scene.bus' : 'scene.busEmpty')}
      scene="bus" className="journey-art" focus={[50, 60]} />
  );
}

/** The ending at the hospital (Home in time, Home at a cost): your father asleep in the ward at night, a chair pulled up beside him. */
export function Ward() {
  return <SceneImage art="ward" label={t('scene.ward')} scene="ward" className="journey-art" focus={[50, 55]} />;
}

/** The ending when you make the flight (Departure's Made the flight): a plane window at night over a town. */
export function PlaneWindow() {
  return <SceneImage art="plane" label={t('scene.plane')} scene="plane" className="journey-art" focus={[50, 50]} />;
}
