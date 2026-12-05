// Russian wording from the screen review (docs/research/2026-12-04-russian-wording.md):
// the "uses" line agrees with a plural document, and every "recorded as" preview under
// an answer speaks in the future, because the player has not picked that answer yet.
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, setStory, t } from '.';
import { ru } from './ru';

afterEach(async () => {
  setStory(undefined);
  await setLocale('en');
});

describe('ui.line.uses in Russian', () => {
  it('reads for a singular and a plural document', async () => {
    await setLocale('ru');
    expect(t('ui.line.uses', { cardShort: 'motherLetter' })).toBe('Используете: письмо');
    expect(t('ui.line.uses', { cardShort: 'deed' })).toBe('Используете: документы');
  });
});

describe('ui.blocked.notFor in Russian', () => {
  // «Не подходит: документы» put a singular verb next to a plural document, so the
  // line has no verb to agree.
  it('reads for a singular and a plural document', async () => {
    await setLocale('ru');
    expect(t('ui.blocked.notFor', { cardShort: 'motherLetter' })).toBe('Не по этому вопросу: письмо');
    expect(t('ui.blocked.notFor', { cardShort: 'deed' })).toBe('Не по этому вопросу: документы');
  });
});

/** Every preview of the kind "recorded as": what goes in the file if you pick the answer. */
const RECORDED = [
  ...Object.keys(ru).filter((k) => /^(departure:)?claim\.\w+\.recorded$/.test(k)),
  'claim.said',
  'fact.cashCount.reveal',
  'enc.f_host.again.reveal',
];

describe('Russian "recorded as" previews', () => {
  it('lists the claim previews', () => {
    expect(RECORDED.length).toBeGreaterThanOrEqual(17);
  });

  it.each(RECORDED)('%s speaks in the future', (key) => {
    const text = ru[key as keyof typeof ru];
    expect(text).toMatch(/запишут|записывать не будут/i);
    // No past participle ("Записано", "записана", "записаны").
    // A lookahead, because \b only knows Latin letters.
    expect(text).not.toMatch(/записан[оаы]?(?![а-яё])/iu);
  });
});
