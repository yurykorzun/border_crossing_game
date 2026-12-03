import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { newRun, options } from '../src/game/engine';
import { ENCOUNTERS, INSPECTIONS } from '../src/game/content/encounters';
import { CHARACTERS, CHARACTER_IDS, EVIDENCE_IDS } from '../src/game/content/world';
import { en } from '../src/i18n/en';
import { freshSave } from '../src/game/save';
import type { CharacterId, RunState } from '../src/game/types';
import { CHECKPOINTS } from '../src/game/types';
import { openSaved } from './returning';

// The crowded fixture (screen rule 8 in docs/design.md): the longest question that has three
// answers, picked from a language's strings, and the checks that nothing on it is cut off.
// e2e/crowded.spec.ts runs it in English, e2e/language.spec.ts in Russian and the pseudo-locale.

/** Every card question in a table, longest first, as `enc.<id>.q`, `insp.<id>.q` or a traveler's own `enc.<id>.<traveler>.q`. */
function questionsByLength(table: Record<string, string>) {
  return Object.entries(table)
    .map(([key, text]) => ({ key, text, m: /^(enc|insp)\.([^.]+)\.(?:([a-z]+)\.)?q$/.exec(key) }))
    .filter((q) => q.m)
    .sort((a, b) => b.text.length - a.text.length)
    .map(({ key, text, m }) => ({ key, text, prefix: m![1] as 'enc' | 'insp', id: m![2], traveler: m![3] as CharacterId | undefined }));
}

/**
 * A saved run on the longest question in `table` a traveler gets three answers on (a
 * two-answer card is less crowded). English by default.
 */
export function crowdedRun(table: Record<string, string> = en): { run: RunState; question: string; key: string } {
  for (const q of questionsByLength(table)) {
    const found = threeAnswers(q);
    if (found) return found;
  }
  throw new Error('no traveler gets three answers on any question');
}

function threeAnswers(q: ReturnType<typeof questionsByLength>[number]): { run: RunState; question: string; key: string } | undefined {
  const travelers = q.traveler ? [q.traveler] : CHARACTER_IDS;
  for (const character of travelers) {
    const base = newRun({ character, loadout: EVIDENCE_IDS.slice(0, CHARACTERS[character].evidenceSlots), bulletin: 'records', seed: 7 });
    let run: RunState;
    if (q.prefix === 'insp') {
      if (!INSPECTIONS.some((i) => i.id === q.id)) continue;
      run = { ...base, reaction: null, screen: { kind: 'inspection', id: q.id }, checkpoint: 1, slot: 1 };
    } else {
      const e = ENCOUNTERS.find((x) => x.id === q.id);
      if (!e) continue;
      const cp = e.checkpoint === 'followup' ? 2 : CHECKPOINTS.indexOf(e.checkpoint);
      run = { ...base, reaction: null, screen: { kind: 'encounter', id: q.id }, checkpoint: cp, slot: 1 };
      // The host card asks about the registered address only with it on file at the desk (questionKey()).
      if (q.id === 'c_host') run = { ...run, facts: { familyAddress: [e.checkpoint] } };
    }
    if (options(run).length === 3) return { run, question: q.text, key: q.key };
  }
  return undefined;
}

export async function openAt(page: Page, run: RunState) {
  await openSaved(page, { ...freshSave(), run });
  await expect(page.locator('main.run .controls button').first()).toBeVisible();
}

/**
 * Text on the run screen that is cut off: a line past the edge of a box that clips
 * (overflow hidden or clip) and does not scroll, or past the side of the screen, where
 * the page never scrolls sideways. A box that scrolls keeps its text reachable.
 */
export async function clippedText(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.querySelector('main.run')!, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent!.trim();
      // Closed sheets stay in the page, hidden; only what is drawn counts.
      if (!text || !n.parentElement!.checkVisibility()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (rects.length === 0) { out.push(`not drawn: ${text}`); continue; }
      for (const r of rects) {
        if (r.left < -1 || r.right > document.documentElement.clientWidth + 1) out.push(`off the side: ${text}`);
        for (let el = n.parentElement; el && el !== document.body; el = el.parentElement) {
          const s = getComputedStyle(el);
          if (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth) out.push(`ellipsis: ${text}`);
          const clipX = s.overflowX === 'hidden' || s.overflowX === 'clip';
          const clipY = s.overflowY === 'hidden' || s.overflowY === 'clip';
          if (!clipX && !clipY) continue;
          const b = el.getBoundingClientRect();
          if (clipX && (r.left < b.left - 1 || r.right > b.right + 1)) out.push(`cut at the side by .${el.className}: ${text}`);
          if (clipY && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) out.push(`cut at the bottom by .${el.className}: ${text}`);
        }
      }
    }
    return [...new Set(out)];
  });
}

/**
 * Scrolls an element into view and says whether all of it is then on screen: inside the
 * viewport, inside every box around it that clips or scrolls, and not covered at its middle.
 */
export async function wholeInView(page: Page, selector: string, index: number) {
  return page.evaluate(([sel, i]) => {
    const el = document.querySelectorAll<HTMLElement>(sel)[i];
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    const inside = (b: { left: number; right: number; top: number; bottom: number }) =>
      r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
    if (!inside({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })) return `${sel} #${i} not inside the screen`;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflow !== 'visible' && !inside(p.getBoundingClientRect())) return `${sel} #${i} cut by .${p.className}`;
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !el.contains(hit)) return `${sel} #${i} covered at its middle`;
    return 'ok';
  }, [selector, index] as const);
}
