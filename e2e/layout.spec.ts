import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { chooseAction, newRun, options } from '../src/game/engine';
import { playStep, tryStep } from '../src/game/play';
import { playRun, setupFor } from '../src/game/bots';
import { t } from '../src/i18n';
import { CHECKS, ENCOUNTERS, INSPECTIONS } from '../src/game/content/encounters';
import { BULLETINS, CHARACTERS, CHARACTER_IDS, EVIDENCE_IDS, MISSION_MIN_TIME, START_TIME } from '../src/game/content/world';
import { SAVE_KEY, freshSave } from '../src/game/save';
import type { ClaimId, RunState, Screen } from '../src/game/types';
import { CHECKPOINTS } from '../src/game/types';
import { continueTraveler, openReturning, openSaved, pickArrival, pickDestination } from './returning';
import { SAMPLE_FILES } from '../src/game/carry';

// The run screen at 390x844, a border counter: the header says where you stand, the
// scene and the question sit in the middle with the question right on top of the
// answers, and the tray stays at the bottom. Everything fits with no page scroll.

const MAX_GAP = 16;
/** The question sits right on top of its answers. */
const MAX_QUESTION_GAP = 24;

async function measure(page: Page) {
  return page.evaluate(() => {
    const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null;
    const scene = box('main.run .scene');
    const panel = box('main.run .panel');
    const buttons = [...document.querySelectorAll('main.run .controls button, main.run .tools button')]
      .map((b) => b.getBoundingClientRect().bottom);
    const question = box('main.run .ask .question');
    const firstAnswer = box('main.run .controls button');
    return {
      questionGap: question && firstAnswer ? firstAnswer.top - question.bottom : null,
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      gap: scene && panel ? panel.top - scene.bottom : null,
      lowestButton: Math.max(...buttons),
      viewport: window.innerHeight,
    };
  });
}

async function expectFits(page: Page, where: string, card = false) {
  const m = await measure(page);
  if (card) {
    expect(m.questionGap, `question on ${where}`).not.toBeNull();
    expect(m.questionGap!, `question-to-answer gap on ${where}`).toBeLessThanOrEqual(MAX_QUESTION_GAP);
  }
  expect(m.pageScroll, `page scroll on ${where}`).toBeLessThanOrEqual(0);
  expect(m.gap, `scene-to-dialogue gap on ${where}`).not.toBeNull();
  expect(m.gap!, `scene-to-dialogue gap on ${where}`).toBeLessThanOrEqual(MAX_GAP);
  expect(m.lowestButton, `a button below the screen on ${where}`).toBeLessThanOrEqual(m.viewport);
}

test('run screen: strip, scrutiny sheet, settings sheet and fit at 390x844', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);

  // Mark starts with 1 scrutiny.
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('mark')).click();
  await continueTraveler(page);
  const cont = page.locator('.documents-step .controls button.primary');
  const docs = page.locator('.documents-step .doc');
  for (let i = 0; !(await cont.isEnabled()); i++) await docs.nth(i).click();
  await cont.click();
  await page.locator('.begin-step .controls button.primary').click();

  const strip = page.locator('main.run .strip');
  await expect(strip).toContainText('1 / 3 · In the queue');
  // The first queue: three phone messages, two lines in the queue, then the booth.
  await expectFits(page, 'first queue');
  for (let i = 0; i < 4; i++) await page.locator('main.run .controls button.primary').click();
  await expectFits(page, 'end of the first queue');
  await page.getByRole('button', { name: 'Approach the booth' }).click();
  await expect(strip).toContainText('1 / 3 · Passport control');
  const scrutiny = strip.getByRole('button', { name: 'Scrutiny 1/3' });
  await expect(scrutiny).toBeVisible();
  await expect(strip).not.toContainText('Noticed');
  await expectFits(page, 'first question', true);

  // Tapping scrutiny explains it in a sheet.
  await scrutiny.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('how closely the officers are watching you');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();

  // Shorter waits, sound and reduced motion live in Settings, not on the run screen.
  await expect(page.locator('main.run').getByText('Shorter waits')).toBeHidden();
  await page.locator('main.run .tools').getByRole('button', { name: 'Settings' }).click();
  await expect(dialog).toBeVisible();
  const shorter = dialog.getByRole('checkbox', { name: 'Shorter waits' });
  await expect(shorter).not.toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Sound' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Reduce motion' })).not.toBeChecked();
  // The AI disclosure for the pictures (FLUX licence 2.e) is the sheet's last line.
  await expect(dialog.locator('.settings > :last-child')).toHaveText(t('ui.artCredit'));
  await shorter.check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), SAVE_KEY);
  expect(saved.settings.reduceWait).toBe(true);

  // The tray holds My story, Evidence and a gear-only Settings.
  await expect(page.locator('main.run .tools button')).toHaveText([/My story/, /Evidence/, '']);
  expect(errors).toEqual([]);
});

