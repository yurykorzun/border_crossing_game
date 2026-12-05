import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { knownLine, newRun, options } from '../src/game/engine';
import { SAMPLE_FILES } from '../src/game/carry';
import { CHECKS, ENCOUNTERS, INSPECTIONS } from '../src/game/content/encounters';
import { LEVELS, LEVEL_IDS, dealsCard } from '../src/game/content/levels';
import { CHARACTERS, CHARACTER_IDS, EVIDENCE_IDS } from '../src/game/content/world';
import { freshSave } from '../src/game/save';
import { own, t } from '../src/i18n';
import { en } from '../src/i18n/en';
import type { CheckId, RunState, Screen } from '../src/game/types';
import { CHECKPOINTS } from '../src/game/types';
import { openReturning, openSaved, pickArrival } from './returning';

// One full run on a phone-size screen: title → character → documents → begin → play by
// always taking the first enabled option → ending card.

const MAX_STEPS = 400;

async function noHorizontalScroll(page: Page, where: string) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, `horizontal scroll on ${where}`).toBeLessThanOrEqual(client);
}

test('plays a full run to an ending at 390x844', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(err.message));

  await openReturning(page);

  // Title
  await expect(page.locator('.title-screen')).toBeVisible();
  await noHorizontalScroll(page, 'title');
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);

  // Character: a tap selects, Continue moves on.
  await expect(page.getByRole('radio').first()).toBeVisible();
  await noHorizontalScroll(page, 'character pick');
  await page.getByRole('radio').first().click();
  await page.locator('.traveler-step .controls button.primary').click();

  // Documents: pack until Continue enables
  const cont = page.locator('.documents-step .controls button.primary');
  const docs = page.locator('.documents-step .doc');
  await expect(docs.first()).toBeVisible();
  await noHorizontalScroll(page, 'document pick');
  const docCount = await docs.count();
  for (let i = 0; i < docCount && !(await cont.isEnabled()); i++) await docs.nth(i).click();
  await expect(cont).toBeEnabled();
  await cont.click();

  // Mission card sets up the one clock: the last bus in 8 hours.
  const mission = page.locator('.begin-step .mission');
  await expect(mission).toContainText('Last bus leaves in 8 hours.');
  await expect(mission).not.toContainText('days of leave');
  await noHorizontalScroll(page, 'begin');
  await page.locator('.begin-step .controls button.primary').click();

  // Play
  const ending = page.locator('.ending-card');
  const reaction = page.locator('.panel.reaction');
  const waitingSkip = page.locator('.panel.waiting .skip');
  let previous = '';
  let lastReaction = '';
  let steps = 0;

  await expect(page.locator('main.run')).toBeVisible();

  // Time reads as hours until the last bus. Both routine passport cards have a 1-hour
  // option, so the first options screen shows a time cost on an answer's line.
  await expect(page.locator('.strip .stat.time')).toContainText('8 hours until the last bus');
  const timeChips: string[] = [];
  const cards: (AnswerCard & { step: number })[] = [];

  for (; steps < MAX_STEPS; steps++) {
    if (await ending.isVisible()) break;
    await noHorizontalScroll(page, `step ${steps}`);

    if (await reaction.isVisible()) {
      lastReaction = (await reaction.innerText()).trim();
      previous = 'reaction';
      await page.locator('main.run .controls button.primary').click();
    } else if (await waitingSkip.isVisible()) {
      previous = 'waiting';
      await page.locator('.panel.waiting').click();
    } else {
      const option = page.locator('main.run .controls button:enabled').first();
      // The waiting screen swaps its skip hint for buttons; give the screen a moment.
      await expect(option).toBeVisible();
      timeChips.push(...(await page.locator('main.run .consequence .part', { hasText: /: \d+ hours?$/ }).allInnerTexts()));
      cards.push(...(await answerCards(page)).map((c) => ({ ...c, step: steps })));
      previous = 'option';
      await option.click();
    }
  }

  expect(steps, 'run did not end').toBeLessThan(MAX_STEPS);
  expect(timeChips.length, 'time costs seen').toBeGreaterThan(0);
  // Each time cost names its event: "Lab test: 2 hours".
  for (const chip of timeChips) expect(chip).toMatch(/^\S.*: \d+ hours?$/);
  // Every answer card: the action row, then one consequence row, and no answer
  // outweighs another (colour marks the protected contact, never bold).
  expect(cards.length, 'answer cards seen').toBeGreaterThan(0);
  for (const c of cards) {
    const where = `step ${c.step}: ${c.rows.join(' / ')}`;
    expect(c.rows, where).toHaveLength(2);
    expect(c.rows.every((r) => r.trim() !== ''), where).toBe(true);
    expect(c.stacked, where).toBe(true);
  }
  expect(new Set(cards.map((c) => c.labelWeight)), 'action row weights').toEqual(new Set([cards[0].labelWeight]));
  expect(new Set(cards.flatMap((c) => c.lineWeights)), 'consequence row weights').toEqual(new Set([cards[0].lineWeights[0]]));
  await expect(ending).toBeVisible();
  await expect(ending.locator('h1')).not.toBeEmpty();
  await expect(page.locator('.ending .controls button.primary')).toBeVisible();
  await noHorizontalScroll(page, 'ending');

  // The last officer reaction showed right before the ending card (bug fixed 2026-11-07).
  expect(previous, 'screen before the ending card').toBe('reaction');
  expect(lastReaction).not.toBe('');

  expect(errors, 'console errors').toEqual([]);
});

