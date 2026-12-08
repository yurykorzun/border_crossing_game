import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newRun, step } from '../src/game/engine';
import { tryStep } from '../src/game/play';
import { PICKING_STYLES, playRun, setupFor } from '../src/game/bots';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import type { LevelId, RunState } from '../src/game/types';
import { continueTraveler, pickDestination } from './returning';

// Laptop and wide screens (border_crossing_game-9xq.2, src/index.css "Laptop and wide screens"):
// at 1024 px and up the title keeps every button on screen over the landscape menu picture
// (public/art/menu-wide.webp), a run screen goes two columns with the scene on the left and the
// answers on the right, main text is at least 18 px and the page never scrolls sideways. The
// phone layout below 1024 px is the rest of the suite's, at 390x844.

const SIZES = [
  { name: 'laptop', width: 1440, height: 900 },
  { name: 'wide', width: 2560, height: 1300 },
] as const;

/** A desk card with its answers up, at customs. */
const deskRun = (): RunState => ({
  ...newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 }),
  time: 6, checkpoint: 1, screen: { kind: 'encounter', id: 'c_cash' }, reaction: null, slot: 1,
});

async function open(page: Page, data: SaveData) {
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(data)] as const);
  await page.reload();
}

/** Main text size, and how far the page scrolls sideways. */
const pageFacts = (page: Page) => page.evaluate(() => ({
  body: parseFloat(getComputedStyle(document.body).fontSize),
  main: parseFloat(getComputedStyle(document.querySelector('.shell > main')!).fontSize),
  sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));

/**
 * The ending `npm run screens` captures for `level` (tools/screens.ts findRuns): the first bot run
 * over setups and picking styles that, for Arrival, reaches all three desks and is not turned
 * back, and for Departure, reaches its first desk and ends.
 */
function screensEnding(level: LevelId): RunState {
  for (let i = 0; i < 60; i++) {
    for (const style of PICKING_STYLES) {
      const setup = setupFor(i, level);
      const states = [newRun(setup)];
      for (const a of playRun(style, setup).actions) states.push(step(states[states.length - 1], a));
      const last = states[states.length - 1];
      const desk = (cp: number) => states.some((s) => s.screen.kind === 'encounter' && !s.reaction && !s.documentList && !s.ending && s.checkpoint === cp);
      const wanted = level === 'arrival' ? [0, 1, 2].every(desk) && !!last.ending && last.ending !== 'turnedBack' : desk(0) && !!last.ending;
      if (wanted) return last;
    }
  }
  throw new Error(`no ${level} bot run reaches an ending`);
}

/** Opens a finished run on its ending card, the last officer line read. */
async function openEnding(page: Page, run: RunState) {
  expect(run.ending).toBeTruthy();
  await open(page, { ...freshSave(), run: { ...run, reaction: null, changes: null } });
  await expect(page.locator('main.ending .ending-card')).toBeVisible();
}

/** Where the ending card and its buttons sit, and whether the ending scrolls. */
const endingFacts = (page: Page) => page.locator('main.ending').evaluate((el) => {
  const card = el.querySelector('.ending-card')!.getBoundingClientRect();
  const controls = el.querySelector('.controls')!.getBoundingClientRect();
  return {
    cardBottom: card.bottom,
    controlsTop: controls.top,
    controlsBottom: controls.bottom,
    mainBottom: el.getBoundingClientRect().bottom,
    overflows: el.scrollHeight > el.clientHeight + 2,
  };
});

for (const size of SIZES) {
  test.describe(`at ${size.width}x${size.height}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('the title keeps every button on screen over the landscape picture', async ({ page }) => {
      await open(page, freshSave());
      await expect(page.locator('main.title-screen h1')).toBeVisible();
      await page.locator('.menu-art').evaluate((img: HTMLImageElement) => img.decode());
      const m = await page.evaluate(() => {
        const img = document.querySelector<HTMLImageElement>('.menu-art')!;
        const inside = (el: Element) => {
          const b = el.getBoundingClientRect();
          return b.top >= 0 && b.left >= 0 && b.bottom <= window.innerHeight && b.right <= window.innerWidth && b.height > 0;
        };
        const main = document.querySelector('main.title-screen')!;
        return {
          src: new URL(img.currentSrc).pathname,
          natural: [img.naturalWidth, img.naturalHeight],
          rendering: getComputedStyle(img).imageRendering,
          buttons: [
            main.querySelector('button.begin'),
            main.querySelector('button.title-settings'),
            ...main.querySelectorAll('.menu-language button.language'),
          ].map((b) => ({ text: b?.textContent?.trim() ?? 'missing', inside: !!b && inside(b) })),
        };
      });
      expect(m.src).toMatch(/\/art\/menu-wide\.webp$/);
      expect(m.natural[0], 'naturalWidth over naturalHeight').toBeGreaterThan(m.natural[1]);
      expect(m.rendering, 'pixel art stays crisp when scaled').toBe('pixelated');
      expect(m.buttons).toHaveLength(4);
      for (const b of m.buttons) expect(b.inside, `"${b.text}" inside the viewport`).toBe(true);
      const f = await pageFacts(page);
      expect(f.body, 'body text').toBeGreaterThanOrEqual(18);
      expect(f.sideways, 'horizontal page scroll').toBe(0);
    });

    test('a run screen puts the scene and the answers side by side', async ({ page }) => {
      await open(page, { ...freshSave(), run: deskRun() });
      await page.locator('.title-screen button.resume').click();
      await expect(page.locator('main.run .controls button.choice').first()).toBeVisible();
      const r = await page.evaluate(() => {
        const box = (sel: string) => {
          const b = document.querySelector(sel)!.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width };
        };
        return {
          main: box('main.run'),
          scene: box('main.run > .scene'),
          answers: box('main.run > .controls'),
          question: parseFloat(getComputedStyle(document.querySelector('main.run .question')!).fontSize),
          choice: parseFloat(getComputedStyle(document.querySelector('main.run .choice-label')!).fontSize),
        };
      });
      expect(r.answers.left, "answers' left edge right of the scene's right edge").toBeGreaterThan(r.scene.right);
      // Side by side, not one under the other: the answers start above the scene's foot.
      expect(r.answers.top, 'answers beside the scene').toBeLessThan(r.scene.bottom);
      if (size.width === 1440) expect(r.main.width, 'main column width').toBeGreaterThanOrEqual(900);
      const f = await pageFacts(page);
      expect(f.body, 'body text').toBeGreaterThanOrEqual(18);
      expect(f.main, 'run text').toBeGreaterThanOrEqual(18);
      expect(r.question, 'question').toBeGreaterThanOrEqual(18);
      expect(r.choice, 'answer label').toBeGreaterThanOrEqual(18);
      expect(f.sideways, 'horizontal page scroll').toBe(0);
    });

    // The ending's buttons follow the card when it fits the window, so on a wide screen they sit
    // right under it instead of at the window's foot (border_crossing_game-k5c). When the card
    // runs past the window, as on a laptop, they stay pinned at the bottom with the more-below hint.
    if (size.width === 2560) {
      for (const level of ['arrival', 'departure'] as const) {
        test(`the ${level} ending's buttons sit right under the card`, async ({ page }) => {
          await openEnding(page, screensEnding(level));
          const m = await endingFacts(page);
          expect(m.overflows, 'the ending fits a 2560x1300 window').toBe(false);
          const gap = m.controlsTop - m.cardBottom;
          expect(gap, 'buttons under the card').toBeGreaterThanOrEqual(0);
          expect(gap, 'buttons right under the card').toBeLessThanOrEqual(48);
          await expect(page.locator('main.ending .controls .more-below')).toHaveCount(0);
        });
      }
    }

    test('a long ending keeps its buttons pinned at the foot with the more-below hint', async ({ page }) => {
      // An honest Arrival run: its ending has the later beats, so it runs past the laptop window.
      // The 960 px column fits it on 2560x1300 (x2z), so there it is read at large text.
      const setup = setupFor(0);
      let run = newRun(setup);
      for (const a of playRun('honest', setup).actions) run = tryStep(run, a).state;
      await openEnding(page, run);
      if (size.width === 2560) await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
      const m = await endingFacts(page);
      expect(m.overflows, 'the long ending scrolls').toBe(true);
      expect(Math.abs(m.controlsBottom - m.mainBottom), 'buttons pinned at the foot of the window').toBeLessThanOrEqual(1);
      expect(m.cardBottom, 'the card runs on under the buttons').toBeGreaterThan(m.controlsTop);
      await expect(page.locator('main.ending .controls .more-below')).toBeVisible();
    });
  });
}

