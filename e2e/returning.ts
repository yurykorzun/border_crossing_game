import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { SaveData } from '../src/game/save';
import type { DestinationId, LevelId } from '../src/game/types';

/**
 * Opens the game as a returning player: a save with an ending seen, so Begin walks the
 * traveler and documents screens. By default Arrival is finished, so Departure is open
 * and the level list shows first; `levelsFinished: []` keeps only Arrival open, with no
 * list. A fresh save skips them and opens the begin screen as Lena with FIRST_RUN's
 * packing (src/game/content/world.ts).
 */
export async function openReturning(page: Page, levelsFinished: LevelId[] = ['arrival']) {
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...freshSave(), endingsSeen: ['tooLate'], levelsFinished })] as const);
  await page.reload();
}

/**
 * After Begin as a returning player: starts Level 1 Arrival and picks its destination
 * (the capital by default, whose packing list is the plain one), so the traveler screen is
 * next. With only Arrival open there is no level list (g0q.2), so then it taps no level.
 */
export async function pickArrival(page: Page, destination: DestinationId = 'capital') {
  await page.locator('main.level-step, main.destination-step').first().waitFor();
  if (await page.locator('main.level-step').count()) {
    await page.locator('main.level-step button.level[data-level="arrival"]').click();
  }
  await pickDestination(page, destination);
}

/** On the destination step: taps the region and Continue, and waits for the next screen. */
export async function pickDestination(page: Page, destination: DestinationId) {
  const step = page.locator('main.destination-step');
  await step.locator(`button.region[data-destination="${destination}"]`).click();
  await step.locator('.controls button.primary').click();
  await expect(step).toHaveCount(0);
}

/**
 * Taps Continue on the traveler screen and, in Arrival, Continue again on the destination
 * briefing (70r.3), so packing (or Departure's record) is next.
 */
export async function continueTraveler(page: Page) {
  await page.locator('.traveler-step .controls button.primary').click();
  await page.locator('main.briefing-step, main.documents-step, main.record-step').first().waitFor();
  if (await page.locator('main.briefing-step').count()) {
    await page.locator('main.briefing-step .controls button.primary').click();
    await page.locator('main.documents-step').waitFor();
  }
}

/**
 * Reloads onto a saved game. An unfinished run waits on the title (g0q.2), so this taps
 * Resume crossing to reach it, as a returning player would. A finished run opens on its
 * ending, where the next steps are (dap.8), so there is nothing to tap.
 */
export async function openSaved(page: Page, data: SaveData) {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(data)] as const);
  await page.reload();
  if (data.run && !data.run.ending) await resume(page);
}

/** Taps Resume crossing on the title. */
export async function resume(page: Page) {
  const button = page.locator('.title-screen button.resume');
  await expect(button).toBeVisible();
  await button.click();
}
