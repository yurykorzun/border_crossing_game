import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';
import { pseudoText } from '../src/i18n/pseudo';
import { clippedText, crowdedRun, openAt, wholeInView } from './crowded';

// The language picker (border_crossing_game-cmb.3): English and Русский on the title and in
// Settings, the choice kept in the save, English on a first visit (cmb.8), and the
// longer Russian and pseudo-locale text fitting the crowded card at 390 px wide.

const MAX_STEPS = 400;

const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as SaveData | null, SAVE_KEY);

async function openWith(page: Page, data: SaveData, path = './') {
  await page.goto(path);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(data)] as const);
  await page.reload();
  await expect(page.locator('main.title-screen h1')).toBeVisible();
}

/** Picks a language with its button and waits until the title reads in it. */
async function pick(page: Page, scope: string, locale: 'en' | 'ru') {
  await page.locator(`${scope} .languages button[data-locale="${locale}"]`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
}

/**
 * Drawn text with a Latin letter in it, outside anything marked lang="en" (the English
 * button, which is named in its own language on purpose).
 */
async function latinText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent!.trim();
      const el = n.parentElement!;
      // The nearest lang inside the page, not <html lang>, which follows the current language.
      if (!text || !/[A-Za-z]/.test(text) || el.closest('body [lang]')?.getAttribute('lang') === 'en' || !el.checkVisibility()) continue;
      out.push(text);
    }
    return out;
  });
}

test('the title offers English and Русский, each in its own language, with the current one marked', async ({ page }) => {
  await openWith(page, freshSave());
  const buttons = page.locator('main.title-screen > .menu-language .languages button');
  await expect(buttons).toHaveText(['English', 'Русский']);
  await expect(buttons.nth(0)).toHaveAttribute('lang', 'en');
  await expect(buttons.nth(1)).toHaveAttribute('lang', 'ru');
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('main.title-screen > .menu-language .languages')).toHaveAttribute('aria-label', en['ui.language']);
  // The Latin check below finds English text, so an empty result in Russian means something.
  expect(await latinText(page)).toContain(en['ui.title']);

  await pick(page, 'main.title-screen > .menu-language', 'ru');
  await expect(page.locator('main.title-screen h1')).toHaveText(ru['ui.title']);
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('main.title-screen > .menu-language .languages')).toHaveAttribute('aria-label', ru['ui.language']);
});

test('a full run in Russian shows no Latin letters on any screen', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openWith(page, freshSave());
  await pick(page, 'main.title-screen > .menu-language', 'ru');
  expect(await latinText(page), 'the title').toEqual([]);

  // A fresh save goes straight to the begin screen, as Lena with the first run's packing.
  await page.locator('.title-screen button.primary').click();
  await expect(page.locator('main.begin-step .mission')).toBeVisible();
  expect(await latinText(page), 'the begin screen').toEqual([]);
  await page.locator('.begin-step .controls button.primary').click();
  await expect(page.locator('main.run')).toBeVisible();

  const ending = page.locator('.ending-card');
  const reaction = page.locator('.panel.reaction');
  const waitingSkip = page.locator('.panel.waiting .skip');
  let steps = 0;
  for (; steps < MAX_STEPS; steps++) {
    if (await ending.isVisible()) break;
    expect(await latinText(page), `step ${steps}`).toEqual([]);
    if (await reaction.isVisible()) {
      await page.locator('main.run .controls button.primary').click();
    } else if (await waitingSkip.isVisible()) {
      await page.locator('.panel.waiting').click();
    } else {
      const option = page.locator('main.run .controls button:enabled').first();
      await expect(option).toBeVisible();
      await option.click();
    }
  }
  expect(steps, 'run did not end').toBeLessThan(MAX_STEPS);
  expect(steps, 'screens checked').toBeGreaterThan(10);
  await expect(ending.locator('h1')).not.toBeEmpty();
  expect(await latinText(page), 'the ending').toEqual([]);
  expect(errors).toEqual([]);
});

/** Elements matching `selector` whose text takes 1.5 line heights or more, as "<text>: <height>/<line height>". */
async function wrapped(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((els) => els.flatMap((el) => {
    const style = getComputedStyle(el);
    const line = style.lineHeight === 'normal' ? parseFloat(style.fontSize) * 1.2 : parseFloat(style.lineHeight);
    const height = el.getBoundingClientRect().height;
    return height < line * 1.5 ? [] : [`${el.textContent}: ${height.toFixed(1)}/${line.toFixed(1)}`];
  }));
}