test('the run header, the tray and its pixel icons, at the first checkpoint', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);

  // Lena starts with no scrutiny.
  await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
  await continueTraveler(page);
  const cont = page.locator('.documents-step .controls button.primary');
  const docs = page.locator('.documents-step .doc');
  for (let i = 0; !(await cont.isEnabled()); i++) await docs.nth(i).click();
  await cont.click();
  await page.locator('.begin-step .controls button.primary').click();
  for (let i = 0; i < 4; i++) await page.locator('main.run .controls button.primary').click();
  await page.getByRole('button', { name: 'Approach the booth' }).click();

  const run = page.locator('main.run');
  const strip = run.locator('.strip');
  await expect(strip.locator('.goal')).toHaveText('Reach the hospital');
  await expect(strip).toContainText('8 hours until the last bus');
  await expect(strip.locator('.stat.time .amber')).toHaveText('8 hours');
  await expect(strip).toContainText('Scrutiny 0/3');
  await expect(strip.locator('.progress-label')).toHaveText('1 / 3 · Passport control');
  await expect(strip.locator('.progress-label .amber')).toHaveText('1 / 3');
  await expect(strip.locator('.time-bar i')).toHaveAttribute('style', /width: 100%/);
  // The white mark on the bar has a visible label: the travel reserve from the level data.
  await expect(strip.locator('.reserve-label')).toBeVisible();
  await expect(strip.locator('.reserve-label')).toHaveText(`${MISSION_MIN_TIME} hours to the station`);
  // Scrutiny is an outlined button with an info icon that opens its sheet, not a dotted underline.
  const scrutiny = strip.getByRole('button', { name: 'Scrutiny 0/3' });
  await expect(scrutiny.locator('svg.icon-info')).toBeVisible();
  await expect(scrutiny).toHaveCSS('border-top-style', 'solid');
  await expect(scrutiny.locator('.scrutiny-text')).toHaveCSS('text-decoration-line', 'none');
  await scrutiny.click();
  await expect(page.getByRole('dialog')).toContainText('how closely the officers are watching you');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  // The game name stays on the setup screens.
  await expect(run).not.toContainText('Purpose of Visit');

  // The tray: Settings is a gear with a name, narrower than the other two; Evidence counts the cards in hand.
  const tools = run.locator('.tools');
  const story = tools.getByRole('button', { name: 'My story' });
  const evidence = tools.getByRole('button', { name: /^Evidence/ });
  const settings = tools.getByRole('button', { name: 'Settings', exact: true });
  await expect(settings).toHaveText('');
  await expect(evidence).toHaveAccessibleName(`Evidence ${CHARACTERS.lena.evidenceSlots}`); // the count is a corner badge, read after the label
  const width = async (l: typeof story) => (await l.boundingBox())!.width;
  expect(await width(settings)).toBeLessThan(await width(story));
  expect(await width(settings)).toBeLessThan(await width(evidence));

  // Every icon in the header and the tray is drawn on a pixel grid.
  const icons = run.locator('.strip svg, .tools svg');
  await expect(icons).toHaveCount(5);
  for (const icon of await icons.all()) await expect(icon).toHaveAttribute('shape-rendering', 'crispEdges');

  // A 1-hour answer takes the header to 7 hours and shortens the time bar.
  const oneHour = run.locator('.controls button.choice', { has: page.locator('.consequence .part', { hasText: /: 1 hour$/ }) }).first();
  await oneHour.click();
  await expect(strip).toContainText('7 hours until the last bus');
  await expect(strip.locator('.time-bar i')).toHaveAttribute('style', /width: 87\.5%/);
  expect(errors).toEqual([]);
});

/** Where the time bar and its reserve mark sit, and the clock group they belong to. */
async function timeBar(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector('main.run .strip .time-bar')!;
    const mark = bar.querySelector('.reserve')!.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    return {
      inClock: !!bar.closest('.stat.time')?.querySelector('.stat-label.hours'),
      left: b.left,
      width: b.width,
      mark: mark.left + mark.width / 2,
    };
  });
}

