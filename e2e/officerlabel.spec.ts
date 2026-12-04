import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newRun } from '../src/game/engine';
import { freshSave } from '../src/game/save';
import type { RunState } from '../src/game/types';
import type { Locale } from '../src/i18n';
import { openSaved } from './returning';

// The scene's officer label stays on one line at 390x844 (border_crossing_game-9xq.10).
// In Russian the supervisor's "announced" label is the longest one, and when it wrapped
// to two lines its dark box covered the top of the scene and the supervisor under it.

const lena = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
/** The supervisor's check for the point she announced: "Why you came back" is the longest point. */
const announced: RunState = { ...lena, checkpoint: 2, slot: 4, scrutiny: 1, supervisor: 'purpose', screen: { kind: 'inspection', id: 's_supervisor', reason: 'announced' } };

async function label(page: Page, locale: Locale) {
  await page.goto('./');
  await openSaved(page, { ...freshSave(), settings: { ...freshSave().settings, locale }, run: announced });
  const el = page.locator('main.run .officer-label');
  await expect(el).toBeVisible();
  return el.evaluate((node) => {
    const style = getComputedStyle(node);
    const scene = node.closest('.scene')!.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    // One rect per line box the text runs over.
    const range = document.createRange();
    range.selectNodeContents(node);
    const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
    return {
      text: node.textContent ?? '',
      lines: tops.size,
      fontSize: style.fontSize,
      clipped: node.scrollWidth > node.clientWidth,
      right: box.right,
      sceneRight: scene.right,
    };
  });
}

test('the Russian announced supervisor label is one whole line inside the scene at 390x844', async ({ page }) => {
  const m = await label(page, 'ru');
  expect(m.text).toContain('Зачем вы вернулись');
  expect(m.lines, `label lines: ${m.text}`).toBe(1);
  expect(m.clipped, 'the label text is cut off').toBe(false);
  expect(m.right).toBeLessThanOrEqual(m.sceneRight);
});

test('the English announced supervisor label keeps its text and size', async ({ page }) => {
  const m = await label(page, 'en');
  expect(m.text).toBe('Supervisor · Announced: Why you came back');
  expect(m.lines).toBe(1);
  expect(m.fontSize).toBe('12.8px');
});
