// Drives the built game to each named screen and saves a PNG of it, so a change to a screen
// can be shown before and after. `npm run screens -- [--lang en|ru|all] [--size phone|laptop|wide|all]`
// writes .agent/screens/<lang>-<size>/<name>.png (.agent/ is git-ignored), and exits 1
// naming the screen when one cannot be reached. With no flags it takes every language and size.
//
// It builds the game and serves it with `vite preview`, as the e2e tests do. The screens a
// first-answer walk never reaches (the desks after the passport, the supervisor's check, the
// sheets mid-run, the endings) open from a saved run through openSaved() in e2e/returning.ts.
// Each saved run is a bot's (src/game/bots.ts) replayed from its setup, so by then it holds
// a real file and story. The setup screens are walked by tapping, from a returning player's save.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { build, preview } from 'vite';
import { openSaved } from '../e2e/returning';
import { BOT_STYLES, PICKING_STYLES, WALK_SEEDS, playRun, setupFor } from '../src/game/bots';
import type { BotStyle } from '../src/game/bots';
import { inspectionReason, newRun, step } from '../src/game/engine';
import type { RunSetup } from '../src/game/engine';
import { SAMPLE_FILES } from '../src/game/carry';
import { walkSetups } from '../src/game/walk';
import { CHARACTERS, CHARACTER_IDS } from '../src/game/content/world';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import type { LevelId, RunState } from '../src/game/types';

const LANGS = ['en', 'ru'] as const;
type Lang = (typeof LANGS)[number];
const SIZES = { phone: [390, 844], laptop: [1440, 900], wide: [2560, 1300] } as const;
type Size = keyof typeof SIZES;
const BASE = '/border_crossing_game/';
const OUT = '.agent/screens';

/** Every screen this tool saves, in the order it reaches them. */
const SCREENS = [
  'title', 'settings',
  'departure-setup', 'record', 'documents', 'begin',
  'destination', 'briefing', 'arrival-documents',
  'queue', 'passport', 'customs', 'interview', 'supervisor-check',
  'story-sheet', 'evidence-sheet', 'scrutiny-sheet', 'ending-arrival',
  'departure-checkpoint', 'ending-departure',
] as const;
type ScreenName = (typeof SCREENS)[number];

/** `--name <value>`: one of `allowed`, or all of them for `all` or no flag. */
function pick<T extends string>(name: string, allowed: readonly T[]): T[] {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return [...allowed];
  const v = process.argv[i + 1];
  if (v === 'all') return [...allowed];
  if (!allowed.includes(v as T)) {
    console.error(`--${name} needs one of: ${allowed.join(', ')}, all`);
    process.exit(2);
  }
  return [v as T];
}

/** A screen that could not be reached: the tool stops there and names it. */
class Unreachable extends Error {
  constructor(readonly screen: ScreenName, why: string) {
    super(`${screen} could not be reached: ${why}`);
  }
}

// ---- Saved runs: the states a bot's run passes through ----

/**
 * Every state of one bot run, replayed from its setup: playRun() records the actions, and
 * step() plays them the same way again, so the states in between come back exactly.
 */
function replay(setup: RunSetup, style: BotStyle): RunState[] {
  const run = playRun(style, setup);
  const out = [newRun(setup)];
  for (const a of run.actions) out.push(step(out[out.length - 1], a));
  return out;
}

/** A card with its answers up: no officer line showing and no document list open. */
const onCard = (s: RunState, checkpoint: number) =>
  s.screen.kind === 'encounter' && !s.reaction && !s.documentList && !s.ending && s.checkpoint === checkpoint;

/** The ending card: the last officer line is dismissed, as a player's tap does. */
const atEnding = (states: RunState[]) => ({ ...states[states.length - 1], reaction: null });

const RUNS_TRIED = 60;

/**
 * The bot runs findRun() tries, in order. First the first RUNS_TRIED setups (setupFor()) with
 * the styles that play with a purpose, which is quick and finds the common screens. Then every
 * setup the walk plays (walkSetups(), each destination) with seeds 1..WALK_SEEDS and every
 * style, the random one too, because a rare screen such as the supervisor's announced check
 * on why you came back is met by only a few dozen of those runs (69 of 15,750 on 2026-12-08,
 * and in the first 60 setups by no style but random).
 */
