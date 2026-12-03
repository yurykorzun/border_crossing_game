// fileDate reads a carried file's date in the player's language: "9 March" in English,
// «9 марта» in Russian, because a Latin month name in a Russian file line reads as a hole.
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n';
import { fileDate } from './consequence';

afterEach(() => setLocale('en'));

describe('fileDate', () => {
  it('reads the day and month in English', () => {
    expect(fileDate('2026-03-09')).toBe('9 March');
  });

  it('reads the day and month in Russian, with no Latin letter', async () => {
    await setLocale('ru');
    expect(fileDate('2026-03-09')).toBe('9 марта');
    expect(fileDate('2026-12-31')).toBe('31 декабря');
    expect(fileDate('2026-03-09')).not.toMatch(/[A-Za-z]/);
  });

  it('switches back to English with the locale', async () => {
    await setLocale('ru');
    await setLocale('en');
    expect(fileDate('2026-03-09')).toBe('9 March');
  });
});
