import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { en } from '../src/i18n/en';
import { ru } from '../src/i18n/ru';
import { BULLETINS, CHARACTERS, CHARACTER_IDS, DESTINATIONS, DESTINATION_IDS, FIRST_RUN, packingFor } from '../src/game/content/world';
import { DEFAULT_LEVEL, LEVELS } from '../src/game/content/levels';
import { SAMPLE_FILES } from '../src/game/carry';
import { SAVE_KEY, freshSave } from '../src/game/save';
import { continueTraveler, openReturning, pickArrival, pickDestination } from './returning';

/** The packing list on the first run and to the capital, which pickArrival() picks: every document but a region's own (packingFor()). */
const PACKABLE = packingFor('capital');

// The three setup screens at 390x844: Choose your traveler, Pack your documents, Begin the crossing.
// They show once an ending is seen (openReturning); a fresh save skips to Begin as Lena.

test('fresh save: Start opens Before you cross as Lena with the fixed packing, no traveler or documents screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  await page.locator('.title-screen button.primary').click();

  const begin = page.locator('main.begin-step');
  await expect(begin).toBeVisible();
  await expect(page.locator('main.level-step')).toHaveCount(0);
  await expect(page.locator('main.traveler-step')).toHaveCount(0);
  await expect(page.locator('main.documents-step')).toHaveCount(0);
  await expect(begin.locator('.begin-who')).toHaveText(`${en['char.lena.name']} · ${en['char.lena.role']}`);
  await expect(begin.locator('.begin-packed')).toHaveText("Packed: Mother's letter, hospital note, apartment deed");

  await begin.locator('.controls button.primary').click();
  await expect(page.locator('main.run .strip')).toContainText('1 / 3 · In the queue');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('purpose-of-visit-save') ?? '{}'));
  expect(saved.run.character).toBe('lena');
  expect(saved.run.level).toBe('arrival');
  expect([...saved.run.loadout].sort()).toEqual([...FIRST_RUN.loadout].sort());
  expect(errors).toEqual([]);
});

