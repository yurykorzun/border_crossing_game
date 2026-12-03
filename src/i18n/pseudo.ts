// The pseudo-locale, for dev and tests only (?lang=pseudo, never in the picker): every English
// string about 40% longer, with accented letters and in brackets, so text that overflows or gets
// cut off shows before a third language does. Russian runs about 15-25% longer than English, and
// German or Finnish up to 40%, so a screen that fits this fits them (border_crossing_game-cmb.3).

const ACCENTED: Record<string, string> = {
  a: 'å', b: 'ƀ', c: 'ç', d: 'ð', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ',
  n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Å', B: 'Ɓ', C: 'Ç', D: 'Ð', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ',
  N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};

/** Filler words for the extra length, so the text wraps like words do, not like one long token. */
const FILLER = ['ļöñĝ', 'ţéẋţ', 'ƒîţš', 'ĥéŕé'];

/** How much longer a pseudo string is than its English. */
export const PSEUDO_GROWTH = 0.4;

/**
 * One English string in the pseudo-locale: "Settings" reads "[Šéţţîñĝš ļöñĝ]". A {var} or
 * {var@form} stays as it is, because t() fills it in after.
 */
export function pseudoText(text: string): string {
  if (!text) return text;
  const accented = text.split(/(\{\w+(?:@\w+)?\})/).map((part, i) => (i % 2 ? part : part.replace(/[A-Za-z]/g, (ch) => ACCENTED[ch]))).join('');
  const extra = Math.ceil(text.length * PSEUDO_GROWTH);
  const words: string[] = [];
  for (let n = 0, len = 0; len < extra; n++) {
    const w = FILLER[n % FILLER.length];
    words.push(w);
    len += w.length + 1;
  }
  return `[${accented} ${words.join(' ')}]`;
}

/** The whole English table in the pseudo-locale. */
export const pseudoTable = (en: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(en).map(([key, text]) => [key, pseudoText(text)]));