test('in a secondary inspection the header names it with the checkpoint, and the time bar sits on the clock with the travel reserve marked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  const strip = page.locator('main.run .strip');

  for (const [travel, cp] of [[MISSION_MIN_TIME, 1], [5, 2]] as const) {
    await openAt(page, { ...base, reaction: null, screen: { kind: 'inspection', id: INSPECTIONS[0].id }, checkpoint: cp, slot: 1, time: 6, travel });
    const name = cp === 1 ? 'Customs' : 'Security interview';
    // Checkpoint and phase on one line, the clock and scrutiny below it.
    await expect(strip.locator('.progress-label')).toHaveText(`${cp + 1} / 3 · ${name} · Secondary inspection`);
    const label = (await strip.locator('.progress-label').boundingBox())!;
    const lineHeight = await strip.locator('.progress-label').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(label.height, `${name}: checkpoint and phase on one line`).toBeLessThan(lineHeight * 1.5);
    const clock = (await strip.locator('.stat.time').boundingBox())!;
    const scrutiny = (await strip.locator('.scrutiny').boundingBox())!;
    expect(clock.y, 'clock below the checkpoint line').toBeGreaterThanOrEqual(label.y + label.height);
    expect(scrutiny.y, 'scrutiny below the checkpoint line').toBeGreaterThanOrEqual(label.y + label.height);
    // The bar is part of the clock group and its reserve mark is at travel / start hours.
    const bar = await timeBar(page);
    expect(bar.inClock, 'time bar in the clock group').toBe(true);
    expect(Math.abs(bar.mark - (bar.left + (bar.width * travel) / START_TIME)), `reserve mark at ${travel} hours`).toBeLessThanOrEqual(2);
    await expect(strip.locator('.time-bar i')).toHaveAttribute('style', /width: 75%/);
  }
  // The red stripe stays on the inspection card.
  await expect(page.locator('main.run .panel.inspection')).toHaveCSS('border-left-width', '6px');
  await expectFits(page, 'secondary inspection', true);
  expect(errors).toEqual([]);
});

/** Every card and every finished waiting room, for each character: the crowded states. */
function crowdedStates(): { name: string; run: RunState; card: boolean }[] {
  const out: { name: string; run: RunState; card: boolean }[] = [];
  for (const id of CHARACTER_IDS) {
    const base = newRun({ character: id, loadout: EVIDENCE_IDS.slice(0, CHARACTERS[id].evidenceSlots), bulletin: 'records', seed: 7 });
    const at = (screen: Screen, checkpoint: number): RunState => ({ ...base, reaction: null, screen, checkpoint, slot: 1 });
    for (const e of ENCOUNTERS) {
      const cp = e.checkpoint === 'followup' ? 2 : CHECKPOINTS.indexOf(e.checkpoint);
      out.push({ name: `${id} ${e.id}`, run: at({ kind: 'encounter', id: e.id }, cp), card: true });
    }
    // With the longest claim it can remind you of on file, so the reminder line shows (dap.17).
    for (const i of INSPECTIONS) {
      const claim = [...i.remind].sort((a, b) => t(`claim.${b}`).length - t(`claim.${a}`).length)[0];
      out.push({ name: `${id} ${i.id}`, run: { ...at({ kind: 'inspection', id: i.id }, 1), claims: [claim] }, card: true });
    }
    for (const c of Object.values(CHECKS)) {
      const beats = Array.from({ length: c.beats }, (_, n) => n);
      const screen: Screen = { kind: 'wait', check: c.id, beats, shown: beats.length, resolved: { result: 'clear' }, asked: false };
      out.push({ name: `${id} wait ${c.id}`, run: at(screen, 1), card: false });
    }
  }
  return out;
}

/** Opens the run on a saved state, as a returning player would. */
async function openAt(page: Page, run: RunState) {
  await openSaved(page, { ...freshSave(), run });
  await expect(page.locator('main.run .controls button').first()).toBeVisible();
}

/** Every answer's consequence line is on screen, inside its button and not cut off. */
async function expectLinesVisible(page: Page, where: string) {
  const lines = page.locator('main.run .controls button .consequence');
  const viewport = page.viewportSize()!;
  for (const line of await lines.all()) {
    await expect(line, where).toBeVisible();
    const box = (await line.boundingBox())!;
    expect(box.y + box.height, `a line below the screen on ${where}`).toBeLessThanOrEqual(viewport.height);
    expect(box.x + box.width, `a line off the side on ${where}`).toBeLessThanOrEqual(viewport.width);
    const clipped = await line.evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    expect(clipped, `a clipped line on ${where}`).toBe(false);
  }
}