// Before you cross (g0q.3): one heading, the mission card in four short lines with the
// hours from the level data, the traveler and packed list, and Begin the crossing once,
// with Change documents and Back beside it.
for (const viewport of [{ width: 390, height: 844 }, { width: 390, height: 667 }]) {
  test(`Before you cross at ${viewport.width}x${viewport.height}: mission, traveler, packed list, Change documents keeps the picks`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setViewportSize(viewport);
    await page.goto('./');
    await page.locator('.title-screen button.primary').click();

    const begin = page.locator('main.begin-step');
    await expect(begin.getByRole('heading', { level: 2 })).toHaveText(en['ui.beforeYouCross']);
    await expect(begin.getByRole('heading', { name: en['ui.beforeYouCross'] })).toBeVisible();
    const level = LEVELS[DEFAULT_LEVEL];
    const mission = begin.locator('.mission');
    await expect(mission.locator('h3')).toHaveText('Your father has had a stroke.');
    await expect(mission.locator('p').first()).toHaveText("Your mother needs help with him. You carry his medicine.");
    await expect(mission.locator('.mission-clock span')).toHaveText([
      `Last bus leaves in ${level.startTime} hours.`,
      `Allow ${level.minTripTime} hours from the border to the station.`,
    ]);
    // Cash and the phone wait until they matter; the bus sum is said once.
    await expect(begin).not.toContainText('cash');
    await expect(begin).not.toContainText('phone');
    await expect(begin).not.toContainText('Get through with');
    await expect(begin.locator('.begin-who')).toHaveText('Lena · Accountant');
    await expect(begin.locator('.begin-packed')).toHaveText("Packed: Mother's letter, hospital note, apartment deed");

    // "Begin the crossing" once: the primary button, not a heading too.
    const text = await begin.innerText();
    expect(text.match(/Begin the crossing/g), text).toHaveLength(1);
    const go = begin.locator('.controls button.primary');
    await expect(go).toHaveText('Begin the crossing');
    const change = begin.getByRole('button', { name: 'Change documents' });
    const back = begin.getByRole('button', { name: 'Back', exact: true });
    await expect(change).toBeVisible();
    await expect(back).toBeVisible();
    // Everything fits: no page scroll, all three buttons on screen and at least 52 px tall,
    // Change documents right under the primary, and Back in the top row as on every step.
    const m = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return {
        page: document.documentElement.scrollHeight - document.documentElement.clientHeight,
        viewport: window.innerHeight,
        go: box('.begin-step .controls .primary'),
        back: box('.begin-step > .step-nav .back'),
        change: box('.begin-step .change-docs'),
      };
    });
    expect(m.page, 'page scroll').toBeLessThanOrEqual(0);
    for (const [name, b] of [['Begin', m.go], ['Back', m.back], ['Change documents', m.change]] as const) {
      expect(b.height, `${name} height`).toBeGreaterThanOrEqual(52);
      expect(b.bottom, `${name} on screen`).toBeLessThanOrEqual(m.viewport);
    }
    expect(m.back.bottom, 'Back above Begin').toBeLessThan(m.go.top);
    expect(m.change.top - m.go.bottom, 'Change documents right under Begin').toBeLessThanOrEqual(16);

    // Change documents opens packing with the picks kept; Continue comes back here.
    await change.click();
    const docsScreen = page.locator('main.documents-step');
    await expect(docsScreen.getByRole('heading', { name: 'Pack your documents' })).toBeVisible();
    const kept = PACKABLE.filter((id) => FIRST_RUN.loadout.includes(id)).map((id) => en[`ev.${id}.label`]);
    await expect(docsScreen.locator('.doc[aria-pressed="true"] strong')).toHaveText(kept);
    // Swap the deed for the hotel booking, and the check shows the new packing.
    await docsScreen.locator('.doc', { hasText: en['ev.deed.label'] }).click();
    await docsScreen.locator('.doc', { hasText: en['ev.hotel.label'] }).click();
    await docsScreen.locator('.controls button.primary').click();
    await expect(begin.locator('.begin-packed')).toHaveText("Packed: Hotel booking, mother's letter, hospital note");

    // Packing's Back also returns here, with the new picks; the check's Back goes to the title.
    await change.click();
    await docsScreen.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(begin.locator('.begin-packed')).toHaveText("Packed: Hotel booking, mother's letter, hospital note");
    await back.click();
    await expect(page.locator('.title-screen')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('one ending seen, one level open: Begin goes straight to the destination, never the level list, and plays today\'s mission', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page, []);
  await page.locator('.title-screen button.primary').click();

  // Only Level 1 Arrival is open, so there is nothing to choose and no level list (g0q.2).
  // Its first step is the destination (70r.3).
  const destination = page.locator('main.destination-step');
  await expect(destination).toBeVisible();
  await expect(page.locator('main.level-step')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: en['ui.pickLevel'] })).toHaveCount(0);
  await expect(destination.locator('.stage-label')).toHaveText('1 / 5 · Destination');
  await expect(page.locator('main.begin-step')).toHaveCount(0);

  // Back from the first step returns to the title; Begin again still skips the list.
  await destination.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.locator('.title-screen button.primary').click();
  await expect(destination).toBeVisible();
  await expect(page.locator('main.level-step')).toHaveCount(0);
  await pickDestination(page, 'capital');

  const traveler = page.locator('main.traveler-step');
  await expect(traveler.locator('.stage-label')).toHaveText('2 / 5 · Traveler');
  await expect(page.getByRole('radiogroup', { name: 'Choose your traveler' })).toBeVisible();

  // Through to the begin screen: today's mission, 8 hours with the capital's 2-hour trip.
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await continueTraveler(page);
  for (const id of FIRST_RUN.loadout) await page.locator('.doc').nth(PACKABLE.indexOf(id)).click();
  await page.locator('.documents-step .controls button.primary').click();
  const mission = page.locator('main.begin-step .mission');
  await expect(mission.locator('h3')).toHaveText(en['mission.title']);
  await expect(mission).toContainText('Last bus leaves in 8 hours.');
  await expect(mission).toContainText('Allow 2 hours from the border to the station.');
  await page.locator('main.begin-step .controls button.primary').click();
  await expect(page.locator('main.run .strip')).toContainText('1 / 3 · In the queue');
  await expect(page.locator('main.run .strip')).toContainText('8 hours');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('purpose-of-visit-save') ?? '{}'));
  expect(saved.run.level).toBe('arrival');
  expect(saved.run.destination).toBe('capital');
  expect(saved.run.time).toBe(8);
  expect(errors).toEqual([]);
});

// The destination step (70r.3): the mission line, one painted map with nothing drawn over it,
// and three regions as a radio group. Continue waits for a pick.
for (const locale of ['en', 'ru'] as const) {
  test(`destination step in ${locale}: three regions as radios, Continue disabled before a pick, fits at 390x844`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const table = locale === 'en' ? en : ru;
    await page.goto('./');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...freshSave(), endingsSeen: ['tooLate'], settings: { ...freshSave().settings, locale } })] as const);
    await page.reload();
    await page.locator('.title-screen button.primary').click();

    const step = page.locator('main.destination-step');
    await expect(step.locator('.destination-mission')).toHaveText(table['mission.title']);
    await expect(step.getByRole('heading', { level: 2 })).toHaveText(table['ui.pickDestination']);
    const group = step.getByRole('radiogroup', { name: table['ui.pickDestination'] });
    const radios = group.getByRole('radio');
    await expect(radios).toHaveCount(3);
    for (const [i, id] of DESTINATION_IDS.entries()) {
      await expect(radios.nth(i).locator('.region-name')).toHaveText(table[`destination.${id}.name`]);
      await expect(radios.nth(i).locator('.region-line')).toHaveText(table[`destination.${id}.why`]);
      await expect(radios.nth(i)).toHaveAttribute('aria-checked', 'false');
    }
    // One painted picture, with no shape or sprite over it.
    const map = step.locator('.region-map');
    await expect(map.locator('img')).toHaveCount(1);
    await expect(map.locator('img')).toHaveAttribute('alt', table['scene.map']);
    await expect(map.locator('svg, canvas, div, span')).toHaveCount(0);
    expect(await map.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    const go = step.locator('.controls button.primary');
    await expect(go).toBeDisabled();
    await radios.nth(DESTINATION_IDS.indexOf('north')).click();
    await expect(radios.nth(DESTINATION_IDS.indexOf('north'))).toHaveAttribute('aria-checked', 'true');
    // Arrow keys move the pick, as in a native radio group.
    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(DESTINATION_IDS.indexOf('south'))).toHaveAttribute('aria-checked', 'true');
    await expect(go).toBeEnabled();
    await stepFits(page, `destination, ${locale}`);
    expect(errors).toEqual([]);
  });
}

