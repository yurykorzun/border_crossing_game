// Screens. The game state lives in one useState; every change goes through
// playStep() from src/game/play.ts and is autosaved.
// ?autoplay=<style> (honest, liar, cautious, random, situational) instead plays
// one bot run on screen, one step a second, and saves nothing. &seed=<n> picks the run.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LOCALE_IDS, capitalize, getLocale, has, setLocale, setStory, t, tn } from './i18n';
import type { Locale } from './i18n';
import { afford, answerKey, canFinish, canTurnBack, chooseAction, deskIntro, endingFor, endingText, inspectionReason, knownLine, newRun, observation, options, remindLine, setupOf, tripTime, shownCheckpoint, supervisorLine, waitActions, waitKey } from './game/engine';
import { playStep } from './game/play';
import { explanationsDue, markShown } from './game/explain';
import type { Explanation } from './game/explain';
import { botAction, botSeed, isBotStyle, setupFor } from './game/bots';
import type { BotStyle } from './game/bots';
import type { Option, RunSetup } from './game/engine';
import { INSPECTION_BY_ID } from './game/content/encounters';
import { PREPARATION_MESSAGE, messagesSoFar, queueBeats } from './game/content/queues';
import { BULLETINS, CHARACTERS, CHARACTER_IDS, DESTINATIONS, DESTINATION_IDS, FIRST_RUN, beatDelayMs, packingFor } from './game/content/world';
import { DEFAULT_LEVEL, LEVELS, levelRows, nextLevel, showsLevelList } from './game/content/levels';
import { browserStore, load, save, startOver } from './game/save';
import { defaultFile, ownFile, recordRun } from './game/carry';
import type { SaveData, Settings } from './game/save';
import type { Action, BulletinId, CarriedFile, CharacterId, DestinationId, EndingId, EvidenceId, LevelId, RunState } from './game/types';
import { CHECKPOINTS } from './game/types';
import { ChangeLines, ConsequenceLine, EvidenceContent, officerLabel, ScrutinyContent, SettingsContent, Sheet, StoryContent, StoryRecords, TopStrip, PickOut } from './ui/parts';
import { SEPARATOR, axisLines, caughtLine, chains, consequences, decisive, endingBody, laterBeat, laterLines, nextActionKey, packDetail, packedList, protectedRow, questionKey, questionVars, recordLines, unlistedHours } from './game/consequence';
import * as sound from './ui/sound';
import { Portrait } from './ui/art/Portrait';
import { CheckpointScene } from './ui/art/CheckpointScene';
import type { SceneState } from './ui/art/CheckpointScene';
import { RegionMap } from './ui/art/RegionMap';
import { BorderPost, Desk, EmptyStop, NightBus, PlaneWindow, RoadToBorder, Ward } from './ui/art/JourneyScenes';
import { CustomsQueueScene, InterviewQueueScene, QueueScene } from './ui/art/QueueScene';
import { Icon } from './ui/art/icons';

const store = browserStore();

export default function App() {
  const style = new URLSearchParams(window.location.search).get('autoplay');
  return isBotStyle(style) ? <Autoplay style={style} /> : <Game />;
}

function Game() {
  const [data, setData] = useState<SaveData>(() => load(store));
  // An unfinished run saved on an earlier visit waits on the title for Resume crossing or
  // New crossing. A finished one opens on its ending, where the next steps are (dap.8).
  const [resumed, setResumed] = useState(() => data.run === null || !!data.run.ending);
  // `same` is set by Retry on the ending: the begin screen for that setup, no picks.
  // `next` is set by "Continue to ...": that level as the same traveler, from their file.
  const [setup, setSetup] = useState<{ bulletin: BulletinId; seed: number; same?: RunSetup; next?: NextLevel } | null>(null);

  useEffect(() => save(store, data), [data]);
  useEffect(() => sound.setMuted(!data.settings.sound), [data.settings.sound]);

  const run = data.run;
  // A run shows in its level's own wording, and so does the title it waits on (a saved
  // Departure run shows the DEPARTURES stamp); setup sets the level it is on (Picks).
  setStory(run ? run.level : undefined);
  const dispatch = (a: Action) => {
    if (!run) return;
    if (a.type === 'choose') sound.stamp();
    const next = playStep(run, a);
    setData((d) => recordRun(d, next));
  };

  const newDay = () => {
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    return { seed, bulletin: BULLETINS[Math.abs(seed) % BULLETINS.length] };
  };

  const startSetup = () => {
    setResumed(true);
    setSetup(newDay());
    setData(startOver);
  };

  // The next level as the ended run's traveler. The ended run is recorded first (recordRun()
  // leaves an already recorded run as it is), so the saved file is this run's file.
  const startNext = (level: LevelId) => {
    if (!run) return;
    setSetup({ ...newDay(), next: { level, character: run.character } });
    setData((d) => startOver(recordRun(d, run)));
  };

  // The ended run's traveler, packing, bulletin and seed, so the deal comes out the same.
  const startSame = () => {
    if (!run) return;
    const same = setupOf(run);
    setSetup({ seed: same.seed, bulletin: same.bulletin, same });
    setData(startOver);
  };

  return (
    <div className="shell" onPointerDown={() => sound.wakeAudio()}>
      {run && resumed ? (
        <Run s={run} dispatch={dispatch} data={data} setData={setData} onChoose={startSetup} onRetry={startSame} onNext={startNext} onStartOver={startSetup} />
      ) : setup ? (
        <Setup
          bulletin={setup.bulletin}
          same={setup.same}
          next={setup.next}
          endingsSeen={data.endingsSeen}
          levelsFinished={data.levelsFinished}
          savedFile={data.file}
          seed={setup.seed}
          onExit={() => setSetup(null)}
          onStart={(level, character, loadout, file, destination) => {
            setData((d) => ({ ...d, run: newRun({ level, character, loadout, bulletin: setup.bulletin, seed: setup.seed, ...(file ? { file } : {}), ...(destination ? { destination } : {}) }) }));
            setSetup(null);
          }}
        />
      ) : (
        <Title saved={run !== null && !run.ending} onStart={startSetup} onResume={() => setResumed(true)}
          settings={data.settings} onSettings={(settings) => setData((d) => ({ ...d, settings }))}
          onLocale={(l) => chooseLocale(l, setData)} />
      )}
    </div>
  );
}

const AUTOPLAY_STEP_MS = 1000;

interface AutoRun { s: RunState; botRng: number }

function autoRun(index: number): AutoRun {
  setStory(undefined);
  const setup = setupFor(index);
  return { s: newRun(setup), botRng: botSeed(setup.seed) };
}

const randomIndex = () => Math.floor(Math.random() * 1e6);