function* candidates(level: LevelId): Generator<[RunSetup, BotStyle]> {
  for (let i = 0; i < RUNS_TRIED; i++) for (const style of PICKING_STYLES) yield [setupFor(i, level), style];
  const setups = walkSetups(level);
  for (let seed = 1; seed <= WALK_SEEDS; seed++)
    for (const setup of setups) for (const style of BOT_STYLES) yield [{ ...setup, seed }, style];
}

/** How many runs findRun() tries at most in `level`, for the message when none fits. */
const candidateCount = (level: LevelId) =>
  RUNS_TRIED * PICKING_STYLES.length + WALK_SEEDS * walkSetups(level).length * BOT_STYLES.length;

/** The first bot run in `level` whose states pass `wanted`, in candidates() order. */
function findRun(level: LevelId, wanted: (states: RunState[]) => boolean): RunState[] | undefined {
  for (const [setup, style] of candidates(level)) {
    const states = replay(setup, style);
    if (wanted(states)) return states;
  }
  return undefined;
}

/** A run that reached all three desks and ended other than by turning back. */
const fullRun = (states: RunState[]) =>
  [0, 1, 2].every((cp) => states.some((s) => onCard(s, cp))) && !!states[states.length - 1].ending && states[states.length - 1].ending !== 'turnedBack';

interface Runs {
  arrival: RunState[];
  supervisor: RunState;
  departure: RunState[];
}

function findRuns(): Runs {
  const arrival = findRun('arrival', fullRun);
  if (!arrival) throw new Unreachable('interview', `none of ${candidateCount('arrival')} Arrival bot runs reaches all three desks`);
  let supervisor: RunState | undefined;
  findRun('arrival', (states) => {
    supervisor = states.find((s) => s.screen.kind === 'inspection' && s.screen.id === 's_supervisor' && inspectionReason(s) === 'announced');
    return !!supervisor;
  });
  if (!supervisor) throw new Unreachable('supervisor-check', `none of ${candidateCount('arrival')} Arrival bot runs gets the supervisor's announced check`);
  const departure = findRun('departure', (states) => states.some((s) => onCard(s, 0)) && !!states[states.length - 1].ending);
  if (!departure) throw new Unreachable('departure-checkpoint', `none of ${candidateCount('departure')} Departure bot runs reaches its first desk`);
  return { arrival, supervisor, departure };
}

// ---- The browser ----

/** A save in this language: fresh, or with `extra` on top. */
const saveIn = (lang: Lang, extra: Partial<SaveData> = {}): SaveData => {
  const base = freshSave();
  return { ...base, ...extra, settings: { ...base.settings, locale: lang } };
};

async function writeSave(page: Page, data: SaveData) {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(data)] as const);
  await page.reload();
}

/** Fonts and pictures loaded, and a moment for the screen's own fade-in. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
  });
  await page.waitForTimeout(400);
}

class Shooter {
  constructor(private page: Page, private dir: string) {}

  /** Waits for `selector`, then saves the page as `<name>.png`. */
  async shot(name: ScreenName, selector: string) {
    try {
      await this.page.locator(selector).first().waitFor({ state: 'visible', timeout: 10_000 });
    } catch {
      throw new Unreachable(name, `${selector} did not show`);
    }
    await settle(this.page);
    await this.page.screenshot({ path: `${this.dir}/${name}.png`, fullPage: true });
  }

  /** A step on the way to a screen; a failure names the screen it was on the way to. */
  async tap(name: ScreenName, selector: string) {
    try {
      await this.page.locator(selector).first().click({ timeout: 10_000 });
    } catch {
      throw new Unreachable(name, `could not tap ${selector}`);
    }
  }
}

