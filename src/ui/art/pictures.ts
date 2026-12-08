// The generated pictures in public/art/ (made from tools/art/scenes.json) and their sizes in
// pixels, so the page keeps their space before they load. tools/art/scenes.test.ts checks the
// sizes against the files.

export const ART = {
  traveler: [1080, 371],
  turnedback: [1080, 371],
  preparation: [1080, 270],
  begin: [1080, 270],
  booth: [720, 795],
  boothaway: [720, 795],
  customs: [720, 795],
  customsaway: [720, 795],
  interview: [720, 795],
  boothsupervisor: [720, 795],
  customssupervisor: [720, 795],
  customsawaysupervisor: [720, 795],
  interviewsupervisor: [720, 795],
  boothsearch: [720, 795],
  customssearch: [720, 795],
  customsawaysearch: [720, 795],
  interviewsearch: [720, 795],
  queue: [1080, 1018],
  customsqueue: [1080, 1018],
  interviewqueue: [1080, 1018],
  stop: [1080, 513],
  stopempty: [1080, 513],
  bus: [1080, 513],
  busempty: [1080, 513],
  ward: [1080, 513],
  plane: [1080, 513],
  portraitlena: [240, 288],
  portraitmark: [240, 288],
  map: [1080, 540],
} as const satisfies Record<string, readonly [number, number]>;

export type ArtName = keyof typeof ART;

/** Same origin, under the build's base (/border_crossing_game/ on GitHub Pages). */
export const artSrc = (art: ArtName) => `${import.meta.env.BASE_URL}art/${art}.webp`;