// The briefing (70r.3): where the hospital is, the two standing rules under Entry requirements,
// today's bulletin in its own block, and the deadline counting the trip. Packing then keeps the
// rules in one line, and Orvek's device declaration joins the list.
for (const locale of ['en', 'ru'] as const) {
  test(`briefing in ${locale}: Entry requirements apart from Today's bulletin, deadline with travel, packing keeps the rules`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const table = locale === 'en' ? en : ru;
    await page.goto('./');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...freshSave(), endingsSeen: ['tooLate'], settings: { ...freshSave().settings, locale } })] as const);
    await page.reload();
    await page.locator('.title-screen button.primary').click();
    await pickDestination(page, 'north');
    await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
    await page.locator('.traveler-step .controls button.primary').click();

    const brief = page.locator('main.briefing-step');
    await expect(brief.locator('.stage-label')).toHaveText(`3 / 5 · ${table['ui.briefing']}`);
    await expect(brief.getByRole('heading', { level: 2 })).toHaveText(table['destination.north.name']);
    await expect(brief.locator('.briefing-town')).toContainText(table['destination.north.town']);
    const rules = brief.getByRole('region', { name: table['ui.entryRequirements'] });
    const bulletin = brief.getByRole('region', { name: table['ui.bulletin'] });
    await expect(rules.locator('li')).toHaveText(DESTINATIONS.north.requirements.map((r) => table[r.briefing]));
    // The bulletin is its own block, outside the rules, with the day's bar in it.
    await expect(rules.locator('.bulletin')).toHaveCount(0);
    await expect(bulletin.locator('.bulletin')).toHaveCount(1);
    const boxes = await Promise.all([rules.boundingBox(), bulletin.boundingBox()]);
    expect(boxes[1]!.y, 'bulletin under the rules').toBeGreaterThanOrEqual(boxes[0]!.y + boxes[0]!.height);
    // 8 hours, Orvek's 3 of them on the road.
    const hours = LEVELS.arrival.startTime;
    expect(DESTINATIONS.north.travel).toBe(3);
    await expect(brief.locator('.briefing-deadline')).toContainText(String(hours));
    await expect(brief.locator('.briefing-deadline')).toContainText(String(DESTINATIONS.north.travel));
    await stepFits(page, `briefing, ${locale}`);

    // Back returns to the traveler with the pick kept; Continue goes to packing.
    await brief.getByRole('button', { name: table['ui.back'], exact: true }).click();
    await expect(page.locator('main.traveler-step .traveler[aria-checked="true"]')).toHaveCount(1);
    await continueTraveler(page);
    const docs = page.locator('main.documents-step');
    await expect(docs.locator('.stage-label')).toHaveText(`4 / 5 · ${table['ui.preparation']}`);
    const line = docs.locator('.requirements-line');
    for (const r of DESTINATIONS.north.requirements) await expect(line).toContainText(table[`${r.briefing}.short`]);
    await expect(docs.locator('.doc strong')).toHaveText(packingFor('north').map((id) => table[`ev.${id}.label`]));
    await expect(docs.locator('.doc', { hasText: table['ev.deviceDeclaration.label'] })).toHaveCount(1);
    await stepFits(page, `packing for Orvek, ${locale}`);

    // Before you cross allows Orvek's 3 hours, and the run goes there.
    for (let i = 0; i < CHARACTERS.lena.evidenceSlots; i++) await docs.locator('.doc').nth(i).click();
    await docs.locator('.controls button.primary').click();
    await expect(page.locator('main.begin-step .stage-label')).toHaveText('5 / 5');
    await page.locator('main.begin-step .controls button.primary').click();
    await expect(page.locator('main.run')).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('purpose-of-visit-save') ?? '{}'));
    expect(saved.run.destination).toBe('north');
    expect(errors).toEqual([]);
  });
}