// Setup and ending column (border_crossing_game-x2z): 720 px on a laptop, at least 880 px from
// 1920 px wide, because 720 px looked like a small strip on a big screen. The picture strips grow
// with the column, so each keeps the height-to-width ratio it has in the 720 px column.
const COLUMN_SIZES = [
  { width: 1280, height: 800, wide: false },
  { width: 1440, height: 900, wide: false },
  { width: 1920, height: 1080, wide: true },
  { width: 2560, height: 1300, wide: true },
] as const;

for (const size of COLUMN_SIZES) {
  test.describe(`at ${size.width}x${size.height}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: false });

    test(`the setup and ending column is ${size.wide ? 'at least 880 px' : '720 px'} and its pictures scale with it`, async ({ page }) => {
      /** The screen's width and its picture strip, with the strip's height in the 720 px column (src/index.css). */
      const measure = (screen: string, strip: string, heightAt720: number) => page.evaluate(([screen, strip, heightAt720]) => {
        const main = document.querySelector(screen)!.getBoundingClientRect();
        const art = document.querySelector(`${screen} ${strip}`)!.getBoundingClientRect();
        return { screen, column: main.width, artWidth: art.width, artHeight: art.height, heightAt720 };
      }, [screen, strip, heightAt720] as const);

      await open(page, { ...freshSave(), endingsSeen: ['tooLate'], levelsFinished: [] });
      await page.locator('.title-screen button.primary').click();
      await pickDestination(page, 'capital');
      await expect(page.locator('main.traveler-step')).toBeVisible();
      const shots = [await measure('main.traveler-step', '.traveler-scene', 120)];
      await page.getByRole('radio').first().click();
      await continueTraveler(page);
      await expect(page.locator('main.documents-step')).toBeVisible();
      shots.push(await measure('main.documents-step', '.pack-scene', 90));
      await openEnding(page, screensEnding('arrival'));
      shots.push(await measure('main.ending', '.ending-scene', 104));

      for (const s of shots) {
        if (size.wide) expect(s.column, `${s.screen} column`).toBeGreaterThanOrEqual(880);
        else expect(s.column, `${s.screen} column`).toBe(720);
        // The ending's picture sits inside the card's padding, so it is up to 40 px narrower.
        expect(s.artWidth, `${s.screen} picture spans the column`).toBeGreaterThanOrEqual(s.column - 40);
        expect(s.artHeight, `${s.screen} picture height`).toBeGreaterThanOrEqual(Math.floor((s.heightAt720 * s.column) / 720));
      }
      expect((await pageFacts(page)).sideways, 'horizontal page scroll').toBe(0);
    });
  });
}