interface AnswerCard {
  /** The text of each row: the button's direct children. */
  rows: string[];
  /** The consequence row sits below the action row. */
  stacked: boolean;
  labelWeight: string;
  /** The weight of every piece of text on the consequence row. */
  lineWeights: string[];
}

/** The answer cards on screen, as rows and font weights. */
async function answerCards(page: Page): Promise<AnswerCard[]> {
  return page.locator('main.run .controls button.choice').evaluateAll((buttons) =>
    buttons.map((b) => {
      const rows = [...b.children] as HTMLElement[];
      const [label, line] = rows;
      const pieces = line ? [line, ...line.querySelectorAll<HTMLElement>('.consequence-text, .part')] : [];
      return {
        // The space after a middot does not break (SEPARATOR_DRAWN), so read it as a plain space.
        rows: rows.map((r) => r.innerText.replace(/ /g, ' ')),
        stacked: !!label && !!line && line.getBoundingClientRect().top >= label.getBoundingClientRect().bottom,
        labelWeight: label ? getComputedStyle(label).fontWeight : '',
        lineWeights: pieces.map((el) => getComputedStyle(el).fontWeight),
      };
    }),
  );
}

/** Opens the run on a saved state, as a returning player would. */
async function openAt(page: Page, run: RunState) {
  await openSaved(page, { ...freshSave(), run });
  await expect(page.locator('main.run .controls button').first()).toBeVisible();
}

const lenaRun = () => newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });

