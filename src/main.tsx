import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// One stylesheet for all subsets: unicode-range means only the used ones download.
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/cyrillic-400.css';
import './index.css';
import App from './App.tsx';
import { isLocale, pickLocale, pseudoAllowed, setLocale, setPseudo } from './i18n';
import { browserStore, load } from './game/save';

// Russian is a separate chunk (src/i18n/index.ts), so a Russian load waits for it and the
// first screen is already Russian. English is bundled and renders without waiting.
const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
// The language: `?lang=ru` or `?lang=en` for this visit, else the one picked on the title or
// in Settings, else the first of the browser's languages the game has. `?lang=pseudo` is the
// long-text check for dev and tests (src/i18n/pseudo.ts), ignored in the deployed game. A chunk
// that fails to load (offline, never cached) leaves the game in English.
const asked = new URLSearchParams(location.search).get('lang');
const usePseudo = asked === 'pseudo' && pseudoAllowed(import.meta.env.DEV, navigator.webdriver);
const locale = isLocale(asked) ? asked : (load(browserStore()).settings.locale ?? pickLocale(navigator.languages ?? []));
if (usePseudo) setPseudo();
if (!usePseudo && locale !== 'en') setLocale(locale).then(render, render);
else render();

// The build emits sw.js (vite.config.ts), so the game opens offline from the home screen.
// Dev has no sw.js, so it registers only in the build.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch((err) => console.warn('service worker not registered', err));
}