/** One bot run on screen. Taps still work; the bot just carries on from wherever the run is. */
function Autoplay({ style }: { style: BotStyle }) {
  const [auto, setAuto] = useState<AutoRun>(() => {
    const seed = Number(new URLSearchParams(window.location.search).get('seed'));
    return autoRun(Number.isInteger(seed) && seed > 0 ? seed - 1 : randomIndex());
  });
  // Settings come from the save so shorter waits and sound carry over, but nothing is written back.
  const [data, setData] = useState<SaveData>(() => ({ ...load(store), run: null }));
  const s = auto.s;

  useEffect(() => sound.setMuted(!data.settings.sound), [data.settings.sound]);
  useEffect(() => {
    if (s.ending && !s.reaction) return;
    const timer = setTimeout(() => {
      setAuto((a) => {
      // The officer's last line is dismissed like a player would, then the ending card shows.
      if (a.s.ending) return a.s.reaction ? { ...a, s: playStep(a.s, { type: 'ack' }) } : a;
      const pick = botAction(style, a.s, a.botRng);
      return pick ? { s: playStep(a.s, pick.action), botRng: pick.botRng } : a;
      });
    }, AUTOPLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [s, style]);

  const dispatch = (a: Action) => setAuto((x) => ({ ...x, s: playStep(x.s, a) }));
  const shown = { ...data, endingsSeen: s.ending && !data.endingsSeen.includes(s.ending) ? [...data.endingsSeen, s.ending] : data.endingsSeen };
  return (
    <div className="shell" data-autoplay={style}>
      <Run s={s} dispatch={dispatch} data={shown} setData={setData} onChoose={() => setAuto(autoRun(randomIndex()))} />
    </div>
  );
}

/**
 * Switches the language and saves the choice. Russian loads first (setLocale()), and the
 * save changes only once the text has switched, which re-renders every string, because the
 * game state holds ids and never text. A choice overtaken by a newer one is not saved, and
 * a chunk that fails to load (offline) leaves the language as it was.
 */
function chooseLocale(l: Locale, setData: React.Dispatch<React.SetStateAction<SaveData>>) {
  setLocale(l).then(
    () => { if (getLocale() === l) setData((d) => ({ ...d, settings: { ...d.settings, locale: l } })); },
    (err) => console.warn('language not loaded', err),
  );
}

/** Each language named in its own language, so a player who cannot read the current one still finds theirs. */
const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', ru: 'Русский' };

/**
 * A small flag before a language's name: the UK flag for English, the Russian one for Russian.
 * Inline SVG, because Windows draws flag emoji as two letters. aria-hidden, so a screen reader
 * still reads only the name. The UK flag's clip id comes from useId, because the title and its
 * Settings sheet both draw the buttons at once.
 */
function Flag({ locale }: { locale: Locale }) {
  const id = useId();
  if (locale === 'ru') {
    return (
      <svg className="flag" viewBox="0 0 9 6" aria-hidden="true" focusable="false">
        <rect width="9" height="2" fill="#fff" />
        <rect y="2" width="9" height="2" fill="#0039a6" />
        <rect y="4" width="9" height="2" fill="#d52b1e" />
      </svg>
    );
  }
  // The Union Flag on a 60x30 grid, with St Patrick's red counterchanged against St Andrew's white.
  return (
    <svg className="flag" viewBox="0 0 60 30" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <clipPath id={`${id}t`}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#c8102e" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
    </svg>
  );
}

/** The language buttons, on the title and in Settings, each a flag and its name. The current one is pressed. */
function Languages({ onPick }: { onPick: (l: Locale) => void }) {
  const current = getLocale();
  return (
    <div className="languages" role="group" aria-label={t('ui.language')}>
      {LOCALE_IDS.map((l) => (
        // lang names the button's own language, so a screen reader says «Русский» in Russian.
        <button key={l} type="button" className="quiet language" lang={l} data-locale={l} aria-pressed={l === current}
          onClick={() => onPick(l)}><Flag locale={l} />{LANGUAGE_NAMES[l]}</button>
      ))}
    </div>
  );
}

/**
 * The start menu over a full-screen generated background (public/art/menu.webp): the name and
 * the premise over the sky, the buttons over a dark gradient at the foot of the screen. Begin,
 * or with a saved run Resume crossing and under it New crossing, which drops that run
 * (startOver) and keeps endings and settings. Then a quiet Settings, and under the buttons the
 * language row, which Settings has too.
 */
export function Title({ saved, onStart, onResume, settings, onSettings, onLocale }: {
  saved: boolean;
  onStart: () => void;
  onResume: () => void;
  settings: Settings;
  onSettings: (next: Settings) => void;
  onLocale: (l: Locale) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <main className="title-screen">
      <div className="menu-backdrop" aria-hidden="true">
        {/* Phones keep the tall picture; a laptop or wider window in landscape gets the wide one
            (9xq.2), with the same media query as its object-position in src/index.css. */}
        <picture>
          <source media="(min-width: 1024px) and (orientation: landscape)" srcSet={`${import.meta.env.BASE_URL}art/menu-wide.webp`} width={1080} height={608} />
          <img className="menu-art" src={`${import.meta.env.BASE_URL}art/menu.webp`} alt="" width={720} height={1560} decoding="async" />
        </picture>
      </div>
      <div className="title-card">
        <p className="mono stamp-line">{t('ui.stamp')}</p>
        <h1>{t('ui.title')}</h1>
        <p className="title-premise">{t('ui.tagline')}</p>
      </div>
      <div className="controls">
        {saved ? (
          <>
            <button className="primary resume" onClick={onResume}>{t('ui.resume')}</button>
            <button className="quiet new-crossing" onClick={onStart}>{t('ui.newCrossing')}</button>
          </>
        ) : (
          <button className="primary begin" onClick={onStart}>{t('ui.start')}</button>
        )}
        <button className="quiet title-settings" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t('ui.settings')}</button>
      </div>
      <div className="menu-language"><Languages onPick={onLocale} /></div>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('ui.settings')}>
        <Languages onPick={onLocale} />
        <SettingsContent settings={settings} onChange={onSettings} />
      </Sheet>
    </main>
  );
}

// Setup screens, in order. They are presentation state here, not engine phases.
// Back and Continue walk this list. A level with destinations follows the destination note's
// order: mission and destination, traveler, then the briefing (standing rules and today's
// bulletin) right before packing.
const SETUP_STEPS = ['level', 'destination', 'traveler', 'record', 'briefing', 'documents', 'begin'] as const;
type SetupStep = (typeof SETUP_STEPS)[number];

/**
 * The steps this player walks: the level list only when more than one level is open
 * (showsLevelList), the destination and its briefing only in a level with destinations
 * (Level.destinations), and the traveler's record only in a level that reads one (Level.readsFile).
 */
const stepsFor = (levelsFinished: readonly LevelId[], level: LevelId): readonly SetupStep[] =>
  SETUP_STEPS.filter((s) => (s !== 'level' || showsLevelList(levelsFinished))
    && (s !== 'record' || !!LEVELS[level].readsFile)
    && ((s !== 'destination' && s !== 'briefing') || !!LEVELS[level].destinations));

/** Starts a run: the level, traveler and packing, the file a level that reads one opens with, and the destination in a level with them. */
type OnStart = (level: LevelId, c: CharacterId, l: EvidenceId[], file?: CarriedFile, destination?: DestinationId) => void;

/** "Continue to ..." from an ending: the next level, as the traveler who just finished. */
interface NextLevel { level: LevelId; character: CharacterId }

/**
 * "2 / 5" on a setup screen, counted over the picked level's own screens: the destination and
 * its briefing in a level with them, the traveler, the record in a level that reads one,
 * packing and Before you cross. The level list
 * comes before a level is picked, so it is not counted and shows no count, since its
 * total would be Arrival's or Departure's (dap.37: it said "1 / 4" before Departure's "2 / 5").
 */
const stepCount = (steps: readonly SetupStep[], step: SetupStep) => {
  const counted: readonly SetupStep[] = steps.filter((s) => s !== 'level');
  return t('ui.progressCount', { step: counted.indexOf(step) + 1, total: counted.length });
};

// Before the first ending (firstRun) there is no traveler to choose yet: Setup opens on the
// begin screen as FIRST_RUN's traveler and packing in Level 1. Back goes to the title, and
// Change documents opens the packing screen with FIRST_RUN's picks kept.
function Setup({ bulletin, same, next, endingsSeen, levelsFinished, savedFile, seed, onExit, onStart }: {
  bulletin: BulletinId;
  same?: RunSetup;
  next?: NextLevel;
  endingsSeen: readonly EndingId[];
  levelsFinished: readonly LevelId[];
  savedFile: CarriedFile | null;
  seed: number;
  onExit: () => void;
  onStart: OnStart;
}) {
  if (same) {
    const level = same.level ?? DEFAULT_LEVEL;
    setStory(level);
    return <BeginStep level={level} destination={same.destination} picked={same.loadout} traveler={same.character} bulletin={bulletin}
      onBegin={() => onStart(level, same.character, same.loadout, same.file, same.destination)} />;
  }
  return <Picks bulletin={bulletin} next={next} endingsSeen={endingsSeen} levelsFinished={levelsFinished} savedFile={savedFile} seed={seed} onExit={onExit} onStart={onStart} />;
}