test('after an answer: the reaction, what changed, and the next action', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const reaction = page.locator('main.run .panel.reaction');
  const next = page.locator('main.run .controls button.primary');

  // Within the checkpoint: the letter puts the address on file, and Continue stays.
  await openAt(page, { ...lenaRun(), screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 });
  await page.getByRole('button', { name: /Show your mother's letter/ }).click();
  await expect(reaction).toContainText('On record: Your family address.');
  await expect(next).toHaveText('Continue');

  // The last passport card (both core cards asked, the follow-up slot spent): the button walks on to customs.
  await openAt(page, { ...lenaRun(), screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 3, seen: ['p_host', 'p_purpose'] });
  await page.getByRole('button', { name: /Show your mother's letter/ }).click();
  await expect(reaction).toContainText('On record: Your family address.');
  await expect(next).toHaveText('Proceed to customs');
  await next.click();
  await expect(page.locator('main.run .queue-scene')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a contact who vouches: the story beat, then separate rows for what went on file and what it settled', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  // A short trip home with a pensioner's prescription: customs asks, and Lena's mother can confirm why she came.
  await openAt(page, { ...lenaRun(), claims: ['shortTrip'], screen: { kind: 'encounter', id: 'c_shortTrip' }, checkpoint: 1, slot: 1 });
  await page.getByRole('button', { name: /Ask him to call your mother/ }).click();
  const reaction = page.locator('main.run .panel.reaction');
  const beat = reaction.locator('.story-beat');
  const rows = reaction.locator('[data-line="changed"] li');
  await expect(beat).toHaveText('Your mother answers. He notes her address and who else lives there.');
  // Her address and the family go on file too. On a records day both reach the desks ahead,
  // which their known-facts line shows, so no row repeats them.
  await expect(rows).toHaveText([
    "Customs has your mother's number.",
    'On record: Your family address.', 'Noted: Your mother names another relative.',
  ]);
  // What her call resolves sits under them, apart.
  await expect(reaction.locator('[data-line="resolves"] li')).toHaveText([en['resolve.purpose']]);
  // Separate elements: the beat holds no result text, and the rows sit under it.
  await expect(beat).not.toContainText('verified');
  const beatBox = (await beat.boundingBox())!;
  const firstRow = (await rows.first().boundingBox())!;
  expect(firstRow.y, 'first result row below the beat').toBeGreaterThanOrEqual(beatBox.y + beatBox.height);
  await noHorizontalScroll(page, 'contact reaction');
  expect(errors).toEqual([]);
});

test('the passport and customs cards each say what the officer already knows', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const line = page.locator('main.run [data-known]');
  // Passport, first card: nothing has come out at this desk yet.
  const passport: RunState = { ...lenaRun(), reaction: null, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1, seen: ['p_purpose'] };
  await openAt(page, passport);
  await expect(line).toHaveCount(1);
  await expect(line).toHaveText('Nothing on your file yet.');
  // Customs, after a fact was confirmed at passport and shared: the line names it.
  const customs: RunState = {
    ...lenaRun(), reaction: null, screen: { kind: 'encounter', id: 'c_medicine' }, checkpoint: 1, slot: 1,
    seen: ['p_purpose', 'p_host', 'c_medicine'], facts: { ...lenaRun().facts, fatherCondition: ['passport', 'customs', 'interview'] },
  };
  const [part] = knownLine(customs);
  expect(part.key).toBe('known.fact.confirmed');
  await openAt(page, customs);
  await expect(line).toHaveText(t(part.key, part.vars));
  await expect(line).not.toHaveText('');
  await noHorizontalScroll(page, 'known-facts line');
  // A secondary inspection names the open issue it is about instead (4qd.11).
  const inspection: RunState = { ...lenaRun(), reaction: null, screen: { kind: 'inspection', id: 's_bag' }, checkpoint: 1, slot: 1, inspections: 1, seen: ['p_purpose', 'p_host', 's_bag'] };
  await openAt(page, inspection);
  await expect(line).toHaveText('Not verified yet: the prescription.');
  await noHorizontalScroll(page, 'inspection issue line');
  expect(errors).toEqual([]);
});

test('My story shows which desk knows each fact', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const reaction = page.locator('main.run .panel.reaction');

  // Accommodation bulletin: the letter puts her address on file at passport control, and the clerk phones customs.
  const run = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'accommodation', seed: 7 });
  await openAt(page, { ...run, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 });
  await page.getByRole('button', { name: /Show your mother's letter/ }).click();
  // On file and passed on in the same answer: one line names the fact once.
  await expect(reaction).toContainText('On record, passed to Customs: Your family address.');
  await page.locator('main.run .controls button.primary').click();

  await page.getByRole('button', { name: 'My story' }).click();
  const sheet = page.locator('dialog.sheet[open]');
  const row = sheet.locator('.record li[data-fact="familyAddress"]');
  await expect(row).toContainText('Your family address');
  // Found in the old records, not something new she told them.
  await expect(row.locator('.tier')).toHaveText('In the old records');
  // Passport control and customs know it; the interview does not.
  await expect(row.locator('.desks')).toHaveText('Passport control and Customs have this on file');
  await noHorizontalScroll(page, 'My story with desks');

  // Records first, then the messages so far, the biography below, every section one full-width column (2026-11-09 review).
  await expect(sheet.locator('h3')).toHaveText(['Your answers', 'Information recorded', 'Messages', 'People', 'Background']);
  const widths = await sheet.locator('.story-section').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
  expect(widths).toHaveLength(5);
  for (const w of widths) expect(w, 'My story section width').toBeGreaterThanOrEqual(300);
  // Each name starts with a capital, like every other entry on the sheet (9xq.9).
  await expect(sheet.locator('.people .name')).toHaveText(['Your mother', 'Your cousin Ilya']);
  // Each contact's abilities, from the table in src/game/content/world.ts.
  await expect(sheet.locator('.people .can')).toHaveText([
    'Can confirm: address, why you came, prescription',
    /^Can confirm: (a place to stay|a job offer abroad)$/,
  ]);
  expect(errors).toEqual([]);
});

// Every check reads the same: one plain line for what they are doing, one observation, the actions.
for (const check of Object.keys(CHECKS) as CheckId[]) {
  test(`the ${check} wait shows one plain line, one observation and the actions, with the header still on screen`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('./');
    const screen: Screen = { kind: 'wait', check, beats: [0, 1], shown: 2, resolved: { result: 'clear' }, asked: false };
    await openAt(page, { ...lenaRun(), screen, checkpoint: 1, slot: 1 });

    const panel = page.locator('main.run .panel.waiting');
    await expect(panel.locator('h2')).toHaveText(en[`check.${check}.title`]);
    // A check in stages ends on its observation instead of the last beat, and words its own answers.
    const staged = !!CHECKS[check].explain;
    await expect(panel.locator('p')).toHaveText([staged ? en[`check.${check}.observe.clear`] : en['beat.customs.1']]);
    // The old labels are gone: no "Waiting", no "Verification in progress", no check name.
    await expect(page.locator('main.run')).not.toContainText('Waiting');
    await expect(page.locator('main.run')).not.toContainText('Verification in progress');
    await expect(page.locator('main.run')).not.toContainText(/(Address|Medicine|Records) check|Phone search/);

    const buttons = page.locator('main.run .controls button');
    await expect(buttons.nth(0)).toHaveText(staged ? en[`check.${check}.wait.label`] : 'Wait for the result');
    await expect(buttons.nth(0)).toHaveClass(/wait-go/);
    const ask = buttons.nth(staged ? 2 : 1);
    if (staged) await expect(buttons.nth(1)).toContainText(en[`check.${check}.explain.label`]);
    await expect(ask).toContainText(staged ? en[`check.${check}.ask.label`] : 'Ask for an update');
    await expect(ask.locator('.consequence')).toHaveText('Your urgency goes on file');
    await expect(page.locator('.strip .stat.time')).toContainText('8 hours until the last bus');
    await expect(page.locator('.strip .scrutiny')).toContainText('Scrutiny');

    if (check === 'medicineLab') {
      // Asking puts the urgency on file and gives the hint, and the reaction says both.
      await buttons.nth(1).click();
      await expect(page.locator('main.run .panel.reaction')).toContainText('Noted: You\'re in a hurry.');
      await expect(page.locator('main.run .panel.reaction')).toContainText(en['check.medicineLab.hint.clear']);
      // The hint comes before the decision: back in the waiting room, with the result still to come.
      await page.locator('main.run .controls button.primary').click();
      await expect(buttons.nth(0)).toHaveText('Wait for the result');
      await expect(page.locator('main.run .controls')).not.toContainText('Ask for an update');
    }
    expect(errors).toEqual([]);
  });
}

test('a Home in time ending is a short result card that fits the screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  // One answer recorded at a desk, one only said aloud, and a fact two desks have, for the Border records sheet.
  const run: RunState = {
    ...lenaRun(), time: 5, checkpoint: 3, screen: { kind: 'ending' }, reaction: null, ending: 'homeInTime',
    claims: ['familyVisit', 'cashUnderLimit'], logged: { cashUnderLimit: ['customs'] }, facts: { familyAddress: ['customs', 'interview'] },
  };
  await openSaved(page, { ...freshSave(), run, endingsSeen: ['homeInTime'] });

  const card = page.locator('.ending-card');
  await expect(card).toBeVisible();
  await expect(page.locator('.ending .setup-title')).toHaveText('Purpose of Visit');
  await expect(card.locator('.outcome')).toHaveText('Crossing complete');
  await expect(card.locator('h1')).toHaveText('Home in time');
  // No opening line about the medicine or the contact: the summary shows both (rwf.10).
  await expect(card.locator('.kept')).toHaveCount(0);
  // Nothing went wrong and nothing came back later, so there is no consequence.
  await expect(card.locator('.cost')).toHaveCount(0);
  await expect(card.locator('.later')).toHaveCount(0);
  await expect(card.locator('.epilogue')).toHaveText(en['ending.homeInTime.body']);
  // Time left and the other stats sit in the run summary under the story.
  const rows = card.locator('.run-summary .result-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveText(/Time left at border exit\s*5 hours$/);
  await expect(rows.nth(1)).toHaveText(/Medicine\s*Kept/);
  await expect(rows.nth(2)).toHaveText(/Your cousin Ilya\s*Not named/);

  // The whole ending fits the phone: no page scroll, nothing cut off.
  await noHorizontalScroll(page, 'ending');
  const fits = await page.evaluate(() => {
    const main = document.querySelector('main.ending') as HTMLElement;
    return { doc: document.documentElement.scrollHeight <= window.innerHeight, main: main.scrollHeight <= main.clientHeight };
  });
  expect(fits, 'ending scrolls').toEqual({ doc: true, main: true });
  await expect(page.getByRole('button', { name: 'Continue to Departure', exact: true })).toBeInViewport();

  // See border records opens Border records alone: no epilogue, no costs, no biography.
  await page.getByRole('button', { name: 'See border records' }).click();
  const sheet = page.locator('dialog.sheet[open]');
  await expect(sheet.locator('h2')).toHaveText('Border records');
  await expect(sheet.locator('h3')).toHaveText(['Your answers', 'Information recorded']);
  // Each item written out with the desks that have it, and no ON FILE badge or help paragraph.
  await expect(sheet.locator('li[data-claim="cashUnderLimit"] .desks')).toHaveText('Recorded at Customs');
  await expect(sheet.locator('li[data-claim="familyVisit"] .desks')).toHaveText('Said aloud, not recorded');
  await expect(sheet.locator('li[data-fact="familyAddress"]')).toHaveText(/Your family address\s*In the old records\s*Customs and Security interview have this on file/);
  await expect(sheet.locator('.tag')).toHaveCount(0);
  await expect(sheet).not.toContainText('Each desk sees');
  const sizes = await sheet.locator('.record li > *').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
  for (const px of sizes) expect(px, 'records text size').toBeGreaterThanOrEqual(15);
  await expect(sheet).not.toContainText('visiting hours end');
  await expect(sheet).not.toContainText('Background');
  await expect(sheet.locator('.what-it-cost')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);

  // Choose a crossing goes back to the level list, then to picking a traveler.
  await page.getByRole('button', { name: 'Choose a crossing', exact: true }).click();
  await pickArrival(page);
  await expect(page.locator('.traveler-step')).toBeVisible();
  await expect(page.getByRole('radio').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('once the bus is out of reach, the card says so and finishes the crossing quickly', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  await openAt(page, { ...lenaRun(), time: 1, screen: { kind: 'encounter', id: 'c_cash' }, checkpoint: 1, slot: 1, seen: ['c_cash'] });
  await expect(page.locator('main.run .panel.ask')).toContainText('You will not make the bus now.');
  await page.getByRole('button', { name: 'Finish the crossing quickly' }).click();
  await expect(page.locator('main.run .panel.reaction')).toContainText('Nobody asks anything more.');
  await page.getByRole('button', { name: 'See how it ends' }).click();
  await expect(page.locator('.ending-card h1')).toHaveText('Too late');
  expect(errors).toEqual([]);
});

// No hours left at all: the bus left during the checks. Some hours but fewer than the trip:
// through, but after visiting hours. Each shows its own title, sentence and longer text.
for (const [time, text] of [[0, 'missedBus'], [1, 'tooLate']] as const) {
  test(`a Too late run with ${time} hours left shows the ${text} text on the ending card`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('./');
    const run: RunState = { ...lenaRun(), time, checkpoint: 2, screen: { kind: 'ending' }, reaction: null, ending: 'tooLate' };
    await openSaved(page, { ...freshSave(), run, endingsSeen: ['tooLate'] });

    const card = page.locator('.ending-card');
    await expect(card.locator('h1')).toHaveText(en[`ending.${text}.title`]);
    await expect(card.locator('.kept')).toHaveCount(0);
    await expect(card).toBeInViewport();
    await noHorizontalScroll(page, `${text} ending`);
    await expect(card.locator('.epilogue')).toHaveText(en[`ending.${text}.body`]);
    // The bus left without you: an empty stop under a streetlight, not the inside of the bus.
    const scene = page.locator('.ending-scene [role="img"]');
    await expect(scene).toHaveCount(1);
    await expect(scene).toBeVisible();
    if (text === 'missedBus') {
      await expect(scene).toHaveAttribute('data-scene', 'emptyStop');
      await expect(scene).toHaveAttribute('aria-label', en['scene.emptyStop']);
    } else await expect(scene).toHaveAttribute('data-scene', 'bus');
    expect(errors).toEqual([]);
  });
}

test('a Too late ending still lists the exposed mother, with no severity tag', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const run: RunState = {
    ...lenaRun(), time: 1, exposed: ['mother'], facts: { urgency: ['customs'] }, checkpoint: 3,
    screen: { kind: 'ending' }, reaction: null, ending: 'tooLate',
  };
  await openSaved(page, { ...freshSave(), run, endingsSeen: ['tooLate'] });

  const card = page.locator('.ending-card');
  await expect(card.locator('h1')).toHaveText('Too late');
  // The headline stays the same; the cost of the exposure is on the ending screen too,
  // as a heading and a line. What is on file has no line, because the records sheet lists it.
  const lines = card.locator('.costs li');
  await expect(lines).toHaveCount(1);
  await expect(lines.nth(0).locator('.cost-title')).toHaveText('The border calls your mother');
  await expect(lines.nth(0).locator('.cost-line')).toHaveText("She has to leave your father's bedside to answer questions.");
  await expect(card).not.toContainText(/on file now|Minor|Serious|Severe/);
  expect(errors).toEqual([]);
});

// The scene under Home in time is the reunion in the ward (rwf.10): your father asleep under
// the lamp, a chair pulled up beside him, not the medicine box in your hand.
test('the Home in time scene shows the hospital ward, not the medicine close-up', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  for (const character of ['lena', 'mark'] as const) {
    const loadout = character === 'lena' ? ['motherLetter', 'hotel', 'returnTicket'] as const : ['motherLetter', 'hotel', 'returnTicket', 'deed'] as const;
    const base = newRun({ character, loadout: [...loadout], bulletin: 'records', seed: 7 });
    const run: RunState = { ...base, time: 5, checkpoint: 3, screen: { kind: 'ending' }, reaction: null, ending: 'homeInTime' };
    await openSaved(page, { ...freshSave(), run, endingsSeen: ['homeInTime'] });
    const scene = page.locator('.ending-card .arrival .ending-scene [role="img"]');
    await expect(scene).toBeVisible();
    await expect(scene).toHaveAttribute('data-scene', 'ward');
    await expect(scene).toHaveAttribute('aria-label', en['scene.ward']);
    // The ward picture, the same for both travelers.
    await expect(scene.locator('img')).toHaveAttribute('src', /\/art\/ward\.webp$/);
    await expect.poll(() => scene.locator('img').evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
    const shot = await scene.screenshot();
    await info.attach(`ward-${character}.png`, { body: shot, contentType: 'image/png' });
    const box = (await scene.boundingBox())!;
    expect(box.height, 'scene height').toBeGreaterThanOrEqual(80);
  }
  expect(errors).toEqual([]);
});

// Every ending, each with something to lose, down to the worst case: the medicine lost,
// the protected contact named and the mother's address on file (pfi.13, pfi.9).
// Two get home with a beat days later as well (rwf.10): a statement a record disproved.
const disprovedCash: Partial<RunState> = { claims: ['cashUnderLimit'], logged: { cashUnderLimit: ['customs'] }, disproved: ['cashUnderLimit'] };
const endingCases: { name: string; run: () => RunState; worst: string; beat?: true }[] = [
  { name: 'homeInTime', worst: 'exposure.mother.call', run: () => ({ ...lenaRun(), time: 5, exposed: ['mother'], ending: 'homeInTime' }) },
  {
    name: 'homeInTime with a later beat', worst: 'exposure.mother.call', beat: true,
    run: () => ({ ...lenaRun(), time: 5, exposed: ['mother'], ...disprovedCash, facts: { cashCount: ['customs'] }, ending: 'homeInTime' }),
  },
  { name: 'tooLate', worst: 'exposure.mother.home', run: () => ({ ...lenaRun(), time: 1, exposed: ['mother'], facts: { familyAddress: ['interview'] }, flagged: ['familyAddress'], flaggedAt: { familyAddress: 'interview' }, ending: 'tooLate' }) },
  { name: 'missedBus', worst: 'ending.line.medicineLost', run: () => ({ ...lenaRun(), time: 0, medicine: false, ending: 'tooLate' }) },
  { name: 'turnedBack', worst: 'exposure.cousin.protected', run: () => ({ ...lenaRun(), time: 4, exposed: ['cousin'], withdrew: true, ending: 'turnedBack' }) },
  {
    name: 'homeAtCost, the worst case', worst: 'exposure.cousin.protected', beat: true,
    run: () => ({ ...lenaRun(), time: 5, medicine: false, exposed: ['mother', 'cousin'], ...disprovedCash, facts: { familyAddress: ['interview'], employer: ['passport'], urgency: ['customs'], cashCount: ['customs'] }, flagged: ['familyAddress'], flaggedAt: { familyAddress: 'interview' }, ending: 'homeAtCost' }),
  },
];
for (const c of endingCases) {
  test(`the ${c.name} ending reads title, arrival, what happened after, then the summary, with the next steps in view`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('./');
    const run: RunState = { ...c.run(), checkpoint: 3, screen: { kind: 'ending' }, reaction: null };
    await openSaved(page, { ...freshSave(), run });

    const card = page.locator('.ending-card');
    await expect(card.locator('h1')).toBeVisible();
    const worst = card.locator('.cost').first();
    await expect(worst).toHaveClass(/worst/);
    await expect(worst.locator('.cost-title')).toHaveText(en[`${c.worst}.title`]);
    await expect(worst.locator('.cost-line')).toHaveText(en[c.worst]);
    // A person harmed always comes with the reason, before what it did to them.
    if (c.worst.startsWith('exposure.')) await expect(worst.locator('.cost-reason')).not.toBeEmpty();
    // In reading order: the crossing result first (title, arrival scene and paragraph), then
    // what happened to the medicine and the relatives under the time heading, then what came
    // back later about what you disclosed, with the one line naming the choice behind it, then
    // the run summary with the time left.
    await expect(card.locator('.kept')).toHaveCount(0);
    await expect(card.locator('.later-heading')).toHaveText('The following morning');
    const order = ['h1', '.arrival .ending-scene', '.epilogue', '.later-heading', '.worst .cost-title', '.worst .cost-line', ...(c.beat ? ['.beat-when', '.beat-line', '.beat-reason'] : []), '.run-summary'];
    const tops: number[] = [];
    for (const sel of order) tops.push((await card.locator(sel).boundingBox())!.y);
    expect(tops, order.join(' > ')).toEqual([...tops].sort((a, b) => a - b));
    if (c.beat) {
      // Its own time heading, so "The following morning" stands only over the costs (dap.39).
      await expect(card.locator('.beat-when')).toHaveText(en['later.statement.when']);
      await expect(card.locator('.beat-line')).toHaveText('A letter asks you to come and explain your statement at Customs.');
      await expect(card.locator('.beat-reason')).toHaveText('Because Customs wrote down "My savings. It\'s under the limit", and a record says otherwise.');
      // The beat is a line after the crossing's result, which it leaves as it was.
      await expect(card.locator('h1')).toHaveText(en[`ending.${run.ending}.title`]);
    } else await expect(card.locator('.beat')).toHaveCount(0);
    await expect(card.locator('.run-summary .result-row').first()).toHaveText(new RegExp(`^Time left at border exit\\s*${run.time} hours?$`));
    // Story text at 17-18 px in the sans face, not monospace, at regular weight.
    for (const sel of ['.cost-line', '.epilogue', ...(c.beat ? ['.beat-line', '.beat-reason'] : [])]) {
      const style = await card.locator(sel).first().evaluate((el) => {
        const cs = getComputedStyle(el);
        return { size: parseFloat(cs.fontSize), family: cs.fontFamily, weight: cs.fontWeight };
      });
      expect(style.size, sel).toBeGreaterThanOrEqual(17);
      expect(style.size, sel).toBeLessThanOrEqual(18);
      expect(style.family, sel).not.toMatch(/mono/i);
      expect(style.weight, sel).toBe('400');
    }
    // No on-file count and no severity tag on any consequence.
    await expect(card).not.toContainText(/on file now|Minor|Serious|Severe/);
    await expect(card.locator('.tag')).toHaveCount(0);
    // The next steps are on screen without scrolling.
    const scrolled = await page.evaluate(() => ({ doc: window.scrollY, main: document.querySelector('main.ending')!.scrollTop }));
    expect(scrolled).toEqual({ doc: 0, main: 0 });
    for (const name of ['Retry Arrival', 'Choose a crossing', 'Continue to Departure']) await expect(page.getByRole('button', { name, exact: true }), name).toBeInViewport({ ratio: 1 });
    await noHorizontalScroll(page, `${c.name} ending`);
    // The sheet button names the sheet it opens (pfi.18).
    await expect(page.getByRole('button', { name: "See what's on file" })).toHaveCount(0);
    await page.getByRole('button', { name: 'See border records' }).click();
    await expect(page.locator('dialog.sheet[open] h2')).toHaveText('Border records');
    expect(errors).toEqual([]);
  });
}