// The Russian strings at phone width (border_crossing_game-9xq.3): the ending's buttons keep
// their words inside, and the tray labels and the clock stay on one line all run.
test('a Russian Arrival run fits 390x844: tray and clock on one line, every ending button holds its text', async ({ page }) => {
  test.setTimeout(180_000);
  expect(page.viewportSize()).toEqual({ width: 390, height: 844 });
  await openWith(page, freshSave());
  await pick(page, 'main.title-screen > .menu-language', 'ru');
  await page.locator('.title-screen button.primary').click();
  await page.locator('.begin-step .controls button.primary').click();
  await expect(page.locator('main.run')).toBeVisible();

  const ending = page.locator('.ending-card');
  const reaction = page.locator('.panel.reaction');
  const waitingSkip = page.locator('.panel.waiting .skip');
  let steps = 0;
  for (; steps < MAX_STEPS; steps++) {
    if (await ending.isVisible()) break;
    await expect(page.locator('main.run .tools .tool-label')).toHaveCount(2);
    expect(await wrapped(page, 'main.run .tools .tool-label'), `tray at step ${steps}`).toEqual([]);
    expect(await wrapped(page, 'main.run .stat-label.hours'), `clock at step ${steps}`).toEqual([]);
    if (await reaction.isVisible()) {
      await page.locator('main.run .controls button.primary').click();
    } else if (await waitingSkip.isVisible()) {
      await page.locator('.panel.waiting').click();
    } else {
      const option = page.locator('main.run .controls button:enabled').first();
      await expect(option).toBeVisible();
      await option.click();
    }
  }
  expect(steps, 'run did not end').toBeLessThan(MAX_STEPS);
  expect(steps, 'screens checked').toBeGreaterThan(10);

  const buttons = page.locator('main.ending .controls button');
  expect(await buttons.count(), 'the ending has its buttons').toBeGreaterThanOrEqual(3);
  const overflowing = await buttons.evaluateAll((els) => els
    .filter((b) => b.scrollWidth > b.clientWidth)
    .map((b) => `${b.textContent}: ${b.scrollWidth} > ${b.clientWidth}`));
  expect(overflowing, 'ending buttons wider than their box').toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBe(390);
});

test('the chosen language survives a reload', async ({ page }) => {
  await openWith(page, freshSave());
  await pick(page, 'main.title-screen > .menu-language', 'ru');
  await expect.poll(async () => (await saved(page))?.settings.locale).toBe('ru');

  await page.reload();
  await expect(page.locator('main.title-screen h1')).toHaveText(ru['ui.title']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('main.title-screen > .menu-language button[data-locale="ru"]')).toHaveAttribute('aria-pressed', 'true');

  // And back: English is kept the same way, over a Russian browser too.
  await pick(page, 'main.title-screen > .menu-language', 'en');
  await expect.poll(async () => (await saved(page))?.settings.locale).toBe('en');
  await page.reload();
  await expect(page.locator('main.title-screen h1')).toHaveText(en['ui.title']);
});

test('switching to Russian in Settings mid-run keeps the run and re-renders every string', async ({ page }) => {
  await openWith(page, freshSave());
  await page.locator('.title-screen button.primary').click();
  await page.locator('.begin-step .controls button.primary').click();
  const primary = page.locator('main.run .controls button').first();
  await expect(primary).toBeVisible();
  // One step in, so the run has moved on from its start.
  await primary.click();
  await expect(page.locator('main.run .controls button').first()).toBeVisible();
  const before = (await saved(page))!.run;
  expect(before).not.toBeNull();
  const english = await page.locator('main.run').innerText();

  await page.locator('main.run .tool-settings').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('.languages button[data-locale="en"]')).toHaveAttribute('aria-pressed', 'true');
  await sheet.locator('.languages button[data-locale="ru"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(sheet.locator('h2')).toHaveText(ru['ui.settings']);
  await expect(sheet.locator('.languages button[data-locale="ru"]')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: ru['ui.close'] }).click();

  // The same run, at the same step, now in Russian.
  await expect(page.locator('main.run .tools')).toContainText(ru['ui.myStory']);
  expect((await saved(page))!.run).toEqual(before);
  expect((await saved(page))!.settings.locale).toBe('ru');
  expect(await page.locator('main.run').innerText()).not.toEqual(english);
  expect(await latinText(page), 'the run screen after the switch').toEqual([]);
});