export function Picks({ bulletin, next, endingsSeen, levelsFinished, savedFile, seed, onExit, onStart, opensAt }: {
  bulletin: BulletinId;
  /** Set from an ending's "Continue to ...": that level and traveler, picked already. */
  next?: NextLevel;
  endingsSeen: readonly EndingId[];
  levelsFinished: readonly LevelId[];
  savedFile: CarriedFile | null;
  seed: number;
  /** Back from the first step: the title. */
  onExit: () => void;
  onStart: OnStart;
  /** The screen to open on, and the file and destination picked so far: tests open each screen with it. */
  opensAt?: { at: SetupStep; file?: CarriedFile; destination?: DestinationId };
}) {
  const firstRun = endingsSeen.length === 0 && !next;
  const [level, setLevel] = useState<LevelId>(next?.level ?? DEFAULT_LEVEL);
  // The file the run opens with, picked on the record step (RecordStep).
  const [file, setFile] = useState<CarriedFile | undefined>(opensAt?.file);
  const steps = stepsFor(levelsFinished, level);
  // Continuing opens on the step after the traveler: in Departure, the traveler's file.
  const [at, setAt] = useState<SetupStep>(opensAt ? opensAt.at : firstRun ? 'begin' : next ? steps[steps.indexOf('traveler') + 1] : steps[0]);
  setStory(level);
  const [character, setCharacter] = useState<CharacterId | null>(next?.character ?? (firstRun ? FIRST_RUN.character : null));
  const [picked, setPicked] = useState<EvidenceId[]>(firstRun ? [...FIRST_RUN.loadout] : []);
  // Where the hospital is, picked on the destination step. The first run never picks one, so
  // the engine plays it to DEFAULT_DESTINATION.
  const [destination, setDestination] = useState<DestinationId | undefined>(opensAt?.destination);
  // The destination counts only in a level with destinations, so one picked in Arrival and left
  // behind on the level list never reaches Departure's packing, briefing or run.
  const where = steps.includes('destination') ? destination : undefined;
  const move = (delta: number) => setAt(steps[steps.indexOf(at) + delta]);
  const begin = (c: CharacterId) => onStart(level, c, picked, LEVELS[level].readsFile ? file : undefined, where);

  if (firstRun && character) {
    // No traveler screen yet, so packing goes back and forward to the begin screen, and
    // neither shows a count, since the first run walks no steps in order.
    if (at === 'documents') {
      return <DocumentsStep character={character} bulletin={bulletin} picked={picked} setPicked={setPicked} onBack={() => setAt('begin')} onContinue={() => setAt('begin')} />;
    }
    return <BeginStep level={level} picked={picked} traveler={character} onBack={onExit} onChangeDocuments={() => setAt('documents')} onBegin={() => begin(character)} />;
  }
  if (at === 'level') {
    // The next step comes from the level picked, since only some levels have a record step.
    return <LevelStep levelsFinished={levelsFinished} onPick={(id) => {
      // A region's own documents stay packed only in a level that goes to that region.
      const there = LEVELS[id].destinations ? destination : undefined;
      setPicked((p) => p.filter((e) => packingFor(there).includes(e)));
      setLevel(id);
      setAt(stepsFor(levelsFinished, id)[1]);
    }} />;
  }
  if (at === 'destination' || (steps.includes('destination') && !destination)) {
    return (
      <DestinationStep initial={destination ?? null} level={level} count={stepCount(steps, 'destination')}
        onBack={steps[0] === 'destination' ? onExit : () => setAt('level')}
        onContinue={(d) => {
          // A region's own documents never stay packed for another region.
          if (d !== destination) setPicked((p) => p.filter((id) => packingFor(d).includes(id)));
          setDestination(d);
          setAt(character && at !== 'destination' ? at : 'traveler');
        }} />
    );
  }
  if (at === 'traveler' || !character) {
    return (
      <TravelerStep
        initial={character}
        count={stepCount(steps, 'traveler')}
        onBack={steps.indexOf('traveler') === 0 ? onExit : () => move(-1)}
        onContinue={(c) => {
          // A traveler with fewer slots keeps only the first picks that still fit.
          setPicked((p) => p.slice(0, CHARACTERS[c].evidenceSlots));
          // Another traveler's file never opens this one's crossing.
          if (c !== character) setFile(undefined);
          setCharacter(c);
          move(1);
        }}
      />
    );
  }
  if (at === 'record' || (steps.includes('record') && !file)) {
    return (
      <RecordStep count={stepCount(steps, 'record')} traveler={character} saved={ownFile(savedFile, character)} seed={seed}
        onBack={() => setAt('traveler')}
        onPick={(f) => { setFile(f); setAt('documents'); }} />
    );
  }
  if (at === 'briefing' && where) {
    return <BriefingStep count={stepCount(steps, 'briefing')} level={level} destination={where} bulletin={bulletin} onBack={() => move(-1)} onContinue={() => move(1)} />;
  }
  if (at === 'documents') {
    return <DocumentsStep count={stepCount(steps, 'documents')} character={character} bulletin={bulletin} destination={where} picked={picked} setPicked={setPicked} onBack={() => move(-1)} onContinue={() => move(1)} />;
  }
  // Change documents is the way to packing, so Back goes one screen further, to the traveler.
  return <BeginStep count={stepCount(steps, 'begin')} level={level} destination={where} picked={picked} traveler={character} onBack={() => setAt('traveler')} onChangeDocuments={() => setAt('documents')} onBegin={() => begin(character)} />;
}

/**
 * Departure's record step, after the traveler: a short recap of this traveler's file
 * from their last crossing, then a choice. Continue opens the crossing with that file;
 * Play standalone opens it with a seeded stand-in file (defaultFile()) and leaves the
 * saved file as it is (recordRun()). The stand-in is shown before it is played, the
 * same way as a saved file, so every claim the exit desks ask about (a cash declaration
 * among them) is on screen first (azv.13): with no saved file it shows at once, and with
 * one the first Play standalone shows it and the second plays it. Only the traveler's
 * own file is offered, so Lena's file never opens Mark's crossing.
 */
function RecordStep({ count, traveler, saved, seed, onBack, onPick }: {
  count: string;
  traveler: CharacterId;
  saved: CarriedFile | null;
  seed: number;
  onBack: () => void;
  /** The file the crossing opens with: the saved one, or the stand-in. */
  onPick: (file: CarriedFile) => void;
}) {
  const name = t(`char.${traveler}.name`);
  const standin = useMemo(() => defaultFile(seed, traveler), [seed, traveler]);
  const [standinShown, setStandinShown] = useState(false);
  const showing = saved && !standinShown ? saved : standin;
  const [title, ...lines] = recordLines(showing);
  return (
    <main className="setup setup-step record-step">
      <StepNav onBack={onBack} label={<PickOut text={t('ui.progress', { count, name: t('ui.record.title') })} part={count} />} />
      <div className="setup-body">
        <p className="setup-title">{t('ui.title')}</p>
        {!saved && <p className="muted-dark record-none" data-record-none>{t('ui.record.noFile', { traveler: name })}</p>}
        <section className="paper file-record" data-record={showing === standin ? 'standin' : 'saved'}>
          <h2>{showing === standin ? t('ui.record.standinTitle') : t(title.key)}</h2>
          <ul>{lines.map((l, i) => <li key={i}>{t(l.key, l.vars)}</li>)}</ul>
          {/* What carrying it changes, in one line (dap.8). */}
          <p className="record-carries">{t('ui.record.carries')}</p>
        </section>
      </div>
      <div className="controls stack">
        {saved && <button className={`${standinShown ? 'quiet' : 'primary'} record-continue`} onClick={() => onPick(saved)}>{t('ui.record.continue', { traveler: name })}</button>}
        <button className={`${showing === standin ? 'primary' : 'quiet'} record-standalone`} onClick={() => (showing === standin ? onPick(standin) : setStandinShown(true))}>{t('ui.record.standalone')}</button>
        <p className="muted-dark record-note">{t('ui.record.standaloneNote')}</p>
      </div>
    </main>
  );
}

/**
 * Setup 1, once a second level is open: the level list. Each level is one button, so
 * a tap starts it and the traveler screen follows. Level 1 Arrival is today's mission.
 */