// One look on every screen (9xq.6): the main action is the same amber button from the title to
// the ending, and Back sits in one top-left row on every setup step, whatever the screen holds.
// Review 70r.3: a destination picked in Arrival and left on the level list must not follow
// the player into Departure, whose packing and run have no destination.
test('switching from Arrival to Departure drops Orvek: no rules line, no device declaration, the run starts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...freshSave(), endingsSeen: ['tooLate'], levelsFinished: ['arrival'], file: SAMPLE_FILES.lena })] as const);
  await page.reload();
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page, 'north');
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await continueTraveler(page);
  const docsScreen = page.locator('main.documents-step');
  await docsScreen.locator('.doc', { hasText: en['ev.deviceDeclaration.label'] }).click();
  await expect(docsScreen.locator('.pack-count')).toHaveText('1 of 3 packed');

  // Back through the briefing, the traveler and the destination to the level list.
  for (const step of ['documents-step', 'briefing-step', 'traveler-step', 'destination-step']) {
    await page.locator(`main.${step}`).getByRole('button', { name: 'Back', exact: true }).click();
  }
  await page.locator('main.level-step button.level[data-level="departure"]').click();
  await page.locator('main.traveler-step .controls button.primary').click();
  await page.locator('main.record-step button.record-continue').click();

  await expect(docsScreen.locator('[data-requirements]')).toHaveCount(0);
  await expect(docsScreen.locator('.doc')).toHaveCount(PACKABLE.length);
  await expect(docsScreen.locator('.doc', { hasText: en['ev.deviceDeclaration.label'] })).toHaveCount(0);
  await expect(docsScreen.locator('.pack-count')).toHaveText('0 of 3 packed');
  const docs = docsScreen.locator('.doc');
  for (let i = 0; i < 3; i++) await docs.nth(i).click();
  await docsScreen.locator('.controls button.primary').click();
  await page.locator('main.begin-step .controls button.primary').click();
  await expect(page.locator('main.run')).toBeVisible();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').run, SAVE_KEY);
  expect(saved.level).toBe('departure');
  expect(saved.destination).toBeUndefined();
  expect(errors).toEqual([]);
});

test('the main button is one colour on every screen, and Back is in the same top-left place on every setup step', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // Departure with Lena's saved file walks every setup step: traveler, Your file, packing, Before you cross.
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...freshSave(), endingsSeen: ['tooLate'], levelsFinished: ['arrival'], file: SAMPLE_FILES.lena })] as const);
  await page.reload();

  const colours: Record<string, string> = {};
  const colour = async (where: string, selector: string) => {
    const button = page.locator(selector);
    await expect(button, where).toBeEnabled();
    colours[where] = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
  };
  const backs: Record<string, { parent: string; inMain: boolean; x: number; y: number }> = {};
  const back = async (where: string, screen: string) => {
    const button = page.locator(`${screen} .back`);
    await expect(button, where).toHaveCount(1);
    backs[where] = await button.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { parent: el.parentElement!.className, inMain: el.parentElement!.parentElement!.tagName === 'MAIN', x: box.left, y: box.top };
    });
  };

  await colour('title', '.title-screen .controls .primary');
  await page.locator('.title-screen button.primary').click();
  await page.locator('main.level-step button.level[data-level="departure"]').click();

  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await back('traveler', 'main.traveler-step');
  await continueTraveler(page);

  await expect(page.locator('main.record-step button.record-continue')).toHaveText("Continue Lena's crossing");
  await back('Your file', 'main.record-step');
  await colour('Your file', 'main.record-step .controls .primary');
  await page.locator('main.record-step button.record-continue').click();

  await back('packing', 'main.documents-step');
  const docs = page.locator('.documents-step .doc');
  for (let i = 0; i < CHARACTERS.lena.evidenceSlots; i++) await docs.nth(i).click();
  await colour('packing', 'main.documents-step .controls .primary');
  await page.locator('.documents-step .controls button.primary').click();

  await back('Before you cross', 'main.begin-step');
  await colour('Before you cross', 'main.begin-step .controls .primary');
  await page.locator('.begin-step .controls button.primary').click();

  const run = page.locator('main.run');
  await colour('queue', 'main.run .controls .primary');
  // Leave the passport queue: the quickest way to an ending.
  const turnBack = run.locator('.controls button.turn-back:not(.skip-read)');
  for (let i = 0; i < 20 && !(await turnBack.isVisible()); i++) await run.locator('.controls button.primary').click();
  await turnBack.click();
  await run.locator('.controls button.primary').click();
  await expect(page.locator('.ending-card')).toBeVisible();
  await colour('ending', 'main.ending .controls > .primary');

  // One computed background on all six, and it is the amber token, not the cream paper.
  expect(Object.keys(colours)).toHaveLength(6);
  for (const [where, c] of Object.entries(colours)) expect(c, where).toBe(colours.title);
  expect(colours.title).toBe('rgb(217, 164, 65)');

  // Back: the same row (a .step-nav straight under main) and the same box at the top left.
  const viewport = page.viewportSize()!;
  expect(Object.keys(backs)).toHaveLength(4);
  for (const [where, b] of Object.entries(backs)) {
    expect(b.parent, `${where}: Back's container`).toBe('step-nav');
    expect(b.inMain, `${where}: the row sits straight under main`).toBe(true);
    expect(b.x, `${where}: Back on the left`).toBeLessThan(viewport.width / 4);
    expect(b.y, `${where}: Back at the top`).toBeLessThan(viewport.height / 10);
    expect(Math.abs(b.x - backs.traveler.x), `${where}: same left edge as the traveler step`).toBeLessThanOrEqual(1);
    expect(Math.abs(b.y - backs.traveler.y), `${where}: same top as the traveler step`).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});