test('the passport question: answers as speech or an action, one icon and one line each', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  await openAt(page, { ...base, reaction: null, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 });

  const answers = page.locator('main.run .controls button.choice');
  await expect(answers).toHaveCount(3);
  await expect(answers.locator('.choice-label')).toHaveText([
    "Show your mother's letter",
    '"My family needs me here."',
    '"No reason, a short trip."',
  ]);
  await expect(answers.locator('.consequence-text')).toHaveText([
    'Uses letter · Reveals her address',
    'Register check: 1 hour',
    'Recorded as your reason for coming back',
  ]);
  for (const answer of await answers.all()) {
    await expect(answer.locator('svg')).toHaveCount(1);
    await expect(answer.locator('svg')).toHaveAttribute('shape-rendering', 'crispEdges');
  }
  // The hour names what it is spent on; nothing on this card is red.
  await expect(answers.nth(1).locator('.part')).toHaveText(['Register check: 1 hour']);
  await expect(page.locator('main.run .part.red')).toHaveCount(0);
  await expectFits(page, 'passport question', true);
  await expectLinesVisible(page, 'passport question');
  expect(errors).toEqual([]);
});

/** WCAG relative luminance and contrast ratio of two rgb()/rgba() colours (alpha ignored). */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = c.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// An answer you cannot take (9xq.6): no paper card, so it reads as inactive at a glance,
// and its text still reads at WCAG AA against what it sits on.
test('a disabled answer looks clearly inactive next to an enabled one, and its text keeps 4.5:1', async ({ page }) => {
  await page.goto('./');
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  // The photo question: Lena packed nothing for it, so Show a document is disabled.
  await openAt(page, { ...base, reaction: null, screen: { kind: 'encounter', id: 'p_photo' }, checkpoint: 0, slot: 1 });
  await expect(page.locator('main.run .controls button.choice:disabled')).toHaveCount(1);
  await expect(page.locator('main.run .controls button.choice:enabled').first()).toBeVisible();

  const m = await page.evaluate(() => {
    const opaque = (el: Element | null): string => {
      for (; el; el = el.parentElement) {
        const bg = getComputedStyle(el).backgroundColor;
        if (!/rgba\(.*,\s*0\)$/.test(bg) && bg !== 'transparent') return bg;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const on = document.querySelector('main.run .controls button.choice:enabled')!;
    const off = document.querySelector('main.run .controls button.choice:disabled')!;
    const texts = [...off.querySelectorAll('.choice-label, .consequence-text .part')].map((e) => getComputedStyle(e).color);
    return { onBg: opaque(on), offBg: opaque(off), offOpacity: Number(getComputedStyle(off).opacity), texts };
  });
  // The stated margin: the disabled answer's background differs from an enabled card's by at
  // least 3:1, so it is not one more cream card (paper against --paper-2 was 1.1:1).
  expect(contrast(m.onBg, m.offBg), `enabled ${m.onBg} against disabled ${m.offBg}`).toBeGreaterThanOrEqual(3);
  // Opacity is not how it says so, since that would also fade the text.
  expect(m.offOpacity).toBe(1);
  expect(m.texts.length).toBeGreaterThanOrEqual(2);
  for (const c of m.texts) expect(contrast(c, m.offBg), `disabled text ${c} on ${m.offBg}`).toBeGreaterThanOrEqual(4.5);
});

test('the security interview with three answers fits at 390x844 with every line visible', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  let seen = 0;
  for (const id of CHARACTER_IDS) {
    const base = newRun({ character: id, loadout: EVIDENCE_IDS.slice(0, CHARACTERS[id].evidenceSlots), bulletin: 'records', seed: 7 });
    for (const e of ENCOUNTERS.filter((x) => x.checkpoint === 'interview' || x.checkpoint === 'followup')) {
      await openAt(page, { ...base, reaction: null, screen: { kind: 'encounter', id: e.id }, checkpoint: 2, slot: 1 });
      const answers = page.locator('main.run .controls button.choice');
      if ((await answers.count()) !== 3) continue;
      seen++;
      const where = `${id} ${e.id}`;
      await expect(answers.locator('.consequence'), where).toHaveCount(3);
      for (const answer of await answers.all()) await expect(answer.locator('svg'), where).toHaveCount(1);
      await expectFits(page, where, true);
      await expectLinesVisible(page, where);
    }
  }
  expect(seen, 'interview cards with three answers').toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

// The answer that lets an inspection run: its progression, the reaction and the
// longest of its three results, with the change rows under them (dap.17).
test('an inspection let run fits at 390x844 with its build-up and result', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  let seen = 0;
  for (const id of CHARACTER_IDS) {
    const base = newRun({ character: id, loadout: EVIDENCE_IDS.slice(0, CHARACTERS[id].evidenceSlots), bulletin: 'customs', seed: 7 });
    for (const i of INSPECTIONS) {
      const runs = i.approaches.find((a) => a.runs)!;
      for (const claims of [[], ...i.remind.map((c) => [c])] as ClaimId[][]) {
        const card: RunState = { ...base, reaction: null, screen: { kind: 'inspection', id: i.id }, checkpoint: 1, slot: 1, claims };
        const opt = options(card).find((o) => o.approach.id === runs.id && !o.blocked);
        if (!opt) continue;
        const run = playStep(card, chooseAction(opt));
        if (!run.reaction?.some((r) => r.key.startsWith(`insp.${i.id}.result.`))) continue;
        const where = `${id} ${i.id} ${run.reaction.at(-1)?.key}`;
        await openSaved(page, { ...freshSave(), run });
        await expect(page.locator('main.run .reaction'), where).toContainText(t(`insp.${i.id}.step.1`));
        await expectFits(page, where);
        // The result line, last of the build-up, is on screen and not scrolled out of its panel.
        const result = page.locator('main.run .reaction p.said').last();
        await expect(result, where).toHaveText(t(run.reaction.at(-1)!.key));
        const box = (await result.boundingBox())!;
        const panel = (await page.locator('main.run .reaction').boundingBox())!;
        expect(box.y + box.height, `result below the screen on ${where}`).toBeLessThanOrEqual(page.viewportSize()!.height);
        expect(box.y + box.height, `result clipped on ${where}`).toBeLessThanOrEqual(panel.y + panel.height + 1);
        seen++;
      }
    }
  }
  expect(seen).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('every card and waiting room fits at 390x844 with no page scroll', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const weights = new Set<string>();
  for (const { name, run, card } of crowdedStates()) {
    await openSaved(page, { ...freshSave(), run });
    await expect(page.locator('main.run .controls button').first(), name).toBeVisible();
    await expectFits(page, name, card);
    await expectLinesVisible(page, name);
    if (run.screen.kind === 'inspection') await expect(page.locator('main.run [data-remind]'), name).toBeVisible();
    // Each answer card: an action row and one consequence row, and the consequence text
    // in one weight on every card, contacts included (colour marks the protected one).
    const answers = await page.locator('main.run .controls button.choice').evaluateAll((buttons) =>
      buttons.map((b) => ({
        rows: [...b.children].map((r) => r.className.split(' ')[0]),
        weights: [...b.querySelectorAll('.consequence-text, .part')].map((el) => getComputedStyle(el).fontWeight),
      })),
    );
    for (const a of answers) {
      expect(a.rows, name).toEqual(['choice-label', 'consequence']);
      a.weights.forEach((w) => weights.add(w));
    }
  }
  expect([...weights], 'consequence row weights across every card').toHaveLength(1);
  expect(errors).toEqual([]);
});

// ── Scenes (src/ui/art): one per checkpoint, named for screen readers, and the counter
// changes after you act. The traveler, packing and ending screens each have one too. Each
// is a generated picture from this origin's public/art/ (6j7.2), named as the drawn scene was.

/** One named scene in `where`: role img with its old label, showing /art/<art>.webp, loaded, with its size set. */
async function expectPicture(page: Page, where: string, art: string, label: string) {
  const scene = page.locator(`${where} [role="img"]`);
  await expect(scene, art).toHaveCount(1);
  await expect(scene, art).toBeVisible();
  await expect(scene, art).toHaveAttribute('aria-label', label);
  const img = scene.locator('img');
  await expect(img, art).toHaveCount(1);
  const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc || el.src);
  expect(new URL(src).origin, `${art} from this origin`).toBe(new URL(page.url()).origin);
  expect(new URL(src).pathname, art).toMatch(new RegExp(`/art/${art}\\.webp$`));
  await expect(img, art).toHaveAttribute('width', /^\d+$/);
  await expect(img, art).toHaveAttribute('height', /^\d+$/);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), `${art} loaded`).toBeGreaterThan(0);
}

