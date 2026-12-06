import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';
import { CHARACTERS, CHARACTER_IDS } from '../src/game/content/world';
import { openReturning, pickArrival } from './returning';

// The art (src/ui/art): icons are pixel art drawn in code, and the scenes and portraits are
// generated pictures served from this origin (public/art/), so nothing loads from elsewhere.

// JS gzip before the art pass was 87.4 kB (vite build, 2026-11-09) and the art was allowed 40 kB more,
// so the old limit was about 127.4 kB. Raised to 160 kB on 2026-12-03 (Yury's call) because the start
// menu, the language picker and the image scenes all add English code and only 0.5 kB was left.
// It only has to catch accidents, such as a library pulled in by mistake.
const JS_GZIP_BUDGET = 160 * 1024;

test('portraits on the traveler cards and in My story, the queue scene, and no request leaves the origin', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);

  // Each traveler card has its own passport photo, named for screen readers.
  const cards = page.getByRole('radio');
  await expect(cards).toHaveCount(CHARACTER_IDS.length);
  for (const [i, id] of CHARACTER_IDS.entries()) {
    const portrait = cards.nth(i).locator(`img.portrait-art[data-portrait="${id}"]`);
    await expect(portrait).toBeVisible();
    await expect(portrait).toHaveAttribute('aria-label', `Passport photo of ${en[`char.${id}.name`]}`);
  }

  await cards.first().click();
  await page.locator('.traveler-step .controls button.primary').click();
  const docs = page.locator('.documents-step .doc');
  for (let i = 0; i < CHARACTERS[CHARACTER_IDS[0]].evidenceSlots; i++) await docs.nth(i).click();
  await page.locator('.documents-step .controls button.primary').click();
  await page.locator('.begin-step .controls button.primary').click();

  // The passport queue is a picture with the booth light drawn over it.
  const scene = page.locator('main.run .scene .queue-art');
  await expect(scene).toBeVisible();
  await expect(scene.locator('img')).toHaveAttribute('src', /\/art\/queue\.webp$/);
  await expect(scene.locator('.booth-light')).toHaveCount(1);

  // My story shows the traveler's photo, small.
  await page.getByRole('button', { name: 'My story' }).click();
  await expect(page.getByRole('dialog').locator('img.portrait-art')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Walk up to the booth: the clerk behind the glass, in the booth picture.
  const button = page.locator('main.run .controls button.primary');
  while ((await button.innerText()).trim() !== 'Approach the booth') await button.click();
  await button.click();
  await expect(page.locator('main.run .officer .checkpoint-art img')).toHaveAttribute('src', /\/art\/booth\.webp$/);
  await expect(page.locator('main.run .officer .checkpoint-art')).toBeVisible();

  const origin = new URL(baseURL!).origin;
  const foreign = requests.filter((u) => !u.startsWith('data:') && new URL(u).origin !== origin);
  expect(foreign).toEqual([]);
  expect(errors).toEqual([]);
});

// The Russian text is a lazy chunk (src/i18n/index.ts), so it has its own budget and an
// English player never pays for it (border_crossing_game-cmb.6).
const RU_GZIP_BUDGET = 35 * 1024;

test(`English JS within ${Math.round(JS_GZIP_BUDGET / 1024)} kB gzip, the Russian chunk within ${RU_GZIP_BUDGET / 1024} kB`, () => {
  // playwright.config.ts builds into dist/ before the run.
  const dist = join(process.cwd(), 'dist');
  const gz = (f: string) => gzipSync(readFileSync(join(dist, 'assets', f))).length;
  // What an English player loads: the scripts index.html names, and the chunks they preload.
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const english = [...html.matchAll(/<(?:script|link)[^>]*\b(?:src|href)="[^"]*\/assets\/([^"/]+\.js)"/g)].map((m) => m[1]);
  expect(english.length).toBeGreaterThan(0);
  const js = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'));
  const ru = js.filter((f) => /^ru-[\w-]+\.js$/.test(f));
  expect(ru).toHaveLength(1);
  // Any other lazy chunk needs a budget of its own here.
  expect(js.filter((f) => !english.includes(f) && !ru.includes(f))).toEqual([]);
  expect(english.reduce((sum, f) => sum + gz(f), 0)).toBeLessThanOrEqual(JS_GZIP_BUDGET);
  expect(gz(ru[0])).toBeLessThanOrEqual(RU_GZIP_BUDGET);
});

test('an English run never asks for the Russian text, and ?lang=ru opens in Russian', async ({ page, context }) => {
  // Context requests include the service worker's precache, which must leave Russian out too.
  const requests: string[] = [];
  context.on('request', (r) => requests.push(r.url()));
  await page.goto('./');
  await expect(page.locator('.title-screen h1')).toHaveText(en['ui.title']);
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await page.locator('.title-screen button.primary').click();
  await expect(page.locator('main.begin-step .mission')).toBeVisible();
  // The worker's precache shows here: it fetches font subsets the page never uses.
  expect(requests.some((u) => u.includes('ibm-plex-sans-greek'))).toBe(true);
  expect(requests.filter((u) => /\/assets\/ru-[\w-]+\.js$/.test(u))).toEqual([]);

  // Asked for at load, Russian is the first screen: the chunk loads before anything renders,
  // so the first title the page ever shows is already Russian.
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    const w = window as unknown as { firstTitle?: string };
    new MutationObserver((_, obs) => {
      const h1 = document.querySelector('.title-screen h1');
      if (h1 && w.firstTitle === undefined) {
        w.firstTitle = h1.textContent ?? '';
        obs.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('./?lang=ru');
  await expect(page.locator('.title-screen h1')).toHaveText(ru['ui.title']);
  expect(await page.evaluate(() => (window as unknown as { firstTitle?: string }).firstTitle)).toBe(ru['ui.title']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(requests.filter((u) => /\/assets\/ru-[\w-]+\.js$/.test(u)).length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