// English is the default whatever the browser says (cmb.8): only a saved choice or ?lang=ru
// starts the game in Russian.
test.describe('with the browser set to ru-RU', () => {
  test.use({ locale: 'ru-RU' });

  test('a first visit starts in English', async ({ page }) => {
    await page.goto('./');
    expect(await page.evaluate(() => navigator.languages[0])).toBe('ru-RU');
    await expect(page.locator('main.title-screen h1')).toHaveText(en['ui.title']);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('main.title-screen > .menu-language button[data-locale="en"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a save from before the picker starts in English too, and a saved Russian choice wins', async ({ page }) => {
    const { settings } = freshSave();
    await openWith(page, { ...freshSave(), endingsSeen: ['tooLate'], settings: { reduceWait: true, reduceMotion: settings.reduceMotion, sound: settings.sound } });
    await expect(page.locator('main.title-screen h1')).toHaveText(en['ui.title']);

    await openWith(page, { ...freshSave(), settings: { ...settings, locale: 'ru' } });
    await expect(page.locator('main.title-screen h1')).toHaveText(ru['ui.title']);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  });

  test('?lang=ru starts in Russian', async ({ page }) => {
    await page.goto('./?lang=ru');
    await expect(page.locator('main.title-screen h1')).toHaveText(ru['ui.title']);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.locator('main.title-screen > .menu-language button[data-locale="ru"]')).toHaveAttribute('aria-pressed', 'true');
  });
});

// Each language button shows a small flag before its name (cmb.8): inline SVG, hidden from
// screen readers, so the button is still named only English or Русский.
test('each language button has a hidden flag, is named by its language, and the row fits 390 wide', async ({ page }) => {
  await openWith(page, freshSave());
  const names = { en: 'English', ru: 'Русский' } as const;
  const menu = page.locator('main.title-screen > .menu-language .languages button');
  await page.locator('.title-screen .title-settings').click();
  const sheet = page.getByRole('dialog').locator('.languages button');
  for (const [where, buttons] of [['the title', menu], ['Settings', sheet]] as const) {
    await expect(buttons, where).toHaveCount(2);
    for (const [i, l] of (['en', 'ru'] as const).entries()) {
      const button = buttons.nth(i);
      await expect(button, `${where} ${l}`).toHaveAttribute('data-locale', l);
      await expect(button, `${where} ${l}`).toHaveAccessibleName(names[l]);
      const flag = button.locator('svg.flag');
      await expect(flag, `${where} ${l}`).toHaveCount(1);
      await expect(flag, `${where} ${l}`).toHaveAttribute('aria-hidden', 'true');
      await expect(flag, `${where} ${l}`).toBeVisible();
    }
  }
  // Both clip ids differ, so the title's and the sheet's UK flags each find their own.
  const ids = await page.locator('.languages svg.flag clipPath').evaluateAll((els) => els.map((e) => e.id));
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
  await page.getByRole('dialog').getByRole('button', { name: en['ui.close'] }).click();

  // In Russian, the longer name too: both buttons 56 px tall, side by side, inside 390 px.
  await pick(page, 'main.title-screen > .menu-language', 'ru');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBe(390);
  const [a, b] = [await menu.nth(0).boundingBox(), await menu.nth(1).boundingBox()];
  for (const box of [a!, b!]) {
    expect(box.height).toBeGreaterThanOrEqual(56);
    expect(box.height).toBeLessThan(57);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  expect(a!.y, 'side by side').toBe(b!.y);
  expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
  // The flag sits before the name, inside the button.
  for (let i = 0; i < 2; i++) {
    const flag = (await menu.nth(i).locator('svg.flag').boundingBox())!;
    const box = i === 0 ? a! : b!;
    expect(flag.x).toBeGreaterThan(box.x);
    expect(flag.x + flag.width).toBeLessThan(box.x + box.width);
  }
});

// The crowded card (e2e/crowded.ts) in the longer languages: Russian, picked from its own
// strings, and the pseudo-locale, English about 40% longer, so a third language fits too.
const LONG = [
  { name: 'Russian', path: './?lang=ru', fixture: () => crowdedRun(ru), shown: (q: string) => q },
  { name: 'the pseudo-locale', path: './?lang=pseudo', fixture: () => crowdedRun(en), shown: pseudoText },
];
for (const { name, path, fixture, shown } of LONG) {
  test(`${name} fits the crowded card at 390 wide: every answer reachable, nothing clipped`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const { run, question, key } = fixture();
    await page.goto(path);
    await openAt(page, run);

    await expect(page.locator('main.run .question'), key).toHaveText(shown(question));
    const answers = page.locator('main.run .controls button.choice');
    await expect(answers, key).toHaveCount(3);
    expect(await clippedText(page), 'clipped text').toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBe(390);

    expect(await wholeInView(page, 'main.run .question', 0), 'question').toBe('ok');
    for (let i = 0; i < 3; i++) {
      expect(await wholeInView(page, 'main.run .controls button.choice', i), `answer ${i + 1}`).toBe('ok');
      await answers.nth(i).click({ trial: true });
    }
    const tools = await page.locator('main.run .tools button').count();
    for (let i = 0; i < tools; i++) expect(await wholeInView(page, 'main.run .tools button', i), `tray button ${i + 1}`).toBe('ok');
    expect(errors).toEqual([]);
  });
}
