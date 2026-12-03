import { expect, test } from '@playwright/test';
import { clippedText, crowdedRun, openAt, wholeInView } from './crowded';

// Screen rule 8 in docs/design.md: design for the crowded screen. The longest question in
// src/i18n/en.ts that has three answers, with all three, at 390x844 and again at 200 percent text.
// Every answer must be reachable and nothing may be clipped: with big text the screen
// scrolls, it never cuts text off. The card is picked from the strings, so a longer
// question added later becomes the one under test. The fixture is in e2e/crowded.ts, and
// e2e/language.spec.ts runs it in Russian and the pseudo-locale.

for (const scale of [1, 2]) {
  const size = scale === 1 ? '' : `, ${scale * 100} percent text`;
  test(`the longest question with three answers at 390x844${size}: every answer reachable, nothing clipped`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const { run, question, key } = crowdedRun();
    await page.goto('./');
    await openAt(page, run);
    // The reader's text size: the root font size, which every rem in the stylesheet follows.
    if (scale !== 1) await page.evaluate((s) => { document.documentElement.style.fontSize = `${s * 100}%`; }, scale);

    await expect(page.locator('main.run .question'), key).toHaveText(question);
    const answers = page.locator('main.run .controls button.choice');
    await expect(answers, key).toHaveCount(3);
    expect(await clippedText(page), `clipped text${size}`).toEqual([]);

    // The question, every answer and the tray can each be scrolled to and seen whole.
    expect(await wholeInView(page, 'main.run .question', 0), `question${size}`).toBe('ok');
    for (let i = 0; i < 3; i++) {
      expect(await wholeInView(page, 'main.run .controls button.choice', i), `answer ${i + 1}${size}`).toBe('ok');
      await answers.nth(i).click({ trial: true });
    }
    const tools = await page.locator('main.run .tools button').count();
    for (let i = 0; i < tools; i++) expect(await wholeInView(page, 'main.run .tools button', i), `tray button ${i + 1}${size}`).toBe('ok');

    if (scale !== 1) {
      // Big text makes this the crowded screen: the answers wrap onto more lines and the
      // screen scrolls to fit them, instead of shrinking or cutting them.
      const lines = await answers.locator('.choice-label').evaluateAll((labels) =>
        labels.map((l) => Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight))),
      );
      expect(Math.max(...lines), `an answer wraps${size}`).toBeGreaterThan(1);
      const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight);
      expect(scrolls, `the run screen scrolls${size}`).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}