test('each checkpoint has its own named scene, and so do the traveler, packing and ending screens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await openReturning(page);

  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);
  await expectPicture(page, '.traveler-scene', 'traveler', t('scene.traveler'));
  await page.getByRole('radio').first().click();
  await continueTraveler(page);
  await expectPicture(page, '.pack-scene', 'preparation', t('scene.preparation'));

  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  for (const [id, cp, art] of [['p_purpose', 0, 'booth'], ['c_medicine', 1, 'customs'], ['i_family', 2, 'interview']] as const) {
    await openAt(page, { ...base, reaction: null, screen: { kind: 'encounter', id }, checkpoint: cp, slot: 1 });
    await expectPicture(page, 'main.run .scene', art, t(`scene.${CHECKPOINTS[cp]}`));
  }

  // Every ending: the ward when you get home, the plane on Departure's way out, the night bus
  // when you arrive too late, the empty stop when the bus left, the border post if you turned
  // back. With the medicine taken, the bus and the stop show your empty hands.
  const endings: [Partial<RunState>, string, string][] = [
    [{ ending: 'homeInTime' }, 'ward', 'scene.ward'],
    [{ ending: 'homeInTime', level: 'departure' }, 'plane', 'scene.plane'],
    [{ ending: 'turnedBack' }, 'turnedback', 'scene.turnedBack'],
    [{ ending: 'tooLate', time: 1 }, 'bus', 'scene.bus'],
    [{ ending: 'tooLate', time: 1, medicine: false }, 'busempty', 'scene.busEmpty'],
    [{ ending: 'tooLate', time: 0 }, 'stop', 'scene.emptyStop'],
    [{ ending: 'tooLate', time: 0, medicine: false }, 'stopempty', 'scene.emptyStopEmpty'],
  ];
  for (const [change, art, label] of endings) {
    const run: RunState = { ...base, checkpoint: 3, reaction: null, screen: { kind: 'ending' }, ...change };
    await openSaved(page, { ...freshSave(), run });
    await expectPicture(page, '.ending-scene', art, t(label));
  }

  const origin = new URL(page.url()).origin;
  expect(requests.filter((u) => !u.startsWith('data:') && new URL(u).origin !== origin)).toEqual([]);
  expect(errors).toEqual([]);
});