function LevelStep({ levelsFinished, onPick }: { levelsFinished: readonly LevelId[]; onPick: (id: LevelId) => void }) {
  return (
    <main className="setup setup-step level-step">
      <div className="setup-body">
        <p className="setup-title">{t('ui.title')}</p>
        <header className="step-head">
          {/* Not counted: the steps after it depend on the level picked here (stepCount). */}
          <p className="stage-label">{t('ui.level')}</p>
          <h2 className="on-dark">{t('ui.pickLevel')}</h2>
        </header>
        <ul className="levels" aria-label={t('ui.pickLevel')}>
          {levelRows(levelsFinished).map(({ level: l, open, opensAfter }) => (
            <li key={l.id}>
              <button type="button" className="level" data-level={l.id} disabled={!open} onClick={() => onPick(l.id)}>
                <span className="mono level-number">{t('ui.levelNumber', { number: l.number })}</span>
                <strong className="level-name">{t(l.title)}</strong>
                <span className="level-line">{opensAfter ? t(opensAfter.key, { level: t(opensAfter.level.title) }) : t(l.blurb)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

/**
 * The top row of every setup step: Back on the left as a quiet control, so only the forward
 * action reads as primary, and the step on the right. It sits above the screen's centred
 * block, so Back is in the same top-left place on every step.
 */
function StepNav({ onBack, label }: { onBack?: () => void; label?: React.ReactNode }) {
  if (!onBack && !label) return null;
  return (
    <div className="step-nav">
      {onBack ? (
        <button type="button" className="back" onClick={onBack}>
          <span aria-hidden>‹ </span>{t('ui.back')}
        </button>
      ) : <span />}
      {label && <p className="stage-label">{label}</p>}
    </div>
  );
}

/**
 * Setup 1 in a level with destinations: the mission line, one painted map of Veyra and the
 * three regions under it as a radio group, like the traveler cards. A tap selects; only
 * Continue moves on, and it waits for a pick. Nothing is drawn over the map.
 */
export function DestinationStep({ initial, level, count, onBack, onContinue }: {
  initial: DestinationId | null;
  level: LevelId;
  count: string;
  onBack: () => void;
  onContinue: (d: DestinationId) => void;
}) {
  const [chosen, setChosen] = useState<DestinationId | null>(initial);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  // Arrow keys move the selection, as in a native radio group.
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (i + delta + DESTINATION_IDS.length) % DESTINATION_IDS.length;
    setChosen(DESTINATION_IDS[next]);
    cards.current[next]?.focus();
  };
  const focusable = chosen ?? DESTINATION_IDS[0];
  return (
    <main className="setup setup-step destination-step">
      <StepNav onBack={onBack} label={<PickOut text={t('ui.progress', { count, name: t('ui.destination') })} part={count} />} />
      <div className="setup-body">
        <p className="setup-title">{t('ui.title')}</p>
        <header className="step-head">
          <p className="destination-mission">{t(LEVELS[level].goalTitle)}</p>
          <h2 className="premise">{t('ui.pickDestination')}</h2>
        </header>
        <RegionMap />
        <div className="regions" role="radiogroup" aria-label={t('ui.pickDestination')}>
          {DESTINATION_IDS.map((id, i) => (
            <button
              key={id}
              ref={(el) => { cards.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={chosen === id}
              tabIndex={id === focusable ? 0 : -1}
              className="region"
              data-destination={id}
              onClick={() => setChosen(id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <span className="region-text">
                <strong className="region-name">{t(`destination.${id}.name`)}</strong>
                <span className="region-line">{t(`destination.${id}.why`)}</span>
              </span>
              <span className="radio" aria-hidden>{chosen === id && <Icon name="check" />}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="controls">
        <button className="primary" disabled={!chosen} onClick={() => chosen && onContinue(chosen)}>{t('ui.continue')}</button>
      </div>
    </main>
  );
}

/**
 * The destination briefing, right before packing: where the hospital is, the region's two
 * standing rules under Entry requirements, and today's bulletin in its own block, because
 * the rules are the same every trip and the bulletin changes. Then the deadline in hours,
 * with the trip after the border counted in it.
 */
export function BriefingStep({ count, level, destination, bulletin, onBack, onContinue }: {
  count: string;
  level: LevelId;
  destination: DestinationId;
  bulletin: BulletinId;
  onBack: () => void;
  onContinue: () => void;
}) {
  const d = DESTINATIONS[destination];
  return (
    <main className="setup setup-step briefing-step">
      <StepNav onBack={onBack} label={<PickOut text={t('ui.progress', { count, name: t('ui.briefing') })} part={count} />} />
      <div className="setup-body">
        <header className="step-head">
          <h2 className="on-dark">{t(`destination.${destination}.name`)}</h2>
          <p className="briefing-town">{t('ui.briefing.hospital', { town: t(d.town) })}</p>
        </header>
        <section className="paper briefing-rules" aria-labelledby="briefing-rules">
          <h3 id="briefing-rules">{t('ui.entryRequirements')}</h3>
          <ul>{d.requirements.map((r) => <li key={r.id} data-requirement={r.id}>{t(r.briefing)}</li>)}</ul>
          <p className="briefing-note">{t('ui.entryRequirements.note')}</p>
        </section>
        <section className="briefing-bulletin" aria-labelledby="briefing-bulletin">
          <h3 id="briefing-bulletin" className="on-dark-small">{t('ui.bulletin')}</h3>
          <Bulletin bulletin={bulletin} />
          <p className="briefing-note muted-dark">{t('ui.bulletin.note')}</p>
        </section>
        <p className="briefing-deadline">{tn('ui.deadline', LEVELS[level].startTime, { travel: tn('ui.hours', d.travel) })}</p>
      </div>
      <div className="controls">
        <button className="primary" onClick={onContinue}>{t('ui.continue')}</button>
      </div>
    </main>
  );
}

/** The destination's standing rules in one line on the packing screen, so they stay in view while you pack. */
function RequirementsLine({ destination }: { destination: DestinationId }) {
  return (
    <p className="requirements-line" data-requirements={destination}>
      {t('ui.requirementsLine', { list: DESTINATIONS[destination].requirements.map((r) => t(`${r.briefing}.short`)).join(SEPARATOR) })}
    </p>
  );
}

/** Setup 3. Packing is where hours and scrutiny first matter, so both are explained here. */
export function DocumentsStep({ count, character, bulletin, destination, picked, setPicked, onBack, onContinue }: {
  /** "3 / 4", or none on the first run. */
  count?: string;
  character: CharacterId;
  bulletin: BulletinId;
  /** Where the run goes: its rules' documents join the list (packingFor()), and its rules show in one line. None on the first run. */
  destination?: DestinationId;
  picked: EvidenceId[];
  setPicked: React.Dispatch<React.SetStateAction<EvidenceId[]>>;
  onBack: () => void;
  onContinue: () => void;
}) {
  const slots = CHARACTERS[character].evidenceSlots;
  const toggle = (id: EvidenceId) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < slots ? [...p, id] : p));
  const { ref: bodyRef, more, onScroll } = useMoreBelow();

  return (
    <main className="setup setup-step documents-step">
      <StepNav onBack={onBack} label={count ? <PickOut text={t('ui.progress', { count, name: t('ui.preparation') })} part={count} /> : t('ui.preparation')} />
      <div className="setup-body" ref={bodyRef} onScroll={onScroll}>
        <div className="pack-scene">
          <Desk />
          {/* One message before you choose what to carry, on the phone on the desk: work wants a return date (PREPARATION_MESSAGE). */}
          <p className="msg prep-message" data-msg={PREPARATION_MESSAGE.key}>
            <span className="msg-from">{t(`msg.from.${PREPARATION_MESSAGE.from}`)}</span>
            {t(PREPARATION_MESSAGE.key)}
          </p>
        </div>
        <header className="step-head">
          <div className="pack-title">
            <h2 className="on-dark">{t('ui.prepareDocuments')}</h2>
            <p className="pack-count" aria-live="polite">{t('ui.picked', { picked: picked.length, count: slots })}</p>
          </div>
        </header>
        {/* The briefing's standing rules in one line, then the day's rule once, in the bar. */}
        {destination && <RequirementsLine destination={destination} />}
        <Bulletin bulletin={bulletin} />
        <ul className="cards pick" aria-label={t('ui.prepareDocuments')}>
          {packingFor(destination).map((id) => (
            <li key={id}>
              <button className={`doc ${picked.includes(id) ? 'picked' : ''}`} aria-pressed={picked.includes(id)} onClick={() => toggle(id)}>
                <span className="checkbox" aria-hidden>{picked.includes(id) && <Icon name="check" />}</span>
                <span className="doc-text">
                  <strong className="doc-name">{t(`ev.${id}.label`)}</strong>
                  {packDetail(id).map((line, n) => (
                    <span key={n} className={n ? 'doc-detail doc-reveals' : 'doc-detail doc-topics'}>{line.map((k) => t(k)).join(SEPARATOR)}</span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="controls">
        {more && <p className="more-below" aria-hidden>{t('ui.moreBelow')} <span>↓</span></p>}
        <button className="primary" disabled={picked.length !== slots} onClick={onContinue}>
          {t('ui.continue')}
        </button>
      </div>
    </main>
  );
}

/** The day's bulletin bar: what officers are watching for today. */
function Bulletin({ bulletin }: { bulletin: BulletinId }) {
  return (
    <p className="bulletin" role="note" aria-label={t('ui.bulletin')}>
      <Icon name="alert" />
      <span className="bulletin-text">
        <span className="bulletin-line">{t(`bulletin.${bulletin}`)}</span>
        {/* A day with a second warning (cash on a customs day) gives it its own line in the same bar. */}
        {has(`bulletin.${bulletin}.also`) && <span className="bulletin-line">{t(`bulletin.${bulletin}.also`)}</span>}
      </span>
    </p>
  );
}

/** True while a scroll box has content below its fold: on at large text, off once scrolled to the end. */
function useMoreBelow<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };
  useEffect(() => {
    check();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, []);
  return { ref, more, onScroll: check };
}

/**
 * Setup 4, the final check: the mission in four short lines, who you cross as and what
 * you packed, then Begin the crossing with Change documents under it. Back is in the top row, as on every step.
 * The hours come from the level data. Cash and the phone wait until they matter.
 * A same-setup retry has no Back or Change documents, and shows the day's `bulletin`
 * again, since it is the same day.
 */
export function BeginStep({ count, level, destination, picked, traveler, bulletin, onBack, onChangeDocuments, onBegin }: {
  /** "5 / 5", the last setup step; none on the first run or a same-setup retry, which walk no steps. */
  count?: string;
  level: LevelId;
  /** Where the run goes, in a level with destinations: its trip time is the one shown (tripTime()). */
  destination?: DestinationId;
  picked: EvidenceId[];
  traveler: CharacterId;
  bulletin?: BulletinId;
  onBack?: () => void;
  onChangeDocuments?: () => void;
  onBegin: () => void;
}) {
  const goal = LEVELS[level];
  return (
    <main className={`setup setup-step begin-step ${bulletin ? 'same-setup' : ''}`}>
      {/* The count alone, since the heading names the screen. */}
      <StepNav onBack={onBack} label={count && <PickOut text={count} part={count} />} />
      <div className="setup-body">
        <div className="begin-scene"><RoadToBorder /></div>
        <header className="step-head">
          <h2 className="on-dark">{t('ui.beforeYouCross')}</h2>
          {bulletin && <p className="muted-dark">{t('ui.sameSetup')}</p>}
        </header>
        {bulletin && <Bulletin bulletin={bulletin} />}
        <section className="paper mission">
          {/* The title says whose care it is, so "his care" in the body reads right. */}
          <h3>{t(goal.goalTitle)}</h3>
          <p>{t(goal.goalBody)}</p>
          <p className="mission-clock">
            <span>{tn('ui.lastBus', goal.startTime)}</span>
            <span>{tn('ui.allowTravel', tripTime({ level, destination }))}</span>
          </p>
        </section>
        <section className="packed-list begin-traveler">
          <p className="begin-who">{t(`char.${traveler}.name`)}{SEPARATOR}{t(`char.${traveler}.role`)}</p>
          {/* On the first run this is the only traveler card, so Lena's donation shows here before any desk (dap.10). */}
          <p className="begin-complication">{t(`char.${traveler}.complication`)}</p>
          <p className="begin-packed">{t('ui.packedList', { list: packedList(picked) })}</p>
        </section>
      </div>
      <div className="controls">
        <button className="primary" onClick={onBegin}>{t('ui.beginCrossing')}</button>
        {onChangeDocuments && <button type="button" className="quiet change-docs" onClick={onChangeDocuments}>{t('ui.changeDocuments')}</button>}
      </div>
    </main>
  );
}

/**
 * Each traveler's five details on the traveler screen, as [label, char.<id>.<key>]:
 * why now, the capability, what ordinary officials may look at (the complication),
 * whom they protect and what they want.
 */
export const TRAVELER_DETAILS = [
  ['why', 'why'], ['can', 'can'], ['asked', 'complication'], ['protects', 'protects'], ['wants', 'wants'],
] as const;

/**
 * Setup 2. The premise is the heading; the cards are a radio group, so a tap
 * selects and only the button moves on. The picked traveler's history waits
 * behind a disclosure, closed until opened.
 */
export function TravelerStep({ initial, count, onBack, onContinue }: { initial: CharacterId | null; count: string; onBack: () => void; onContinue: (c: CharacterId) => void }) {
  const [chosen, setChosen] = useState<CharacterId | null>(initial);
  const [historyOpen, setHistoryOpen] = useState(false);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  // A new pick starts with its history closed.
  const pick = (id: CharacterId) => {
    if (id !== chosen) setHistoryOpen(false);
    setChosen(id);
  };

  // Arrow keys move the selection, as in a native radio group.
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (i + delta + CHARACTER_IDS.length) % CHARACTER_IDS.length;
    pick(CHARACTER_IDS[next]);
    cards.current[next]?.focus();
  };
  const focusable = chosen ?? CHARACTER_IDS[0];

  return (
    <main className="setup traveler-step">
      <StepNav onBack={onBack} label={<PickOut text={t('ui.progress', { count, name: t('ui.traveler') })} part={count} />} />
      <div className="setup-body">
        <p className="setup-title">{t('ui.title')}</p>
        <div className="traveler-scene"><BorderPost /></div>
        <header className="step-head">
          <h2 className="premise">{t('ui.premise')}</h2>
        </header>
        <div className="travelers" role="radiogroup" aria-label={t('ui.pickCharacter')}>
          {CHARACTER_IDS.map((id, i) => (
            <button
              key={id}
              ref={(el) => { cards.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={chosen === id}
              tabIndex={id === focusable ? 0 : -1}
              className="traveler"
              onClick={() => pick(id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <Portrait id={id} className="portrait" />
              <span className="traveler-text">
                <strong className="traveler-name">{t(`char.${id}.name`)}{SEPARATOR}{t(`char.${id}.role`)}</strong>
                <span className="traveler-line">{t(`char.${id}.card`)}</span>
              </span>
              <span className="radio" aria-hidden>{chosen === id && <Icon name="check" />}</span>
            </button>
          ))}
        </div>
        {chosen && (
          <section className="history">
            <button
              type="button"
              className="history-toggle"
              aria-expanded={historyOpen}
              aria-controls="traveler-history"
              onClick={() => setHistoryOpen((o) => !o)}
            >
              {t('ui.readHistory', { name: t(`char.${chosen}.name`) })}
            </button>
            <div id="traveler-history" className="history-detail" hidden={!historyOpen}>
              {/* The five details: why now, what they can do, what officials may look at, whom they protect, what they want (dap.10). */}
              <dl className="traveler-details" data-traveler-details={chosen}>
                {TRAVELER_DETAILS.map(([label, key]) => (
                  <div key={label} data-detail={label}>
                    <dt>{t(`ui.traveler.${label}`)}</dt>
                    <dd>{t(`char.${chosen}.${key}`)}</dd>
                  </div>
                ))}
              </dl>
              <ul className="history-background">
                {CHARACTERS[chosen].background.map((b) => <li key={b}>{t(`bg.${b}`)}</li>)}
              </ul>
            </div>
          </section>
        )}
      </div>
      <div className="controls">
        <button className="primary" disabled={!chosen} onClick={() => chosen && onContinue(chosen)}>
          {chosen ? t('ui.continueAs', { name: t(`char.${chosen}.name`) }) : t('ui.continue')}
        </button>
      </div>
    </main>
  );
}

function Run({ s, dispatch, data, setData, onChoose, onRetry, onNext, onStartOver }: {
  s: RunState;
  dispatch: (a: Action) => void;
  data: SaveData;
  setData: React.Dispatch<React.SetStateAction<SaveData>>;
  /** "Choose a crossing" on the ending: the level list. */
  onChoose: () => void;
  /** "Retry ..." on the ending, the same setup again. Unset in autoplay. */
  onRetry?: () => void;
  /** "Continue to ..." on the ending, the next level as this traveler. Unset in autoplay. */
  onNext?: (level: LevelId) => void;
  /** Start over in the settings sheet. Unset in autoplay. */
  onStartOver?: () => void;
}) {
  const [sheet, setSheet] = useState<'story' | 'evidence' | 'scrutiny' | 'settings' | null>(null);
  const [beats, setBeats] = useState({ at: '', n: 1 });
  const readBefore = useReadBefore(s.seed, data.beatsSeen);
  const explain = useExplanations(s, data.explained, setData);
  // The last officer line still shows before the ending card.
  if (s.ending && !s.reaction) return <Ending s={s} onChoose={onChoose} onRetry={onRetry} onNext={onNext} />;

  // The last reaction at a checkpoint shows with the next queue already set; its officer is the one just left.
  const sceneAt = shownCheckpoint(s);
  const close = () => setSheet(null);
  const queue = s.screen.kind === 'between' && !s.reaction ? s.screen.next : null;
  // How many beats of this queue are up. It lives here so My story lists the messages seen
  // so far; a new run or checkpoint starts again from the first beat.
  const queueAt = `${s.seed}.${queue}`;
  const queueShown = beats.at === queueAt ? beats.n : 1;
  const sceneState: SceneState = {
    away: s.screen.kind === 'wait',
    medicine: s.medicine,
    // The supervisor comes in with the inspection card, not with the desk's reaction before it.
    inspection: s.screen.kind === 'inspection' && inspectionReason(s) ? INSPECTION_BY_ID.get(s.screen.id)?.kind ?? null : null,
  };
  return (
    <main className="run">
      <TopStrip s={s} onScrutiny={() => setSheet('scrutiny')} />
      {queue !== null ? (
        // Keyed by run and checkpoint, so each queue starts again from its first beat.
        <Queue key={queueAt} next={queue} s={s} still={data.settings.reduceMotion} readBefore={readBefore}
          onRead={(key) => setData((d) => (d.beatsSeen.includes(key) ? d : { ...d, beatsSeen: [...d.beatsSeen, key] }))}
          shown={queueShown} setShown={(n) => setBeats({ at: queueAt, n })} onDone={() => dispatch({ type: 'ack' })}
          onTurnBack={canTurnBack(s) ? () => dispatch({ type: 'turnBack' }) : undefined} />
      ) : (
        <>
          <div className={`scene scene-${CHECKPOINTS[sceneAt]} ${data.settings.reduceMotion ? 'still' : ''}`}>
            <div className="officer">
              <CheckpointScene checkpoint={CHECKPOINTS[sceneAt]} state={sceneState} />
              <span className="mono officer-label" aria-hidden>{officerLabel(s)}</span>
            </div>
            <div className="flicker" aria-hidden />
            <AffordLabel s={s} />
          </div>
          <Panel s={s} dispatch={dispatch} reduceWait={data.settings.reduceWait} explain={explain} />
        </>
      )}
      {/* The tray stays on every run screen, so story, evidence and settings are always one tap away. */}
      <nav className="tools">
        <button aria-haspopup="dialog" onClick={() => setSheet('story')}><Icon name="document" /><span className="tool-label">{t('ui.myStory')}</span></button>
        {/* The count is a small badge after the label, so a long label never leaves it alone on a second line. */}
        <button aria-haspopup="dialog" onClick={() => setSheet('evidence')}>
          <Icon name="folder" /><span className="tool-label">{t('ui.evidence')}</span>
          <span className="tool-count">{s.loadout.length - s.used.length}</span>
        </button>
        {/* Gear only: the name is for screen readers, and the sheet's title says it again. */}
        <button className="tool-settings" aria-haspopup="dialog" aria-label={t('ui.settings')} onClick={() => setSheet('settings')}>
          <Icon name="gear" />
        </button>
      </nav>
      <Sheet open={sheet === 'story'} onClose={close} title={t('ui.myStory')}><StoryContent s={s} messages={messagesSoFar(s, queueShown)} /></Sheet>
      <Sheet open={sheet === 'evidence'} onClose={close} title={t('ui.evidence')}><EvidenceContent s={s} /></Sheet>
      <Sheet open={sheet === 'scrutiny'} onClose={close} title={t('ui.scrutiny')}><ScrutinyContent s={s} /></Sheet>
      <Sheet open={sheet === 'settings'} onClose={close} title={t('ui.settings')}>
        {/* Switching keeps the run: the run holds ids, so every string re-renders in the new language. */}
        <Languages onPick={(l) => chooseLocale(l, setData)} />
        <SettingsContent settings={data.settings} onChange={(settings) => setData((d) => ({ ...d, settings }))}
          onStartOver={onStartOver && (() => { close(); onStartOver(); })} />
      </Sheet>
    </main>
  );
}

/**
 * The queue beats read in earlier runs: the save's list as it was when this run
 * began, so a beat first read on this run is not offered as skippable on it.
 */
function useReadBefore(seed: number, beatsSeen: readonly string[]): ReadonlySet<string> {
  const [read, setRead] = useState<{ seed: number; keys: ReadonlySet<string> }>(() => ({ seed, keys: new Set(beatsSeen) }));
  // Adjusting state while rendering, as React allows for values derived from earlier renders.
  if (read.seed !== seed) {
    const next = { seed, keys: new Set(beatsSeen) };
    setRead(next);
    return next.keys;
  }
  return read.keys;
}

/**
 * First-run explanations this screen triggers (src/game/explain.ts). They are saved as shown
 * the moment the screen shows them, so a reload, Retry or New crossing never shows them
 * again, and they stay up until this screen is left. The screen is the run state object:
 * every action makes a new one, and a save change that is not an action keeps it.
 */
function useExplanations(s: RunState, explained: readonly string[], setData: React.Dispatch<React.SetStateAction<SaveData>>): Explanation[] {
  const [here, setHere] = useState<{ s: RunState; ids: Explanation[] }>(() => ({ s, ids: explanationsDue(s, explained) }));
  let now = here;
  // Adjusting state while rendering, as React allows for values derived from earlier renders.
  if (here.s !== s) {
    now = { s, ids: explanationsDue(s, explained) };
    setHere(now);
  }
  const ids = now.ids;
  useEffect(() => {
    if (ids.length) setData((d) => ({ ...d, explained: markShown(d.explained, ids) }));
  }, [ids, setData]);
  return ids;
}

/**
 * The story beat ("Your mother answers."), then the result rows under
 * it, one per change ("Visit verified.", "Customs has your mother's number."),
 * then what it resolves for later ("The prescription is settled."), then a button that says
 * what comes next. Happened, changed and resolves are separate blocks, so what happened in
 * the scene never reads as one paragraph with what it changed.
 */
export function Reaction({ s, dispatch, explain = [] }: { s: RunState; dispatch: (a: Action) => void; explain?: readonly Explanation[] }) {
  const changes = s.changes ?? [];
  return (
    <>
      <section className="panel paper reaction" aria-live="polite">
        <div className="story-beat" data-line="happened">
          {s.reaction!.map((r, i) => <p key={i} className="said">{t(r.key, r.vars)}</p>)}
        </div>
        <ChangeLines changes={changes.filter((c) => !c.resolves)} />
        <ChangeLines changes={changes.filter((c) => c.resolves)} resolves />
        <Explain ids={explain} />
      </section>
      <div className="controls">
        <button className="primary" autoFocus onClick={() => dispatch({ type: 'ack' })}>{t(nextActionKey(s))}</button>
      </div>
    </>
  );
}

/**
 * The queue before a checkpoint, one beat per tap (on the scene, the message or the button).
 * A short scene cropped around the booth, then the current beat alone under it: a phone
 * message with its sender, or what is said or seen. Earlier messages stay in My story.
 * The strip already says "In the queue", so the scene does not.
 * The last beat (the clerk's "Next.") swaps Continue for the walk up to the officer, which is the engine's ack.
 * In the passport queue the last beat also offers to leave the queue (onTurnBack), the one
 * early point to turn back before any desk decides (canTurnBack() in src/game/engine.ts).
 * A beat read in an earlier run (readBefore) offers one tap past every read beat in a row,
 * up to the next new one or the last.
 */
function Queue({ next, s, still, readBefore, onRead, shown, setShown, onDone, onTurnBack }: {
  next: number; s: RunState; still: boolean; readBefore: ReadonlySet<string>; onRead: (key: string) => void;
  shown: number; setShown: (n: number) => void; onDone: () => void; onTurnBack?: () => void;
}) {
  const beats = queueBeats(next, s);
  const done = shown >= beats.length;
  const seen = beats.slice(0, shown);
  const current = seen[seen.length - 1];
  const advance = () => { if (!done) setShown(shown + 1); };
  useEffect(() => onRead(current.key), [current.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Past the read beats in a row after this one: to the next new beat, or the last.
  const fresh = beats.findIndex((b, i) => i >= shown && !readBefore.has(b.key));
  const skipTo = fresh === -1 ? beats.length : fresh + 1;
  const canSkip = !done && readBefore.has(current.key) && skipTo > shown + 1;
  // In the passport queue the booth light turns green on the clerk's "Next.".
  const art = next === 0 ? <QueueScene light={seen.some((b) => b.light === 'green') ? 'green' : 'red'} />
    : next === 1 ? <CustomsQueueScene />
    : <InterviewQueueScene />;

  return (
    <>
      <div className={`scene scene-${CHECKPOINTS[next]} queue-scene ${still ? 'still' : ''}`} onClick={advance}>
        {art}
        <div className="flicker" aria-hidden />
      </div>
      <section className={`panel queue-beat ${current.kind}`} aria-live="polite" onClick={advance}>
        <p key={current.key} className="msg" data-kind={current.kind}>
          {current.from && <span className="msg-from">{t(`msg.from.${current.from}`)}</span>}
          {t(current.key)}
        </p>
      </section>
      <div className="controls">
        <button className="primary" autoFocus onClick={done ? onDone : advance}>
          {done ? t(`queue.${next}.go`) : t('ui.continue')}
        </button>
        {canSkip && <button className="turn-back skip-read" onClick={() => setShown(skipTo)}>{t('ui.skipRead')}</button>}
        {done && onTurnBack && <button className="turn-back" onClick={onTurnBack}>{t(`queue.${next}.turnBack`)}</button>}
      </div>
    </>
  );
}

/** Questions up to this many characters ("Purpose of your visit?") show as a bigger heading. */
const SHORT_QUESTION = 40;

/** First-run explanations (src/game/explain.ts), one short line each, under what triggered them. */
function Explain({ ids }: { ids: readonly Explanation[] }) {
  if (!ids.length) return null;
  return <div className="explain" data-explain>{ids.map((e) => <p key={e} data-explain-id={e}>{t(`explain.${e}`)}</p>)}</div>;
}

export function Panel({ s, dispatch, reduceWait, explain }: { s: RunState; dispatch: (a: Action) => void; reduceWait: boolean; explain: readonly Explanation[] }) {
  if (s.reaction) return <Reaction s={s} dispatch={dispatch} explain={explain} />;
  const sc = s.screen;

  // Queue renders the between screen; Run only gets here with an officer line still showing.
  if (sc.kind === 'between') return null;

  if (sc.kind === 'wait') return <Waiting s={s} dispatch={dispatch} reduceWait={reduceWait} />;

  const id = sc.kind === 'encounter' || sc.kind === 'inspection' ? sc.id : '';
  const prefix = sc.kind === 'inspection' ? 'insp' : 'enc';
  const question = t(questionKey(s, prefix, id), questionVars(s, id));
  // The question sits right on top of the answers, in one dark panel whatever its length,
  // so it never looks like the cream answer cards under it. A short one is a bigger heading.
  // A challenge card quotes what you said and the fact that catches it, so it is never short.
  const caught = sc.kind === 'encounter' ? caughtLine(s, id) : undefined;
  const short = !caught && question.length <= SHORT_QUESTION;
  // On reaching a desk, one line says what this officer cares about.
  const desk = deskIntro(s);
  // On every desk card, one line of what this officer already knows, from the file.
  const known = knownLine(s);
  // On an inspection card, the claim on file it may touch (dap.17).
  const remind = remindLine(s);
  // Once the bus is out of reach, say so plainly and offer to finish instead of more clicking.
  const finishing = canFinish(s);
  // The list behind "Show a document" keeps only the question over the documents,
  // and a way back to the other answers under them.
  const list = !!s.documentList;
  // At the last desk, the point the supervisor announced she checks before admission.
  const supervisor = supervisorLine(s);
  return (
    <>
      <section className={`panel ask ${short ? 'ask-short' : 'ask-card'} ${sc.kind === 'inspection' ? 'inspection' : ''}`} aria-live="polite">
        {finishing && !list && <p className="priority doomed">{t('ui.doomed')}</p>}
        {desk && !list && <p className="priority">{t(`officer.${desk}.priority`)}</p>}
        {supervisor && !list && <p className="known supervisor" data-supervisor>{t(supervisor)}</p>}
        {known.length > 0 && !list && <p className="known" data-known>{known.map((k) => t(k.key, k.vars)).join(' ')}</p>}
        {remind && <p className="known remind" data-remind>{t(remind.key, remind.vars)}</p>}
        <h2 className="question">{question}</h2>
        {caught && !list && <p className="caught">{t(caught.key, caught.vars)}</p>}
        <Explain ids={explain} />
      </section>
      <div className="controls stack">
        {options(s).map((o) => (
          <button
            key={o.card ? `${o.approach.id}.${o.card}` : o.approach.id}
            className="choice"
            disabled={!!o.blocked}
            onClick={() => dispatch(chooseAction(o))}
          >
            <span className="choice-label">{optionLabel(s, o)}</span>
            <ConsequenceLine o={o} cardKey={`${prefix}.${id}.${o.approach.id}`} s={s} />
          </button>
        ))}
        {list && (
          <button className="turn-back back-to-answers" onClick={() => dispatch({ type: 'back' })}>{t('ui.backToAnswers')}</button>
        )}
        {finishing && (
          <button className="primary finish" onClick={() => dispatch({ type: 'finish' })}>{t('ui.finishQuickly')}</button>
        )}
      </div>
    </>
  );
}

/**
 * The time budget for the answers on screen: hours left minus the trip after the border
 * (afford()), on the scene's lower edge right over the question, so it takes no height
 * from a card that needs every pixel to keep its answers on screen. Only while answers
 * show, and not once the bus is lost (the card says that instead).
 */
export function AffordLabel({ s }: { s: RunState }) {
  const answering = !s.reaction && !s.ending && (s.screen.kind === 'encounter' || s.screen.kind === 'inspection');
  const budget = answering && !canFinish(s) ? afford(s) : undefined;
  if (!budget) return null;
  return <span className="afford-label" data-afford>{budget.n ? tn(budget.key, budget.n) : t(budget.key)}</span>;
}

/** A blocked option has no card or person to name, so it gets a generic label. */
function optionLabel(s: RunState, o: Option): string {
  if (o.blocked === 'noCard' || o.blocked === 'shown' || o.blocked === 'notFor' || o.documents) return t('ui.showDocument');
  if (o.blocked === 'noContact' || o.blocked === 'noOther') return t('ui.nameSomeone');
  const vars: Record<string, string> = {};
  if (o.card) vars.card = vars.cardThe = o.card;
  if (o.contact) vars.contact = vars.contactMine = o.contact;
  return t(answerKey(s, o.approach.id, 'label'), vars);
}

/**
 * A check: one plain line saying what they are doing ("They're checking your passport."),
 * the latest observation under it, then the actions. Beats play on their own (2-5 s, or
 * 0.6 s with shorter waits) and a tap skips ahead; the buttons show once they are done.
 */
function Waiting({ s, dispatch, reduceWait }: { s: RunState; dispatch: (a: Action) => void; reduceWait: boolean }) {
  const sc = s.screen as Extract<RunState['screen'], { kind: 'wait' }>;
  const done = sc.shown >= sc.beats.length;
  const cp = CHECKPOINTS[Math.min(s.checkpoint, 2)];
  const delay = useMemo(() => beatDelayMs(sc.beats[sc.shown] ?? 0, reduceWait), [reduceWait, sc.shown, sc.beats]);
  const beat = sc.shown > 0 ? sc.beats[sc.shown - 1] : null;
  const seen = observation(s);
  const protectedContact = CHARACTERS[s.character].protectedContact;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => { sound.tick(); dispatch({ type: 'beat' }); }, delay);
    return () => clearTimeout(timer);
  }, [done, delay, dispatch, sc.shown]);

  return (
    <>
      <section
        className="panel paper waiting"
        aria-live="polite"
        onClick={() => { if (!done) dispatch({ type: 'beat' }); }}
      >
        <h2 className="question">{t(`check.${sc.check}.title`)}</h2>
        {/* A check in stages ends on what you notice before the result (observation()). */}
        {seen ? <p className="beat">{t(seen)}</p> : beat !== null && <p key={beat} className="beat">{t(`beat.${cp}.${beat}`)}</p>}
        {!done && <p className="muted skip">{t('ui.tapToSkip')}</p>}
      </section>
      <div className="controls stack">
        {done && waitActions(s).map((w) => (
          <button
            key={w.action}
            className={w.action === 'wait' ? 'primary wait-go' : 'choice'}
            disabled={!!w.blocked}
            onClick={() => { sound.result(); dispatch({ type: 'waitAction', action: w.action }); }}
          >
            {w.action === 'wait' ? t(waitKey(sc.check, 'wait', 'label')) : (
              <>
                <span className="choice-label">{w.blocked ? t('ui.nameSomeone') : t(waitKey(sc.check, w.action, 'label'), w.contact ? { contact: w.contact } : {})}</span>
                <span className={`consequence ${w.blocked ? 'blocked' : ''}`}>
                  <Icon name={w.action === 'ask' ? 'clock' : 'document'} />
                  <span className="consequence-text">
                    {/* A contact reads like the answer cards: what it shares, red only for the protected one. */}
                    <span className={`part ${w.blocked ? 'plain' : w.contact === protectedContact ? 'red' : w.contact ? 'plain' : 'amber'}`}>
                      {w.blocked ? t(`ui.blocked.${w.blocked}`) : t(w.contact ? `contact.${w.contact}.shares` : waitKey(sc.check, w.action, 'detail'))}
                    </span>
                    {/* After the guaranteed cost, the possible gain: "May verify your address". */}
                    {!w.blocked && w.contact && w.vouches && (
                      <>{SEPARATOR}<span className="part plain">{t(`contact.${w.contact}.can.${w.vouches}`)}</span></>
                    )}
                  </span>
                </span>
              </>
            )}
          </button>
        ))}
      </div>
    </>
  );
}

/**
 * The ending (Yury's ending review, 2026-11-10), in this order: the outcome and the
 * ending's name, a short arrival scene (the picture and one paragraph), then what
 * happened after: each cost worst first under its time heading ("The following morning"),
 * and the later beat (laterBeat()) as its own line, led by its own time ("Three days
 * later"), with the choice that caused it; after a missed bus or flight it is one short
 * line (laterLines()). With no cost there is no heading (dap.39).
 * Then the run summary, where the medicine and the protected contact show (and only
 * there), and the buttons, each a next step that says where it goes (dap.8): "See border
 * records", which opens the records alone, "Retry Arrival" (the same setup, onRetry),
 * "Choose a crossing" (the level list, onChoose) and, when a level follows this one,
 * "Continue to Departure" as the strong one (onNext). With no level after it, Choose a
 * crossing is the strong one.
 */
export function Ending({ s, onChoose, onRetry, onNext }: {
  s: RunState;
  onChoose: () => void;
  onRetry?: () => void;
  onNext?: (level: LevelId) => void;
}) {
  const [story, setStory] = useState(false);
  const level = s.level ?? DEFAULT_LEVEL;
  const next = onNext ? nextLevel(level) : undefined;
  const ending = s.ending ?? endingFor(s);
  const text = endingText(s);
  const cost = consequences(s);
  const later = laterBeat(s);
  const decided = decisive(s);
  const rest = unlistedHours(s);
  const linked = chains(s);
  // The same hint as the packing list while the card runs on under the sticky buttons.
  const { ref, more, onScroll } = useMoreBelow<HTMLElement>();
  return (
    <main className={`ending ending-${ending}`} ref={ref} onScroll={onScroll}>
      <p className="setup-title">{t('ui.title')}</p>
      <section className="paper ending-card">
        <p className="mono outcome">{t(ending === 'turnedBack' ? 'ui.crossingRefused' : 'ui.crossingComplete')}</p>
        <h1>{t(`ending.${text}.title`)}</h1>
        {/* What this ending costs, under its title (dap.9): missing the bus says what is lost. */}
        {has(`ending.${text}.lost`) && <p className="lost">{t(`ending.${text}.lost`)}</p>}
        <div className="arrival">
          <div className="ending-scene">
            {/* Departure leaves for a flight, so its home endings show the plane, not the ward. */}
            {ending === 'turnedBack' ? <BorderPost closed />
              : text === 'missedBus' ? <EmptyStop medicine={s.medicine} />
              : ending === 'tooLate' ? <NightBus medicine={s.medicine} />
              : s.level === 'departure' ? <PlaneWindow />
              : <Ward />}
          </div>
          <p className="epilogue">{t(endingBody(s, text))}</p>
        </div>
        {(cost.length > 0 || later) && (
          <section className="later">
            {cost.length > 0 && (
              <>
                {/* The time heading is the costs' own: the later beat names its own time (dap.39). */}
                <h2 className="mono later-heading">{t('ending.later.heading')}</h2>
                {/* Worst first, a heading and one line each, no severity tag (pfi.13 notes). */}
                <ul className="costs">
                  {cost.map((l, i) => (
                    <li key={i} className={`cost ${l.kind}${i === 0 ? ' worst' : ''}`}>
                      <h3 className="cost-title">{t(`${l.key}.title`, l.vars)}</h3>
                      {/* Why naming them did this (EndingLine.reason), before what it did. */}
                      {l.reason && <p className="cost-reason">{t(l.reason, l.vars)}</p>}
                      <p className="cost-line">{t(l.key, l.vars)}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {/* Days later, after the crossing's result, which it never changes. It has its own
                time heading, so the costs' "The following morning" never stands over it (dap.39). */}
            {later && (
              <div className={`beat beat-${later.id}`}>
                {laterLines(s).map((l) => l.part === 'when'
                  ? <h2 key={l.key} className="mono beat-when">{t(l.key)}</h2>
                  : <p key={l.key} className={`beat-${l.part}`}>{t(l.key, l.vars)}</p>)}
              </div>
            )}
          </section>
        )}
        <div className="run-summary">
          <h3 className="mono">{t('ui.runSummary')}</h3>
          <dl className="result-rows">
            {resultRows(s).map((r) => (
              <div key={r.label} className="result-row">
                <dt>{r.label}</dt>
                <dd className={r.tone}>{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {/* The answers that decided the run, from its own record, then the three axes they moved (dap.7). */}
        <section className="decided">
          <h3 className="mono">{t('ending.decided.heading')}</h3>
          {decided.length > 0 && (
            <ol className="decisive">
              {decided.map((d, i) => (
                <li key={i} className="decisive-answer">
                  <span className="decisive-desk">{d.inspection ? t('ending.decided.inspection') : t('ending.decided.at', { desk: d.desk })}</span>
                  <span className="decisive-label">{t(d.key, d.vars)}</span>
                  <span className="decisive-cost">
                    {d.costs.map((c, j) => (
                      <span key={j} className={`tone-${c.tone}`}>{j > 0 && SEPARATOR}{c.n === undefined ? t(c.key, c.vars) : tn(c.key, c.n, c.vars)}</span>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {/* The hours the answers left off the list cost, so the hours add up (unlistedHours()). */}
          {rest > 0 && <p className="decided-rest">{tn('ending.decided.rest', rest)}</p>}
          {/* What led to what (dap.18): a desk that took what an earlier one verified, and a follow-up something on file brought. */}
          {linked.length > 0 && (
            <ul className="chains">
              {linked.map((c) => (
                <li key={c.kind} className={`chain chain-${c.kind}`}>
                  {c.n === undefined ? t(c.key, c.vars) : tn(c.key, c.n, c.vars)}
                  {c.costs?.map((x, j) => (
                    <span key={j} className={`tone-${x.tone}`}>{j === 0 ? ' ' : SEPARATOR}{x.n === undefined ? t(x.key, x.vars) : tn(x.key, x.n, x.vars)}</span>
                  ))}
                </li>
              ))}
            </ul>
          )}
          <ul className="axes">
            {axisLines(s).map((l) => (
              <li key={l.axis} className={`axis axis-${l.axis}`}><strong>{t(`ending.axis.${l.axis}`)}:</strong> {t(l.key, l.vars)}</li>
            ))}
          </ul>
        </section>
      </section>
      {/* Sticky, so the next steps stay in view however long the story above runs (pfi.9). */}
      <div className="controls">
        {more && <p className="more-below" aria-hidden>{t('ui.moreBelow')} <span>↓</span></p>}
        {/* The quiet buttons share one row, so the ending still fits the phone with all of them. */}
        <div className="ending-row">
          <button className="choice see-file" aria-haspopup="dialog" onClick={() => setStory(true)}>{t('ui.seeOnFile')}</button>
          {onRetry && <button className="choice retry" onClick={onRetry}>{t('ui.retry', { level: t(LEVELS[level].title) })}</button>}
          {next && <button className="choice choose-crossing" onClick={onChoose}>{t('ui.pickLevel')}</button>}
        </div>
        {next && onNext
          ? <button className="primary continue-next" onClick={() => onNext(next)}>{t('ui.continueTo', { level: t(LEVELS[next].title) })}</button>
          : <button className="primary choose-crossing" onClick={onChoose}>{t('ui.pickLevel')}</button>}
      </div>
      {/* The records alone: the epilogue and the consequences stay on the ending screen above. */}
      <Sheet open={story} onClose={() => setStory(false)} title={t('ui.borderRecords')}>
        <StoryRecords s={s} />
      </Sheet>
    </main>
  );
}

/** The run summary under the story: hours left, the medicine (not on Departure), the contact the traveler was asked to protect. */
function resultRows(s: RunState): { label: string; value: string; tone: 'plain' | 'red' }[] {
  const ch = CHARACTERS[s.character];
  // The exact result ("Added to watch list"), from the same consequence heading.
  const contact = protectedRow(s);
  return [
    // The label is Yury's (ending review, 2026-11-10); the value reads in hours, as every clock in the game.
    { label: t('ui.timeLeftRow'), value: tn('ui.hours', s.time), tone: 'plain' },
    // Red only for a confirmed serious consequence (docs/plan.md "UI rules").
    // Departure carries only his empty box out, so its summary has no medicine row (dap.32).
    ...(s.level === 'departure' ? [] : [{ label: t('ui.medicineRow'), value: t(s.medicine ? 'ui.kept' : 'ui.lost'), tone: s.medicine ? 'plain' as const : 'red' as const }]),
    {
      label: capitalize(t(`contact.${ch.protectedContact}`)),
      value: t(contact.key, contact.vars),
      tone: contact.tone,
    },
  ];
}