// The counter scene keeps one box on the run screen: answering does not let the officer
// grow into the space the buttons freed (2026-11-09 screenshot review). The box gives
// way first when the answers need the room.
const sceneBox = (page: Page) => page.locator('main.run .scene').evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { top: Math.round(r.top), height: Math.round(r.height) };
});

test('the interview scene keeps its top and height through question, reaction and next question', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  await openAt(page, { ...lenaRun(), reaction: null, screen: { kind: 'encounter', id: 'i_water' }, checkpoint: 2, slot: 0, seen: ['i_water'] });
  const question = page.locator('main.run .panel.ask .question');
  const first = (await question.innerText()).trim();
  const asked = await sceneBox(page);
  expect(asked.height, 'scene height on the question').toBeGreaterThanOrEqual(180);
  expect(asked.height, 'scene height on the question').toBeLessThanOrEqual(220);

  await page.locator('main.run .controls button.choice:enabled').first().click();
  await expect(page.locator('main.run .panel.reaction')).toBeVisible();
  expect(await sceneBox(page), 'scene on the reaction').toEqual(asked);

  await page.locator('main.run .controls button.primary').click();
  await expect(question).toBeVisible();
  expect((await question.innerText()).trim(), 'a new question').not.toBe(first);
  expect(await sceneBox(page), 'scene on the next question').toEqual(asked);
  expect(errors).toEqual([]);
});