test('Before you cross shows the road to the border above the heading, and Begin stays in view at 390x844', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);
  await page.getByRole('radio').first().click();
  await continueTraveler(page);
  const cont = page.locator('.documents-step .controls button.primary');
  const docs = page.locator('.documents-step .doc');
  for (let i = 0; !(await cont.isEnabled()); i++) await docs.nth(i).click();
  await cont.click();

  await expectPicture(page, '.begin-step .begin-scene', 'begin', t('scene.begin'));
  const picture = (await page.locator('.begin-scene').boundingBox())!;
  const heading = (await page.locator('.begin-step h2').boundingBox())!;
  expect(picture.y + picture.height, 'the picture above the heading').toBeLessThanOrEqual(heading.y);

  // Begin is on screen with no scrolling, and nothing is wider than the phone.
  const begin = page.locator('.begin-step .controls button.primary');
  await expect(begin).toBeInViewport({ ratio: 1 });
  const m = await page.evaluate(() => ({
    scrollX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    width: window.innerWidth,
    right: document.querySelector('.begin-scene')!.getBoundingClientRect().right,
  }));
  expect(m.width).toBe(390);
  expect(m.scrollX, 'sideways scroll').toBeLessThanOrEqual(0);
  expect(m.right, 'the picture inside the screen').toBeLessThanOrEqual(m.width);
  expect(errors).toEqual([]);
});

