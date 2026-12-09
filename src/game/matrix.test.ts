// The content matrix (bzo.1): docs/content/matrix.md lists, per level and desk, how many
// cards of each role there are. This fails when a card has no role, or when a count in
// the matrix differs from src/game/content/encounters.ts.

import { describe, expect, it } from 'vitest';
import { ROLE_ORDER, roleOf } from './engine';
import { ENCOUNTERS } from './content/encounters';
import { LEVEL_IDS, dealsCard } from './content/levels';
import type { Encounter, LevelId, Role } from './types';
import matrixDoc from '../../docs/content/matrix.md?raw';

const DESKS = ['passport', 'customs', 'interview', 'followup'] as const;
type Column = Role | 'calm';
const COLUMNS: readonly Column[] = ['routine', 'background', 'consequence', 'calm'];

/** The cards in `cards` with no role, as `<id>: no role (kind <kind>)`. */
function cardsWithoutRole(cards: readonly Encounter[]): string[] {
  return cards.filter((e) => !roleOf(e)).map((e) => `${e.id}: no role (kind ${String(e.kind)})`);
}

/** How many cards `level` deals at `desk` per column: routine without the calm ones, which count apart. */
function counts(level: LevelId, desk: (typeof DESKS)[number]): Record<Column, number> {
  const cards = ENCOUNTERS.filter((e) => e.checkpoint === desk && dealsCard({ level }, e.id));
  const out: Record<Column, number> = { routine: 0, background: 0, consequence: 0, calm: 0 };
  for (const e of cards) out[e.calm ? 'calm' : roleOf(e)!]++;
  return out;
}

/** The matrix rows: `level desk` -> column -> the "now" count. */
function matrixRows(md: string): Map<string, Record<Column, number>> {
  const rows = new Map<string, Record<Column, number>>();
  for (const line of md.split('\n')) {
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length !== 2 + COLUMNS.length || !(LEVEL_IDS as readonly string[]).includes(cells[0])) continue;
    const now = cells.slice(2).map((c) => Number(c.split('/')[0].trim()));
    rows.set(`${cells[0]} ${cells[1]}`, Object.fromEntries(COLUMNS.map((col, i) => [col, now[i]])) as Record<Column, number>);
  }
  return rows;
}

describe('the content matrix', () => {
  it('every card has a role', () => {
    expect(cardsWithoutRole(ENCOUNTERS)).toEqual([]);
  });

  it('fails a card with no role', () => {
    const stray = { ...ENCOUNTERS[0], id: 'x_stray', kind: 'related' } as unknown as Encounter;
    const none = { ...ENCOUNTERS[0], id: 'x_none', kind: undefined } as unknown as Encounter;
    expect(cardsWithoutRole([...ENCOUNTERS, stray, none])).toEqual(['x_stray: no role (kind related)', 'x_none: no role (kind undefined)']);
  });

  it('the role order names every role once', () => {
    expect([...ROLE_ORDER].sort()).toEqual(['background', 'consequence', 'routine']);
  });

  it('docs/content/matrix.md has the counts encounters.ts has, for every level and desk', () => {
    const rows = matrixRows(matrixDoc);
    const want = new Map(LEVEL_IDS.flatMap((level) => DESKS.map((desk) => [`${level} ${desk}`, counts(level, desk)] as const)));
    expect(Object.fromEntries(rows)).toEqual(Object.fromEntries(want));
  });
});