// Every card with three answers, for every traveler: the tallest one is not always the
// one with the longest question (i_employer's answers wrap more than c_host's), so each
// card is measured rather than picked by text length.
test('with three answers, every card keeps every answer on screen, and the scene shrinks first', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const cards: { run: RunState; name: string }[] = [];
  // Each level's own cards, and Departure's with a carried file, so the file line under
  // the question (fileLine()) takes its room as it does in play.
  for (const level of LEVEL_IDS) for (const id of CHARACTER_IDS) {
    const file = LEVELS[level].readsFile ? SAMPLE_FILES[id] : undefined;
    const base = newRun({ level, character: id, loadout: EVIDENCE_IDS.slice(0, CHARACTERS[id].evidenceSlots), bulletin: 'records', seed: 7, file });
    const screens: [Screen, number][] = [
      ...ENCOUNTERS.map((e): [Screen, number] => [{ kind: 'encounter', id: e.id }, e.checkpoint === 'followup' ? 2 : CHECKPOINTS.indexOf(e.checkpoint)]),
      ...INSPECTIONS.map((i): [Screen, number] => [{ kind: 'inspection', id: i.id }, 2]),
    ];
    for (const [screen, checkpoint] of screens) {
      const card = (screen as { id: string }).id;
      if (!dealsCard(base, card)) continue;
      const run: RunState = { ...base, reaction: null, screen, checkpoint, slot: 1, seen: [card] };
      if (options(run).length === 3) cards.push({ run, name: `${level} ${id} ${card}` });
    }
  }
  expect(cards.length, 'cards with three answers').toBeGreaterThan(0);
  expect(cards.filter((c) => c.run.file).length, 'Departure cards with three answers').toBeGreaterThan(0);

  // At the default text size, and at a larger one where the answers wrap more.
  const viewport = page.viewportSize()!.height;
  const below: string[] = [];
  let tallest = { name: '', scene: 0, lowest: 0 };
  for (const fontSize of ['16px', '20px']) {
    for (const card of cards) {
      await openAt(page, card.run);
      await page.addStyleTag({ content: `html { font-size: ${fontSize}; }` });
      const scene = await sceneBox(page);
      const lowest = await page.locator('main.run .controls button').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
      if (lowest > viewport) below.push(`${card.name} at ${fontSize}: ${lowest}px`);
      expect(scene.height, `scene height for ${card.name} at ${fontSize}`).toBeLessThanOrEqual(220);
      if (fontSize === '20px' && lowest > tallest.lowest) tallest = { name: card.name, scene: scene.height, lowest };
    }
  }
  expect(below, 'answers below the screen').toEqual([]);
  // The card that needs the most room got it by giving up scene height.
  expect(tallest.scene, `the scene gave up height at 20px on ${tallest.name}`).toBeLessThan(180);
  expect(errors).toEqual([]);
});

