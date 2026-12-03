import { beforeEach, describe, expect, it, vi } from 'vitest';

// Russian is loaded on demand (border_crossing_game-cmb.6), so each test starts from a fresh
// i18n module where only English is loaded.
const fresh = async () => {
  vi.resetModules();
  return import('.');
};

describe('loading Russian on demand', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('keeps English until the Russian table has loaded, then switches', async () => {
    const i18n = await fresh();
    const loading = i18n.setLocale('ru');
    expect(i18n.getLocale()).toBe('en');
    expect(i18n.t('ui.title')).toBe('Purpose of Visit');
    await loading;
    expect(i18n.getLocale()).toBe('ru');
    expect(i18n.t('ui.title')).toBe('Цель визита');
  });

  it('switches to English at once, without waiting', async () => {
    const i18n = await fresh();
    await i18n.setLocale('ru');
    void i18n.setLocale('en');
    expect(i18n.getLocale()).toBe('en');
    expect(i18n.t('ui.title')).toBe('Purpose of Visit');
  });

  it('does not switch to Russian when English was chosen while it loaded', async () => {
    const i18n = await fresh();
    const loading = i18n.setLocale('ru');
    await i18n.setLocale('en');
    await loading;
    expect(i18n.getLocale()).toBe('en');
    expect(i18n.t('ui.title')).toBe('Purpose of Visit');
  });
});

describe('the first language', () => {
  it('takes the first browser language the game has, by its language part', async () => {
    const { pickLocale } = await fresh();
    expect(pickLocale(['ru-RU', 'en-US'])).toBe('ru');
    expect(pickLocale(['de-DE', 'RU', 'en'])).toBe('ru');
    expect(pickLocale(['en-GB', 'ru'])).toBe('en');
  });

  it('falls back to English when the browser has none of them', async () => {
    const { pickLocale } = await fresh();
    expect(pickLocale(['de-DE', 'fr'])).toBe('en');
    expect(pickLocale([])).toBe('en');
  });
});

describe('the pseudo-locale', () => {
  it('reads every English string about 40% longer and accented, with the vars still filled', async () => {
    const i18n = await fresh();
    const { pseudoText, PSEUDO_GROWTH } = await import('./pseudo');
    i18n.setPseudo();
    const title = i18n.t('ui.title');
    expect(title).toBe(pseudoText('Purpose of Visit'));
    expect(title).not.toMatch(/[A-Za-z]/);
    expect(title.length).toBeGreaterThanOrEqual('Purpose of Visit'.length * (1 + PSEUDO_GROWTH));
    expect(i18n.t('ui.progressCount', { step: 2, total: 5 })).toMatch(/^\[2 \/ 5 /);
  });

  it('is allowed only in dev or a test-driven browser, never for a player on the build', async () => {
    const { pseudoAllowed } = await fresh();
    expect(pseudoAllowed(false, false)).toBe(false);
    expect(pseudoAllowed(false, undefined)).toBe(false);
    expect(pseudoAllowed(true, false)).toBe(true);
    expect(pseudoAllowed(false, true)).toBe(true);
  });

  it('turns off when a language is chosen', async () => {
    const i18n = await fresh();
    i18n.setPseudo();
    await i18n.setLocale('en');
    expect(i18n.t('ui.title')).toBe('Purpose of Visit');
  });
});
