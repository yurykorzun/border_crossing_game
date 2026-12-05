import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newRun } from '../src/game/engine';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import type { RunState } from '../src/game/types';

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
  });
}