// The supervisor is painted into an edit of each counter picture (9xq.8), and the open suitcase
// into a further edit of those for a bag search (9xq.11), not drawn over it, so the picture
// itself says she is there and the bag is open.
test('the bag search scene has an open suitcase, and the supervisor comes in for an inspection', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const picture = (name: string) => page.locator(`main.run .scene [data-scene="${name}"] img`);
  const scene = page.locator('main.run .scene [data-scene="customs"]');
  // Another inspection has her in the picture with the bag still shut.
  await openAt(page, { ...lenaRun(), reaction: null, screen: { kind: 'inspection', id: 's_supervisor' }, checkpoint: 1, slot: 1 });
  await expect(picture('customs')).toHaveAttribute('src', /\/art\/customssupervisor\.webp$/);
  // The bag search can be dealt at any checkpoint, so every scene has her and the suitcase open
  // in it; at customs without the medicine there is no box on the table.
  const cases = [
    { checkpoint: 0, name: 'passport', medicine: true, art: 'boothsearch' },
    { checkpoint: 1, name: 'customs', medicine: true, art: 'customssearch' },
    { checkpoint: 1, name: 'customs', medicine: false, art: 'customsawaysearch' },
    { checkpoint: 2, name: 'interview', medicine: true, art: 'interviewsearch' },
  ] as const;
  for (const c of cases) {
    await openAt(page, { ...lenaRun(), medicine: c.medicine, reaction: null, screen: { kind: 'inspection', id: 's_bag' }, checkpoint: c.checkpoint, slot: 1 });
    await expect(picture(c.name), c.name).toHaveAttribute('src', new RegExp(`/art/${c.art}\\.webp$`));
    await expect.poll(() => picture(c.name).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), c.name).toBe(true);
    // Nothing is drawn over the painting for the search.
    await expect(page.locator(`main.run .scene [data-scene="${c.name}"] svg *`), c.name).toHaveCount(0);
  }
  // No sprite stands in for her or the suitcase any more.
  await expect(page.locator('main.run .scene [data-name="supervisor"]')).toHaveCount(0);
  await expect(page.locator('main.run .scene [data-name="open suitcase"]')).toHaveCount(0);
  // An ordinary customs card has neither.
  await openAt(page, { ...lenaRun(), reaction: null, screen: { kind: 'encounter', id: 'c_medicine' }, checkpoint: 1, slot: 1 });
  await expect(scene).toBeVisible();
  await expect(picture('customs')).toHaveAttribute('src', /\/art\/customs\.webp$/);
  expect(errors).toEqual([]);
});