/** The traveler screen: no page scroll, and Continue in view. `bodyMayScroll` for the open history. */
async function fits(page: Page, where: string, bodyMayScroll = false) {
  const m = await page.evaluate(() => {
    const button = document.querySelector('.traveler-step .controls button')!.getBoundingClientRect();
    return {
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      bodyScroll: (() => { const b = document.querySelector('.setup-body')!; return b.scrollHeight - b.clientHeight; })(),
      buttonTop: button.top,
      buttonBottom: button.bottom,
      viewport: window.innerHeight,
    };
  });
  expect(m.pageScroll, `page scroll on ${where}`).toBeLessThanOrEqual(0);
  if (!bodyMayScroll) expect(m.bodyScroll, `content scroll on ${where}`).toBeLessThanOrEqual(0);
  expect(m.buttonTop, `button off the top on ${where}`).toBeGreaterThanOrEqual(0);
  expect(m.buttonBottom, `button below the screen on ${where}`).toBeLessThanOrEqual(m.viewport);
}

test('choose your traveler: premise heading, role lines, history link, Continue as the pick', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page, []);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);

  const screen = page.locator('main.traveler-step');
  await expect(screen.locator('.setup-title')).toHaveText('Purpose of Visit');
  await expect(screen.locator('.traveler-scene')).toBeVisible();
  await expect(screen.locator('.stage-label')).toHaveText('2 / 5 · Traveler');
  await expect(screen.locator('.stage-label .amber')).toHaveText('2 / 5');
  await expect(screen.getByRole('heading', { name: "You're going home. Your father is in the hospital." })).toBeVisible();

  // A two-sentence premise at most: count every sentence that ends in . ! or ?
  const premise = (await screen.locator('.premise').innerText()).trim();
  const sentences = premise.match(/[^.!?]+[.!?]+/g) ?? [];
  // Every character belongs to a counted sentence, so an unpunctuated tail cannot hide.
  expect(sentences.join(''), premise).toBe(premise);
  expect(sentences.length, premise).toBeGreaterThan(0);
  expect(sentences.length, premise).toBeLessThanOrEqual(2);

  const group = screen.getByRole('radiogroup', { name: 'Choose your traveler' });
  const cards = group.getByRole('radio');
  await expect(cards).toHaveCount(CHARACTER_IDS.length);
  const lena = cards.nth(CHARACTER_IDS.indexOf('lena'));
  const mark = cards.nth(CHARACTER_IDS.indexOf('mark'));
  // One bold name line and one short line per card, and the portrait.
  await expect(lena.locator('.traveler-name')).toHaveText('Lena · Accountant');
  await expect(mark.locator('.traveler-name')).toHaveText('Mark · Dual citizen');
  // Lena's line names her old donation, before any desk can raise it (dap.10).
  await expect(lena.locator('.traveler-line')).toHaveText('Settles one work question · An old donation');
  await expect(mark.locator('.traveler-line')).toHaveText('Pack 4 documents · Start at Scrutiny 1/3');
  for (const card of [lena, mark]) {
    await expect(card).toHaveAttribute('aria-checked', 'false');
    await expect(card.locator('.portrait')).toBeVisible();
    await expect(card.locator('.radio svg')).toHaveCount(0);
  }

  await expect(screen.locator('.consequence')).toHaveCount(0);

  const cont = screen.locator('.controls button.primary');
  await expect(cont).toBeDisabled();
  await expect(screen.locator('.history-toggle')).toHaveCount(0);
  await fits(page, 'no pick');

  // Tapping Lena selects her and stays on this screen; the picked card gets the amber check.
  await lena.click();
  await expect(lena).toHaveAttribute('aria-checked', 'true');
  await expect(mark).toHaveAttribute('aria-checked', 'false');
  await expect(lena.locator('.radio svg')).toHaveCount(1);
  await expect(cont).toBeEnabled();
  await expect(cont).toHaveText('Continue as Lena');
  await expect(screen).toBeVisible();

  // Her history is closed until the link is activated.
  const toggle = screen.getByRole('button', { name: "Read Lena's history" });
  const detail = screen.locator('.history-detail');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(detail).toBeHidden();
  await fits(page, 'Lena picked, history closed');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(detail.locator('li')).toHaveText(CHARACTERS.lena.background.map((b) => en[`bg.${b}`]));
  // The five details: why now, what she can do, what officials may look at, whom she protects, what she wants.
  await expect(detail.locator('.traveler-details dd')).toHaveText(['why', 'can', 'complication', 'protects', 'wants'].map((k) => en[`char.lena.${k}`]));
  await expect(detail).toBeVisible();
  await fits(page, 'Lena picked, history open', true);
  await expect(cont).toBeInViewport();

  // Arrow keys move the selection, as in a radio group; the new pick starts closed.
  await lena.press('ArrowDown');
  await expect(mark).toHaveAttribute('aria-checked', 'true');
  await expect(mark).toBeFocused();
  await expect(cont).toHaveText('Continue as Mark');
  const markToggle = screen.getByRole('button', { name: "Read Mark's history" });
  await expect(markToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(detail).toBeHidden();
  await fits(page, 'Mark picked, history closed');
  await markToggle.click();
  await expect(markToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(detail.locator('li')).toHaveText(CHARACTERS.mark.background.map((b) => en[`bg.${b}`]));
  await expect(detail.locator('.traveler-details dd')).toHaveText(['why', 'can', 'complication', 'protects', 'wants'].map((k) => en[`char.mark.${k}`]));
  await fits(page, 'Mark picked, history open', true);

  // The destination briefing comes next, before packing (70r.3).
  await cont.click();
  await expect(page.locator('main.briefing-step')).toBeVisible();
  await expect(page.locator('.setup .controls button.primary')).toHaveText('Continue');
  expect(errors).toEqual([]);
});

