// The People list in My story (border_crossing_game-9xq.9) starts each name with a capital,
// "Your mother" and «Мама», like every other entry on the sheet. The list shows
// contact.<id>, which is the mid-sentence form, so those strings stay lowercase.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { newRun } from './game/engine';
import type { RunState } from './game/types';
import { capitalize, setLocale, t } from './i18n';
import { StoryContent } from './ui/parts';

afterEach(() => setLocale('en'));

/** The names in the People list, in order. */
function names(s: RunState): string[] {
  const html = renderToStaticMarkup(createElement(StoryContent, { s }));
  return [...html.matchAll(/<span class="name">(.*?)<\/span>/g)].map((m) => m[1]);
}

const lena = () => newRun({ character: 'lena', loadout: ['motherLetter', 'hotel', 'returnTicket'], bulletin: 'records', seed: 7 });

describe('the People list in My story', () => {
  it('starts each name with a capital in English', () => {
    expect(names(lena())).toEqual(['Your mother', 'Your cousin Ilya']);
  });

  it('starts each name with a capital in Russian', async () => {
    await setLocale('ru');
    expect(names(lena())).toEqual(['Мама', 'Двоюродный брат Илья']);
  });

  it('leaves the mid-sentence contact strings lowercase', async () => {
    expect([t('contact.mother'), t('contact.cousin'), t('contact.brother')]).toEqual(['your mother', 'your cousin Ilya', 'your brother Tom']);
    expect(t('change.contact.name', { contact: 'mother' })).toBe('You named your mother.');
    await setLocale('ru');
    expect([t('contact.mother'), t('contact.cousin'), t('contact.brother')]).toEqual(['мама', 'двоюродный брат Илья', 'брат Том']);
  });

  it('capitalize changes only the first letter', () => {
    expect(capitalize('your cousin Ilya')).toBe('Your cousin Ilya');
    expect(capitalize('двоюродный брат Илья')).toBe('Двоюродный брат Илья');
    expect(capitalize('')).toBe('');
  });
});