// A check takes your passport or box off the counter (67a.19). The picture paints them, so the
// scene switches to an edit of the same picture without them: every checkpoint, card or wait,
// with and without the medicine.
test('a check takes your passport or box off the counter picture, and customs stays without the box once it is confiscated', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const wait: Screen = { kind: 'wait', check: 'medicineLab', beats: [0, 1], shown: 2, resolved: { result: 'clear' }, asked: false };
  const card = (id: string): Screen => ({ kind: 'encounter', id });
  const cases = [
    { checkpoint: 0, name: 'passport', screen: card('p_purpose'), medicine: true, art: 'booth' },
    { checkpoint: 0, name: 'passport', screen: wait, medicine: true, art: 'boothaway' },
    { checkpoint: 0, name: 'passport', screen: card('p_purpose'), medicine: false, art: 'booth' },
    { checkpoint: 1, name: 'customs', screen: card('c_medicine'), medicine: true, art: 'customs' },
    { checkpoint: 1, name: 'customs', screen: wait, medicine: true, art: 'customsaway' },
    { checkpoint: 1, name: 'customs', screen: card('c_medicine'), medicine: false, art: 'customsaway' },
    { checkpoint: 1, name: 'customs', screen: wait, medicine: false, art: 'customsaway' },
    { checkpoint: 2, name: 'interview', screen: card('i_family'), medicine: true, art: 'interview' },
    { checkpoint: 2, name: 'interview', screen: wait, medicine: true, art: 'interview' },
  ] as const;
  for (const c of cases) {
    const where = `${c.name}, ${c.screen.kind}, medicine ${c.medicine}`;
    await openAt(page, { ...lenaRun(), medicine: c.medicine, reaction: null, screen: c.screen, checkpoint: c.checkpoint, slot: 1 });
    const scene = page.locator(`main.run .scene [role="img"][data-scene="${c.name}"]`);
    await expect(scene, where).toHaveAttribute('aria-label', t(`scene.${c.name}`));
    await expect(scene.locator('img'), where).toHaveAttribute('src', new RegExp(`/art/${c.art}\\.webp$`));
    await expect.poll(() => scene.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), where).toBe(true);
  }
  expect(errors).toEqual([]);
});