/** Each setup screen fits at 390x844, or its body scrolls and the primary button stays in view. */
async function stepFits(page: Page, where: string) {
  const m = await page.evaluate(() => {
    const body = document.querySelector('.setup-step .setup-body')!;
    const button = document.querySelector('.setup-step .controls button.primary')!.getBoundingClientRect();
    return {
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      bodyScrolls: body.scrollHeight > body.clientHeight,
      buttonTop: button.top,
      buttonBottom: button.bottom,
      viewport: window.innerHeight,
    };
  });
  expect(m.pageScroll, `page scroll on ${where}`).toBeLessThanOrEqual(0);
  expect(m.buttonTop, `button off the top on ${where}`).toBeGreaterThanOrEqual(0);
  expect(m.buttonBottom, `button below the screen on ${where}`).toBeLessThanOrEqual(m.viewport);
  if (m.bodyScrolls) {
    // Scrolled to the end, the button is still pinned in view.
    await page.locator('.setup-step .setup-body').evaluate((b) => { b.scrollTop = b.scrollHeight; });
    const after = await page.locator('.setup-step .controls button.primary').boundingBox();
    expect(after!.y + after!.height, `pinned button after scrolling ${where}`).toBeLessThanOrEqual(m.viewport);
  }
}

test('prepare your documents, begin the crossing, and Back keeps the picks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page, []);

  // Title, then each setup heading in order, into the first queue.
  await expect(page.locator('.title-screen h1')).toHaveText('Purpose of Visit');
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);
  await expect(page.getByRole('radiogroup', { name: 'Choose your traveler' })).toBeVisible();
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await continueTraveler(page);

  // Screen 2: stage, title and count, the bulletin bar, six rows whose lines do not wrap.
  const docsScreen = page.locator('main.documents-step');
  await expect(docsScreen.getByRole('heading', { name: 'Pack your documents' })).toBeVisible();
  await expect(docsScreen.locator('.stage-label')).toHaveText('4 / 5 · Preparation');
  await expect(docsScreen.locator('.stage-label .amber')).toHaveText('4 / 5');
  await expect(docsScreen.locator('.pack-count')).toHaveText('0 of 3 packed');

  // One bar, one icon, and each line is one sentence: exactly one terminal . ! or ?, at the end.
  // A customs day has a second line for cash.
  const bulletin = docsScreen.getByRole('note', { name: "Today's bulletin" });
  await expect(bulletin.locator('svg.icon')).toHaveCount(1);
  for (const line of await bulletin.locator('.bulletin-line').all()) {
    const sentence = (await line.innerText()).trim();
    expect(sentence.match(/[.!?]/g), sentence).toHaveLength(1);
    expect(sentence, sentence).toMatch(/[.!?]$/);
  }

  // Every row: a short name, a topics line, and a Reveals line for a document that
  // puts something on file. No line of label text wraps at 390x844.
  const rows = docsScreen.locator('.doc');
  await expect(rows).toHaveCount(PACKABLE.length);
  for (const [i, id] of PACKABLE.entries()) {
    await expect(rows.nth(i).locator('strong')).toHaveText(en[`ev.${id}.label`]);
    await expect(rows.nth(i).locator('.doc-topics')).toHaveCount(1);
    for (const el of [rows.nth(i).locator('strong'), ...(await rows.nth(i).locator('.doc-detail').all())]) {
      const box = await el.boundingBox();
      const lineHeight = await el.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
      expect(box!.height, `${id}: "${await el.innerText()}" is one line`).toBeLessThan(lineHeight * 1.5);
    }
  }
  // Every topic a document answers is in its row, not only the first.
  const hospital = docsScreen.locator('.doc', { hasText: 'Hospital note' });
  await expect(hospital.locator('.doc-topics')).toHaveText('Medicine · Why you came back');
  await expect(hospital.locator('.doc-reveals')).toHaveText("Reveals your father's condition");
  const letter = docsScreen.locator('.doc', { hasText: "Mother's letter" });
  await expect(letter.locator('.doc-topics')).toHaveText('Why you came back · Accommodation');
  await expect(letter.locator('.doc-reveals')).toHaveText('Reveals her address');
  await expect(docsScreen.locator('.doc', { hasText: 'Hotel booking' }).locator('.doc-reveals')).toHaveCount(0);

  // All six rows and Continue are on screen with no scroll, and no "more below" cue. The
  // bulletin is drawn at random here, and a customs day's second line plus the rules line
  // (70r.3) cost about a row, so on that day the list scrolls a little and says so, with
  // Continue pinned in view (the per-bulletin tests below pin each day).
  const customsDay = (await bulletin.locator('.bulletin-line').count()) > 1;
  const inView = await page.evaluate(() => {
    const body = document.querySelector('.documents-step .setup-body')!;
    const bottoms = [...document.querySelectorAll('.documents-step .doc, .documents-step .controls button.primary')].map((el) => el.getBoundingClientRect().bottom);
    const cont = document.querySelector('.documents-step .controls button.primary')!.getBoundingClientRect().bottom;
    return { scrolls: body.scrollHeight - body.clientHeight, page: document.documentElement.scrollHeight - document.documentElement.clientHeight, worst: Math.max(...bottoms), cont, viewport: window.innerHeight };
  });
  expect(inView.page, 'page scrolls at 390x844').toBeLessThanOrEqual(0);
  if (customsDay) {
    expect(inView.scrolls, 'packing list scrolls at 390x844 on a customs day').toBeLessThanOrEqual(80);
    expect(inView.cont, 'Continue below the screen').toBeLessThanOrEqual(inView.viewport);
    if (inView.scrolls > 0) await expect(docsScreen.locator('.more-below')).toBeVisible();
  } else {
    expect(inView.scrolls, 'packing list scrolls at 390x844').toBeLessThanOrEqual(0);
    expect(inView.worst, 'a row or Continue below the screen').toBeLessThanOrEqual(inView.viewport);
    await expect(docsScreen.locator('.more-below')).toHaveCount(0);
  }
  await stepFits(page, 'documents, nothing packed');

  // Pack Lena's 3: the second, fourth and fifth documents.
  const chosen = [PACKABLE[1], PACKABLE[3], PACKABLE[4]];
  const cont = docsScreen.locator('.controls button.primary');
  for (const id of chosen) await docsScreen.locator('.doc', { hasText: en[`ev.${id}.label`] }).click();
  await expect(cont).toBeEnabled();
  await expect(docsScreen.locator('.pack-count')).toHaveText('3 of 3 packed');
  await expect(docsScreen.locator('.doc[aria-pressed="true"] strong')).toHaveText(chosen.map((id) => en[`ev.${id}.label`]));
  await expect(docsScreen.locator('.doc.picked .checkbox svg')).toHaveCount(chosen.length);
  await stepFits(page, 'documents, 3 packed');
  await cont.click();

  // Screen 3, Before you cross: the mission, who you are and exactly the packed documents.
  const begin = page.locator('main.begin-step');
  await expect(begin.getByRole('heading', { name: 'Before you cross' })).toBeVisible();
  // One clock only (67a.11): the title says whose care it is, and no days of leave.
  await expect(begin.locator('.mission')).toContainText('Your father has had a stroke');
  await expect(begin.locator('.mission')).toContainText('medicine');
  await expect(begin.locator('.mission')).not.toContainText('days');
  await expect(begin.locator('.begin-who')).toHaveText('Lena · Accountant');
  await expect(begin.locator('.begin-packed')).toHaveText(`Packed: ${en[`ev.${chosen[0]}.label`]}, ${chosen.slice(1).map((id) => en[`ev.${id}.label`].toLowerCase()).join(', ')}`);
  await stepFits(page, 'begin');

  // Change documents: back to packing, the same documents still marked Packed.
  await begin.getByRole('button', { name: 'Change documents' }).click();
  await expect(docsScreen.getByRole('heading', { name: 'Pack your documents' })).toBeVisible();
  await expect(docsScreen.locator('.doc[aria-pressed="true"] strong')).toHaveText(chosen.map((id) => en[`ev.${id}.label`]));
  await expect(docsScreen.locator('.doc.picked .checkbox svg')).toHaveCount(chosen.length);
  await cont.click();

  // Back from Before you cross skips packing (Change documents goes there) to the traveler: Lena is still the pick.
  await begin.getByRole('button', { name: 'Back', exact: true }).click();
  const lena = page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena'));
  await expect(lena).toHaveAttribute('aria-checked', 'true');
  await continueTraveler(page);
  await expect(docsScreen.locator('.doc[aria-pressed="true"]')).toHaveCount(chosen.length);
  await cont.click();

  // The primary button starts the first queue.
  const go = begin.locator('.controls button.primary');
  await expect(go).toHaveText('Begin the crossing');
  await go.click();
  await expect(page.locator('main.run .strip')).toContainText('1 / 3 · In the queue');
  expect(errors).toEqual([]);
});

