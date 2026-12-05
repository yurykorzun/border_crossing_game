// A number and its unit stay on one line in Russian (border_crossing_game-9xq.3): at 390 px
// «1 час» split into «1» and «час» on the answer cards, so every number (a digit or a {var})
// before час/часа/часов/минут is joined to it with a non-breaking space.
import { describe, expect, it } from 'vitest';
import { ru } from './ru';

/** A number, then any run of spaces, then an hour or minute word. */
const NUMBER_UNIT = /(\d|\{[\w@]+\})(\s+)(час|минут)/gu;

/** Every number-unit pair in `value` joined by anything but one  , as "<key>: «<pair>»". */
function breakable(table: Record<string, string>): string[] {
  return Object.entries(table).flatMap(([key, value]) =>
    [...value.matchAll(NUMBER_UNIT)].filter((m) => m[2] !== ' ').map((m) => `${key}: «${m[0]}»`));
}

describe('Russian numbers and units', () => {
  it('joins every number to час or минут with a non-breaking space', () => {
    expect(breakable(ru)).toEqual([]);
  });

  it('finds the pairs it checks, so a clean result means something', () => {
    const pairs = Object.values(ru).flatMap((v) => [...v.matchAll(NUMBER_UNIT)]);
    expect(pairs.length).toBeGreaterThan(50);
    expect(ru['ui.hours#many']).toBe('{n} часов');
  });

  it('catches a plain space, a tab and two spaces, and lets a non-breaking one through', () => {
    expect(breakable({ a: '{n} час', b: '3\tчаса', c: 'через 5  минут', d: '{n} часов', e: 'пять часов' })).toEqual([
      'a: «{n} час»', 'b: «3\tчас»', 'c: «5  минут»',
    ]);
  });
});