// "Why now?" with the letter and the hospital note packed: one "Show a document" answer
// opens both under the same question, each with its own cost line, and Back to answers
// returns to the card. Both phone heights, so the way back is never below the screen.
for (const height of [844, 667]) {
  test(`at 390x${height} the document list shows both documents and the way back on screen`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setViewportSize({ width: 390, height });
    await page.goto('./');
    const run = newRun({ character: 'lena', loadout: ['motherLetter', 'hospitalNote', 'employerLetter'], bulletin: 'records', seed: 7 });
    await openAt(page, { ...run, reaction: null, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 });
    const answers = page.locator('main.run .controls button.choice');
    await expect(answers).toHaveCount(3);
    await expect(answers.first()).toHaveText(/Show a document\s*2 documents fit/);

    await answers.first().click();
    const question = (await page.locator('main.run .question').innerText()).trim();
    expect(question).toContain('Why now?');
    expect((await answerCards(page)).map((c) => c.rows)).toEqual([
      ["Show your mother's letter", 'Uses letter · Reveals her address'],
      ['Show the hospital note', "Uses note · Reveals your father's condition"],
    ]);
    const back = page.locator('main.run .controls button.back-to-answers');
    await expect(back).toHaveText('Back to answers');
    const lowest = await page.locator('main.run .controls button').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
    expect(lowest, 'the last button below the screen').toBeLessThanOrEqual(height);
    await noHorizontalScroll(page, `the document list at 390x${height}`);
    await page.screenshot({ path: `test-results/document-list-390x${height}.png` });

    await back.click();
    await expect(answers).toHaveCount(3);
    await expect(answers.first()).toHaveText(/Show a document/);
    expect(errors).toEqual([]);
  });
}
