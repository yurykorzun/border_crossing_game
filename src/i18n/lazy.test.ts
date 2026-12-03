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