test('packing at large text: a "more below" cue until the list is scrolled to the end', async ({ page }) => {
  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await continueTraveler(page);
  const docsScreen = page.locator('main.documents-step');
  await expect(docsScreen.locator('.doc')).toHaveCount(PACKABLE.length);
  await expect(docsScreen.locator('.more-below')).toHaveCount(0);

  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const cue = docsScreen.locator('.more-below');
  await expect(cue).toBeVisible();
  await expect(cue).toContainText(en['ui.moreBelow']);
  await stepFits(page, 'documents at 200% text');

  await docsScreen.locator('.setup-body').evaluate((b) => { b.scrollTop = b.scrollHeight; });
  await expect(cue).toHaveCount(0);
  await expect(docsScreen.locator('.doc').last()).toBeInViewport();
});

// The bulletin bar says what officers watch for today, once, and no row carries a Relevant
// today tag (2026-11-09 design review). Names are 17-18 px and both detail lines 16 px.
// The bulletin comes from the setup seed, so the test pins the seed's two sources for the
// one click that draws it: seed 3, 4 and 5 give the bulletins in BULLETINS order.
for (const [n, bulletin] of BULLETINS.entries()) {
  test(`packing under the ${bulletin} bulletin: the rule said once, no row tags, readable rows`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await openReturning(page);
    await page.evaluate((seed) => {
      const w = window as unknown as { __now: () => number; __random: () => number };
      w.__now = Date.now; w.__random = Math.random;
      Date.now = () => seed; Math.random = () => 0;
    }, BULLETINS.length + n);
    await page.locator('.title-screen button.primary').click();
    await pickArrival(page);
    await page.evaluate(() => {
      const w = window as unknown as { __now: () => number; __random: () => number };
      Date.now = w.__now; Math.random = w.__random;
    });
    await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
    await continueTraveler(page);

    const docsScreen = page.locator('main.documents-step');
    // The day's warning, then on a customs day a second line for cash.
    const also = (en as Record<string, string>)[`bulletin.${bulletin}.also`];
    await expect(docsScreen.getByRole('note', { name: "Today's bulletin" }).locator('.bulletin-line')).toHaveText(also ? [en[`bulletin.${bulletin}`], also] : [en[`bulletin.${bulletin}`]]);
    // The day's rule is said once: the bulletin bar, and no second cue line repeating it.
    await expect(docsScreen.locator('.bulletin')).toHaveCount(1);
    await expect(docsScreen.locator('.pack-cue')).toHaveCount(0);
    await expect(docsScreen).not.toContainText(en[`bulletin.${bulletin}.cue`]);
    const order = await page.evaluate(() => {
      const top = (s: string) => document.querySelector(`.documents-step ${s}`)!.getBoundingClientRect();
      return { bulletin: top('.bulletin').bottom, list: top('.cards.pick').top };
    });
    expect(order.bulletin, 'bulletin above the list').toBeLessThanOrEqual(order.list);
    await expect(docsScreen.locator('.tag')).toHaveCount(0);
    await expect(docsScreen).not.toContainText('Relevant today');

    // Every row: name 17-18 px, topics and Reveals at 16 px, each on its own line.
    const rows = docsScreen.locator('.doc');
    await expect(rows).toHaveCount(PACKABLE.length);
    for (const [i, id] of PACKABLE.entries()) {
      const px = (el: import('@playwright/test').Locator) => el.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      const name = await px(rows.nth(i).locator('strong'));
      expect(name, `${id} name size`).toBeGreaterThanOrEqual(17);
      expect(name, `${id} name size`).toBeLessThanOrEqual(18);
      const details = await rows.nth(i).locator('.doc-detail').all();
      for (const d of details) expect(await px(d), `${id} detail size`).toBe(16);
      const reveals = rows.nth(i).locator('.doc-reveals');
      if (await reveals.count()) {
        const topics = await rows.nth(i).locator('.doc-topics').boundingBox();
        const below = await reveals.boundingBox();
        expect(below!.y, `${id}: Reveals on its own line under the topics`).toBeGreaterThanOrEqual(topics!.y + topics!.height - 1);
      }
    }
    // The bigger rows still fit with the one-line bulletins: six rows and Continue with no scroll.
    // The customs day's two sentences and the briefing's rules line (70r.3) cost about a row,
    // so there the list scrolls a little and says so, with Continue pinned in view.
    const scrolls = await page.evaluate(() => { const b = document.querySelector('.documents-step .setup-body')!; return b.scrollHeight - b.clientHeight; });
    if (also) {
      expect(scrolls, `packing list scrolls under the ${bulletin} bulletin`).toBeLessThanOrEqual(80);
      if (scrolls > 0) await expect(docsScreen.locator('.more-below')).toBeVisible();
    } else {
      expect(scrolls, `packing list scrolls under the ${bulletin} bulletin`).toBeLessThanOrEqual(0);
    }
    await stepFits(page, `documents, ${bulletin} bulletin`);
    expect(errors).toEqual([]);
  });
}