// Nothing is drawn over the counter picture when you act: a document sprite and a sheet with a
// pen used to be, and on the painting both read as broken pixels. The card's text says it.
test('showing the letter draws nothing over the clerk picture, and the card says what happened', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./');
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  const run: RunState = { ...base, reaction: null, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 };
  await openSaved(page, { ...freshSave(), run });

  const scene = page.locator('main.run .scene [data-scene="passport"]');
  await expect(scene).toBeVisible();
  await page.getByRole('button', { name: "Show your mother's letter" }).click();
  const reaction = page.locator('main.run .panel.reaction');
  await expect(reaction).toBeVisible();
  await expect(reaction.locator('.story-beat .said').first()).not.toBeEmpty();
  await expect(scene.locator('img')).toHaveCount(1);
  await expect(scene.locator('svg')).toHaveCount(0);
  await expectFits(page, 'reaction to the letter');

  await page.locator('main.run .controls button.primary').click();
  await expect(page.locator('main.run .scene .afford-label')).toBeVisible();
  await expect(scene.locator('svg')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// The counter pictures keep the officer's head in the phone's band: the clerk's whole head at
// the booth, the inspector's head at customs. These are the tuned focus points, so a change to
// them is deliberate.
test('the passport and customs scenes keep the officer in frame at their tuned focus', async ({ page }) => {
  await page.goto('./');
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  for (const [checkpoint, id, fy] of [[0, 'p_purpose', '26%'], [1, 'c_cash', '24%']] as const) {
    const run: RunState = { ...base, reaction: null, screen: { kind: 'encounter', id }, checkpoint, slot: 1 };
    await openSaved(page, { ...freshSave(), run });
    const scene = page.locator(`main.run .scene [data-scene="${CHECKPOINTS[checkpoint]}"]`);
    await expect(scene).toBeVisible();
    expect(await scene.evaluate((el) => [el.style.getPropertyValue('--fx'), el.style.getPropertyValue('--fy')])).toEqual(['50%', fy]);
  }
});

// The setup screens' Continue: under the cards on a wide window, pinned in view on a phone.
const MAX_CONTINUE_GAP = 48;

/** Pixels from the bottom of the last `card` to the top of the screen's Continue. */
async function continueGap(page: Page, step: string, card: string) {
  const button = await page.locator(`.${step} .controls button.primary`).boundingBox();
  const last = await page.locator(`.${step} ${card}`).last().boundingBox();
  return button!.y - (last!.y + last!.height);
}

test.describe('on a 1280x800 desktop window', () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false });

  test('Continue sits within 48 px under the last card on every setup screen', async ({ page }) => {
    await openReturning(page);
    await page.locator('.title-screen button.primary').click();
    await page.locator('main.level-step button.level[data-level="arrival"]').click();

    const gaps: Record<string, number> = {};
    // The destination step: the whole map and three regions, Continue under the last one.
    gaps.destination = await continueGap(page, 'destination-step', '.region');
    await pickDestination(page, 'north');
    gaps.traveler = await continueGap(page, 'traveler-step', '.traveler');
    await page.getByRole('radio').first().click();
    // With a pick, the history link joins the cards and Continue stays right under it.
    gaps.travelerPicked = await continueGap(page, 'traveler-step', '.history');
    await page.locator('.traveler-step .controls button.primary').click();
    gaps.briefing = await continueGap(page, 'briefing-step', '.briefing-deadline');
    await page.locator('.briefing-step .controls button.primary').click();

    // Orvek's packing has a seventh row, its device declaration, so the list scrolls a little
    // here and says so, with Continue pinned in view under it.
    const north = page.locator('main.documents-step');
    await expect(north.locator('.doc')).toHaveCount(7);
    await expect(north.locator('.more-below')).toBeVisible();
    await expect(north.locator('.controls button.primary')).toBeInViewport({ ratio: 1 });
    // The six-row packing (the capital's) fits with Continue right under it.
    await north.getByRole('button', { name: 'Back', exact: true }).click();
    await page.locator('main.briefing-step').getByRole('button', { name: 'Back', exact: true }).click();
    await page.locator('main.traveler-step').getByRole('button', { name: 'Back', exact: true }).click();
    await pickDestination(page, 'capital');
    await continueTraveler(page);
    gaps.packing = await continueGap(page, 'documents-step', '.doc');
    const cont = page.locator('.documents-step .controls button.primary');
    const docs = page.locator('.documents-step .doc');
    for (let i = 0; !(await cont.isEnabled()); i++) await docs.nth(i).click();
    await cont.click();

    gaps.begin = await continueGap(page, 'begin-step', '.packed-list');
    for (const [where, gap] of Object.entries(gaps)) {
      expect(gap, `Continue under the cards on ${where}`).toBeGreaterThanOrEqual(0);
      expect(gap, `Continue under the cards on ${where}`).toBeLessThanOrEqual(MAX_CONTINUE_GAP);
    }
  });
});

// Russian is the longer language, and at 1024x768 the Departure packing list (Lena's file
// carried over) used to run a little past the window, so the last card hid behind Continue
// (2026-12-05 screen pass). PR 103 fixed it when it dropped the packing cue that repeated the
// bulletin: on ada3c1f, the commit before it, this test fails with the list scrolling 39 px.
// The day is the customs one, because its two-sentence bulletin is the longest.
test.describe('on a 1024x768 window in Russian', () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: false });

  test('the last packing card clears Continue, scrolled to the bottom', async ({ page }) => {
    // The day's seed is Date.now() cut to 32 bits with Math.random() mixed in (App.tsx newDay),
    // and BULLETINS[0] is customs, so a clock nudged until that seed divides by the bulletin
    // count, with Math.random() at 0, picks it.
    await page.addInitScript((n) => {
      const now = Date.now.bind(Date);
      Date.now = () => {
        const t = now();
        const off = Math.abs(t | 0) % n;
        return (t | 0) >= 0 ? t - off : t + off;
      };
      Math.random = () => 0;
    }, BULLETINS.length);
    expect(BULLETINS[0]).toBe('customs');
    await page.goto('./');
    const save = { ...freshSave(), endingsSeen: ['tooLate'], levelsFinished: ['arrival'], file: SAMPLE_FILES.lena };
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify({ ...save, settings: { ...save.settings, locale: 'ru' } })] as const);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await page.locator('.title-screen button.primary').click();
    await page.locator('main.level-step button.level[data-level="departure"]').click();
    await page.getByRole('radio').nth(CHARACTER_IDS.indexOf('lena')).click();
    await continueTraveler(page);
    await page.locator('main.record-step button.record-continue').click();
    const docs = page.locator('.documents-step .doc');
    for (let i = 0; i < CHARACTERS.lena.evidenceSlots; i++) await docs.nth(i).click();

    await expect(page.locator('.documents-step .bulletin-line')).toHaveCount(2);
    const body = page.locator('.documents-step .setup-body');
    await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight), 'the packing list scrolls').toBeLessThanOrEqual(0);
    const gap = await continueGap(page, 'documents-step', '.doc');
    expect(gap, 'last card bottom to Continue top').toBeGreaterThanOrEqual(0);
    expect(gap, 'Continue right under the last card').toBeLessThanOrEqual(MAX_CONTINUE_GAP);
  });
});

