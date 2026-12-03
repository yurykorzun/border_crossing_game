import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newRun } from '../src/game/engine';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';
import type { RunState } from '../src/game/types';

// The start menu (border_crossing_game-6j7.1): the title over a full-screen generated night
// scene (public/art/menu.webp), the name and premise at the top, the buttons at the foot over a
// dark gradient, and a slot under them for the language row (cmb.3).

const savedRun = (): RunState => ({
  ...newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 }),
  time: 6, checkpoint: 1, screen: { kind: 'encounter', id: 'c_cash' }, reaction: null, slot: 1,
});

async function open(page: Page, data: SaveData, path = './') {
  await page.goto(path);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(data)] as const);
  await page.reload();
  await expect(page.locator('main.title-screen h1')).toBeVisible();
  // The picture has loaded and decoded, so the pixels below are the real ones.
  await page.locator('.menu-art').evaluate((img: HTMLImageElement) => img.decode());
}

/** The picture covers the window, and every button is on screen, at least 56 px tall, 8 px apart. */
async function checkLayout(page: Page, labels: string[], where: string) {
  const m = await page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>('.menu-art')!;
    const r = (el: Element) => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    const main = document.querySelector('main.title-screen')!;
    const h1 = main.querySelector('h1')!;
    const controls = main.querySelector(':scope > .controls')!;
    return {
      src: new URL(img.currentSrc).pathname, natural: img.naturalWidth, fit: getComputedStyle(img).objectFit,
      img: r(img), w: window.innerWidth, h: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      buttons: [...controls.querySelectorAll('button')].map(r),
      nameFirst: !!(h1.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING),
      slot: main.querySelector(':scope > .controls + .menu-language') !== null,
    };
  });
  expect(m.src, `picture on ${where}`).toMatch(/\/art\/menu\.webp$/);
  expect(m.natural, `picture loaded on ${where}`).toBe(720);
  expect(m.fit, `picture fit on ${where}`).toBe('cover');
  expect(m.img, `picture covers the window on ${where}`).toEqual({ top: 0, left: 0, right: m.w, bottom: m.h });
  expect(m.scrollWidth, `scrollWidth on ${where}`).toBe(390);
  expect(m.scroll, `page scroll on ${where}`).toBeLessThanOrEqual(0);
  expect(m.nameFirst, `name above the buttons on ${where}`).toBe(true);
  expect(m.slot, `language slot under the buttons on ${where}`).toBe(true);
  await expect(page.locator('main.title-screen > .controls button')).toHaveText(labels);
  expect(m.buttons).toHaveLength(labels.length);
  for (const [i, b] of m.buttons.entries()) {
    expect(b.bottom - b.top, `"${labels[i]}" height on ${where}`).toBeGreaterThanOrEqual(56);
    expect(b.top, `"${labels[i]}" on screen on ${where}`).toBeGreaterThanOrEqual(0);
    expect(b.bottom, `"${labels[i]}" on screen on ${where}`).toBeLessThanOrEqual(m.h);
    if (i > 0) expect(Math.round(b.top - m.buttons[i - 1].bottom), `gap above "${labels[i]}" on ${where}`).toBe(8);
  }
  // The old drawn border post is gone from the title. The language flags (cmb.8) are the only SVG.
  await expect(page.locator('main.title-screen svg:not(.languages .flag)')).toHaveCount(0);
}

/**
 * The colour-contrast rule (WCAG 1.4.3, as axe's color-contrast checks it: 4.5:1, or 3:1 for
 * text at 24 px or 18.66 px bold) measured on the rendered pixels. axe itself cannot judge text
 * over a picture and reports it as "needs review", so this takes a screenshot with the text made
 * transparent and compares each text colour with the lightest or darkest pixel behind each line.
 */
async function contrastFailures(page: Page): Promise<string[]> {
  const items = await page.evaluate(() => {
    const out: { text: string; color: string; large: boolean; rects: { x: number; y: number; w: number; h: number }[] }[] = [];
    for (const el of document.querySelectorAll('main.title-screen *')) {
      const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
      if (!own.length) continue;
      const rects = own.flatMap((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return [...range.getClientRects()].filter((b) => b.width > 0 && b.height > 0).map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height }));
      });
      if (!rects.length) continue;
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      out.push({ text: el.textContent!.trim().slice(0, 30), color: cs.color, large: size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700), rects });
    }
    return out;
  });
  expect(items.length).toBeGreaterThan(0);
  const hide = await page.addStyleTag({ content: 'main.title-screen, main.title-screen * { color: transparent !important; text-shadow: none !important; }' });
  const png = await page.screenshot();
  await hide.evaluate((s) => s.remove());
  return page.evaluate(async ({ items, b64 }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const scale = img.width / window.innerWidth;
    const channel = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const failures: string[] = [];
    for (const it of items) {
      const [r, g, b, a = 1] = it.color.match(/[\d.]+/g)!.map(Number);
      if (a < 1) { failures.push(`"${it.text}" has a see-through colour ${it.color}`); continue; }
      const fg = lum(r, g, b);
      let worst = Infinity;
      for (const box of it.rects) {
        const x = Math.round(box.x * scale), y = Math.round(box.y * scale);
        const w = Math.max(1, Math.round(box.w * scale)), h = Math.max(1, Math.round(box.h * scale));
        const px = ctx.getImageData(x, y, w, h).data;
        for (let i = 0; i < px.length; i += 4) worst = Math.min(worst, ratio(fg, lum(px[i], px[i + 1], px[i + 2])));
      }
      const need = it.large ? 3 : 4.5;
      if (worst < need) failures.push(`"${it.text}" ${worst.toFixed(2)}:1, needs ${need}:1`);
    }
    return failures;
  }, { items, b64: png.toString('base64') });
}

for (const viewport of [{ width: 390, height: 844 }, { width: 390, height: 667 }]) {
  test.describe(`at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('a fresh save: the picture fills the screen, Begin and Settings fit, every line passes contrast', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await open(page, freshSave());
      await checkLayout(page, [en['ui.start'], en['ui.settings']], 'the fresh menu');
      expect(await contrastFailures(page)).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('a saved run: Resume crossing, New crossing and Settings fit, every line passes contrast', async ({ page }) => {
      await open(page, { ...freshSave(), run: savedRun() });
      await checkLayout(page, [en['ui.resume'], en['ui.newCrossing'], en['ui.settings']], 'the menu with a saved run');
      expect(await contrastFailures(page)).toEqual([]);
    });

    test('in Russian with a saved run the menu still fits and passes contrast', async ({ page }) => {
      await open(page, { ...freshSave(), run: savedRun() }, './?lang=ru');
      await expect(page.locator('main.title-screen h1')).toHaveText(ru['ui.title']);
      await checkLayout(page, [ru['ui.resume'], ru['ui.newCrossing'], ru['ui.settings']], 'the Russian menu');
      expect(await contrastFailures(page)).toEqual([]);
    });
  });
}