async function shootPair(browser: Browser, url: string, lang: Lang, size: Size, runs: Runs) {
  const [width, height] = SIZES[size];
  const dir = `${OUT}/${lang}-${size}`;
  mkdirSync(dir, { recursive: true });
  // The service worker would cache one build across runs of this tool, so it is blocked.
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', baseURL: url });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const s = new Shooter(page, dir);
  await page.goto('./');

  // The title and its Settings sheet, as a first-time player sees them.
  await writeSave(page, saveIn(lang));
  await s.shot('title', 'main.title-screen');
  await s.tap('settings', 'main.title-screen button.title-settings');
  await s.shot('settings', 'dialog.sheet[open]');

  // The setup steps, walked as a returning player who finished Arrival as Lena: Departure's
  // traveler screen, then Lena's file, packing and Before you cross.
  await writeSave(page, saveIn(lang, { endingsSeen: ['tooLate'], levelsFinished: ['arrival'], file: SAMPLE_FILES.lena }));
  await s.tap('departure-setup', 'main.title-screen button.primary');
  await s.tap('departure-setup', 'main.level-step button.level[data-level="departure"]');
  await s.shot('departure-setup', 'main.traveler-step');
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await s.tap('record', 'main.traveler-step .controls button.primary');
  await s.shot('record', 'main.record-step');
  await s.tap('documents', 'main.record-step button.record-continue');
  const docs = page.locator('main.documents-step .doc');
  for (let i = 0; i < CHARACTERS.lena.evidenceSlots; i++) await docs.nth(i).click();
  await s.shot('documents', 'main.documents-step');
  await s.tap('begin', 'main.documents-step .controls button.primary');
  await s.shot('begin', 'main.begin-step');

  // Arrival's setup from the same save: the destination step with Orvek picked, its briefing,
  // and packing with Orvek's rules in one line and its device declaration on the list.
  await writeSave(page, saveIn(lang, { endingsSeen: ['tooLate'], levelsFinished: ['arrival'], file: SAMPLE_FILES.lena }));
  await s.tap('destination', 'main.title-screen button.primary');
  await s.tap('destination', 'main.level-step button.level[data-level="arrival"]');
  await s.tap('destination', 'main.destination-step button.region[data-destination="north"]');
  await s.shot('destination', 'main.destination-step');
  await s.tap('briefing', 'main.destination-step .controls button.primary');
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await s.tap('briefing', 'main.traveler-step .controls button.primary');
  await s.shot('briefing', 'main.briefing-step');
  await s.tap('arrival-documents', 'main.briefing-step .controls button.primary');
  await s.shot('arrival-documents', 'main.documents-step');

  // Arrival, from a bot's run saved at each point: the queue, each desk's first card, the
  // supervisor's check, the sheets at the interview desk, then the ending.
  const arrival = runs.arrival;
  const open = (run: RunState) => openSaved(page, saveIn(lang, { endingsSeen: ['tooLate'], run }));
  await open(arrival[0]);
  await s.shot('queue', 'main.run .queue-beat');
  const desks: [ScreenName, number][] = [['passport', 0], ['customs', 1], ['interview', 2]];
  for (const [name, cp] of desks) {
    await open(arrival.find((st) => onCard(st, cp))!);
    await s.shot(name, 'main.run .panel.ask');
  }
  await open(runs.supervisor);
  await s.shot('supervisor-check', 'main.run .panel.ask.inspection');
  await open(arrival.find((st) => onCard(st, 2))!);
  const sheets: [ScreenName, string][] = [
    ['story-sheet', 'main.run nav.tools button >> nth=0'],
    ['evidence-sheet', 'main.run nav.tools button >> nth=1'],
    ['scrutiny-sheet', 'main.run button.scrutiny'],
  ];
  for (const [name, button] of sheets) {
    await s.tap(name, button);
    await s.shot(name, 'dialog.sheet[open]');
    await page.keyboard.press('Escape');
    await page.locator('dialog.sheet[open]').waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {});
  }
  await open(atEnding(arrival));
  await s.shot('ending-arrival', '.ending-card');

  // Departure, from a bot's run: its first desk and its ending.
  await open(runs.departure.find((st) => onCard(st, 0))!);
  await s.shot('departure-checkpoint', 'main.run .panel.ask');
  await open(atEnding(runs.departure));
  await s.shot('ending-departure', '.ending-card');

  await context.close();
  if (errors.length) console.warn(`${lang}-${size}: page errors:\n  ${errors.join('\n  ')}`);
}

const langs = pick('lang', LANGS);
const sizes = pick('size', Object.keys(SIZES) as Size[]);

const runs = (() => {
  try {
    return findRuns();
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
})();

await build({ logLevel: 'warn' });
const server = await preview({ base: BASE, logLevel: 'warn', preview: { port: 4183, strictPort: false } });
const url = server.resolvedUrls?.local[0];
if (!url) {
  console.error('vite preview gave no local url');
  process.exit(1);
}
const browser = await chromium.launch({ args: ['--mute-audio'] });
let failed = false;
try {
  for (const lang of langs) {
    for (const size of sizes) {
      try {
        await shootPair(browser, url, lang, size, runs);
      } catch (err) {
        throw new Error(`${lang}-${size}: ${err instanceof Error ? err.message : err}`, { cause: err });
      }
      console.log(`${lang}-${size}: ${SCREENS.length} screens in ${OUT}/${lang}-${size}`);
    }
  }
} catch (err) {
  failed = true;
  console.error(err instanceof Error ? err.message : err);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