test('at 390x844 Continue stays pinned in view while the packing list scrolls', async ({ page }) => {
  await openReturning(page);
  await page.locator('.title-screen button.primary').click();
  await pickArrival(page);
  await page.getByRole('radio').first().click();
  await continueTraveler(page);
  // Large text, so the list is sure to be longer than the screen.
  await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });

  const body = page.locator('.documents-step .setup-body');
  const cont = page.locator('.documents-step .controls button.primary');
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight), 'the packing list scrolls').toBe(true);
  const inView = async () => {
    const b = (await cont.boundingBox())!;
    return b.y >= 0 && b.y + b.height <= 844;
  };
  expect(await inView(), 'Continue in view at the top of the list').toBe(true);
  const before = (await cont.boundingBox())!.y;
  await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  expect(await inView(), 'Continue in view at the end of the list').toBe(true);
  expect((await cont.boundingBox())!.y).toBe(before);
  const pageScroll = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
  expect(pageScroll, 'page scroll').toBeLessThanOrEqual(0);
});

test('at 390x844 the Arrival ending shows the more-below hint until the card is scrolled to the end', async ({ page }) => {
  // A played Arrival run, opened on its ending with the last officer line read.
  const setup = setupFor(0);
  let run = newRun(setup);
  for (const a of playRun('honest', setup).actions) run = tryStep(run, a).state;
  expect(run.level ?? 'arrival').toBe('arrival');
  expect(run.ending).toBeTruthy();
  await page.goto('./');
  await openSaved(page, { ...freshSave(), run: { ...run, reaction: null, changes: null } });

  const ending = page.locator('main.ending');
  const hint = ending.locator('.controls .more-below');
  await expect(ending.locator('.ending-card')).toBeVisible();
  // At the top the end of the card sits under the sticky buttons, and the hint says so.
  expect(await ending.evaluate((el) => el.scrollTop)).toBe(0);
  const hidden = async () => {
    const last = (await ending.locator('.decided .axes').boundingBox())!;
    const controls = (await ending.locator('.controls').boundingBox())!;
    return last.y + last.height > controls.y;
  };
  expect(await hidden(), 'content below the buttons at the top').toBe(true);
  await expect(hint).toBeVisible();
  await expect(hint).toContainText(t('ui.moreBelow'));

  await ending.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(hint).toHaveCount(0);
  expect(await hidden(), 'nothing below the buttons at the end').toBe(false);
});

test('a short and a long question share one panel colour, and it is not the answer cards\' colour', async ({ page }) => {
  const base = newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });
  const colours = async (character: 'lena' | 'mark', kind: string) => {
    await openAt(page, { ...base, character, reaction: null, screen: { kind: 'encounter', id: 'p_purpose' }, checkpoint: 0, slot: 1 });
    const ask = page.locator('main.run .panel.ask');
    await expect(ask).toHaveClass(new RegExp(`\\b${kind}\\b`));
    return {
      question: await ask.evaluate((el) => getComputedStyle(el).backgroundColor),
      answer: await page.locator('main.run .controls button.choice').first().evaluate((el) => getComputedStyle(el).backgroundColor),
    };
  };
  await page.goto('./');
  // Mark's "Four years away. Why now?" is short; Lena's six-years question is long.
  const short = await colours('mark', 'ask-short');
  const long = await colours('lena', 'ask-card');
  expect(short.question).toBe(long.question);
  expect(short.question).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  expect(short.question).not.toBe(short.answer);
  expect(long.question).not.toBe(long.answer);
});
