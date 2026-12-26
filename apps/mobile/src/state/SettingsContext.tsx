/**
 * Reader settings: the selected translation editions, reading mode, the single
 * "Reading → Translations" choice, reciter, and font scale — all persisted to
 * the shared `ul.*` keys. Also loads the translation catalogue from `/editions`
 * so the manager can group and search it (pure logic lives in `core`).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { QuranScript, ReciterPlugin, Translation } from "@ummahlibrary/core";
import { api, type TafsirMeta } from "../api";
import { mobileSettingsStore as store } from "./settings-store";
import { readTafsirCompare, writeTafsirCompare } from "../tafsir-compare-store";
import { onSyncApplied } from "../lib/sync/sync-events";
import { RECITER, TAFSIRS } from "../plugins";
import { defaultEditions, MAX_SCALE, MIN_SCALE, type ReadingMode } from "../types";
import { ignoreStale } from "../utils";
import { type Comfort, DEFAULT_COMFORT, mergeComfort } from "../comfort";
import { readComfort, writeComfort } from "../comfort-store";
import { useI18n } from "../i18n/I18nProvider";

interface SettingsValue {
  editions: string[];
  /** True once the reader has chosen translations (including none) — ADR 0041. */
  editionsChosen: boolean;
  /** Confirm the default shown before choosing, so it stops following the language. */
  keepEditions: () => void;
  readingMode: ReadingMode;
  readingTranslation: string | null;
  reciterId: string;
  /** Every reciter on offer, and the chosen one. */
  reciters: ReciterPlugin[];
  reciter: ReciterPlugin;
  tafsirId: string;
  /** Editions shown side by side in the per-āyah tafsir panel (#141); [] = just tafsirId. */
  tafsirCompare: string[];
  scale: number;
  /** Show the per-āyah Latin transliteration line under the Arabic (#150). */
  transliteration: boolean;
  /** Show per-word Latin transliteration beneath each Arabic word (#144). */
  wordTransliteration: boolean;
  /** Tap an Arabic word to hear just that word recited (#145). */
  tapToHear: boolean;
  /** Arabic script: "uthmani" (default) or "indopak" (ADR 0035). */
  script: QuranScript;
  catalogue: Translation[];
  tafsirs: TafsirMeta[];
  setEditions: (ids: string[]) => void;
  setReadingMode: (mode: ReadingMode) => void;
  setReadingTranslation: (id: string) => void;
  setReciterId: (id: string) => void;
  setTafsirId: (id: string) => void;
  setTafsirCompare: (ids: string[]) => void;
  setScale: (scale: number | ((prev: number) => number)) => void;
  setTransliteration: (on: boolean) => void;
  setWordTransliteration: (on: boolean) => void;
  setTapToHear: (on: boolean) => void;
  setScript: (script: QuranScript) => void;
  /**
   * Reading comfort + app mode (ADR 0041): translation size, emphasis, larger
   * buttons, reduced motion, Easy mode, habit display. Device-local `ul.comfort`.
   */
  comfort: Comfort;
  setComfort: (patch: Partial<Comfort>) => void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

const clampScale = (n: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, n));

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const [editions, setEditionsState] = useState<string[]>(() => defaultEditions());
  const [editionsChosen, setEditionsChosen] = useState(false);
  const [readingMode, setReadingModeState] = useState<ReadingMode>("translation");
  const [readingTranslation, setReadingTranslationState] = useState<string | null>(null);
  const [reciterId, setReciterIdState] = useState<string>(RECITER.id);
  const [tafsirId, setTafsirIdState] = useState<string>(TAFSIRS[0].id);
  const [tafsirCompare, setTafsirCompareState] = useState<string[]>([]);
  const [scale, setScaleState] = useState<number>(1);
  const [transliteration, setTransliterationState] = useState<boolean>(false);
  const [wordTransliteration, setWordTransliterationState] = useState<boolean>(false);
  const [tapToHear, setTapToHearState] = useState<boolean>(false);
  const [script, setScriptState] = useState<QuranScript>("uthmani");
  const [comfort, setComfortState] = useState<Comfort>(DEFAULT_COMFORT);
  const [catalogue, setCatalogue] = useState<Translation[]>([]);
  const [tafsirs, setTafsirs] = useState<TafsirMeta[]>([]);
  const [reciters, setReciters] = useState<ReciterPlugin[]>([RECITER]);
  const reciter = reciters.find((r) => r.id === reciterId) ?? RECITER;

  // Guards `loadPrefs`'s reload against racing a local setter the same way
  // `PrayerTrackerScreen`/`LibraryContext` could (iterations 44/51):
  // `onSyncApplied` fires on both a sync round and app foreground, and
  // `loadPrefs` re-reads every preference unconditionally each time —
  // without this, a toggle tapped right as that fires could get silently
  // reverted by a reload whose read started before the tap's write landed.
  const writeGen = useRef(0);

  const loadPrefs = useCallback(async () => {
    const gen = writeGen.current;
    const currentGen = () => writeGen.current;
    const s = await store.read();
    // A stored set (even [] = "None — Arabic only") is the reader's choice.
    if (Array.isArray(s.editions)) {
      ignoreStale(currentGen, gen, setEditionsState)(s.editions);
      ignoreStale(currentGen, gen, setEditionsChosen)(true);
    }
    if (
      s.readingMode === "translation" ||
      s.readingMode === "reading" ||
      s.readingMode === "reading-tr"
    )
      ignoreStale(currentGen, gen, setReadingModeState)(s.readingMode);
    if (s.readingTranslation)
      ignoreStale(currentGen, gen, setReadingTranslationState)(s.readingTranslation);
    if (s.reciter) ignoreStale(currentGen, gen, setReciterIdState)(s.reciter);
    if (s.tafsir) ignoreStale(currentGen, gen, setTafsirIdState)(s.tafsir);
    if (s.scale != null) ignoreStale(currentGen, gen, setScaleState)(clampScale(s.scale));
    if (s.transliteration != null)
      ignoreStale(currentGen, gen, setTransliterationState)(s.transliteration);
    if (s.wordTransliteration != null)
      ignoreStale(currentGen, gen, setWordTransliterationState)(s.wordTransliteration);
    if (s.tapToHear != null) ignoreStale(currentGen, gen, setTapToHearState)(s.tapToHear);
    if (s.script === "uthmani" || s.script === "indopak")
      ignoreStale(currentGen, gen, setScriptState)(s.script);
    const c = await readComfort();
    ignoreStale(currentGen, gen, setComfortState)(c);
  }, []);

  useEffect(() => {
    void loadPrefs();
    void readTafsirCompare().then(setTafsirCompareState);
    void api
      .listTranslationCatalog()
      .then(setCatalogue)
      .catch(() => setCatalogue([]));
    void api
      .listReciters()
      .then((list) => {
        if (list.length) setReciters(list);
      })
      .catch(() => undefined);
    void api
      .listTafsirs()
      .then(setTafsirs)
      .catch(() => setTafsirs([]));
    // Re-read prefs when a sync round pulls in a remote change (the catalogue is static).
    return onSyncApplied(() => void loadPrefs());
  }, [loadPrefs]);

  // Before a choice, the translation follows the interface language.
  useEffect(() => {
    if (!editionsChosen) setEditionsState(defaultEditions(locale));
  }, [locale, editionsChosen]);

  const setEditions = useCallback((ids: string[]) => {
    writeGen.current++;
    // [] is a real choice now: "None — Arabic only" (ADR 0041).
    setEditionsState(ids);
    setEditionsChosen(true);
    void store.writeEditions(ids);
  }, []);

  const keepEditions = useCallback(() => {
    writeGen.current++;
    setEditionsChosen(true);
    setEditionsState((cur) => {
      void store.writeEditions(cur);
      return cur;
    });
  }, []);

  const setReadingMode = useCallback((mode: ReadingMode) => {
    writeGen.current++;
    setReadingModeState(mode);
    void store.writeReadingMode(mode);
  }, []);

  const setReadingTranslation = useCallback((id: string) => {
    writeGen.current++;
    setReadingTranslationState(id);
    void store.writeReadingTranslation(id);
  }, []);

  const setReciterId = useCallback((id: string) => {
    writeGen.current++;
    setReciterIdState(id);
    void store.writeReciter(id);
  }, []);

  const setTafsirId = useCallback((id: string) => {
    writeGen.current++;
    setTafsirIdState(id);
    void store.writeTafsir(id);
  }, []);

  const setTafsirCompare = useCallback((ids: string[]) => {
    setTafsirCompareState(ids);
    void writeTafsirCompare(ids);
  }, []);

  // Accepts an updater function (like setState) so rapid taps on the A-/A+
  // stepper each apply on top of the latest value instead of racing on a
  // stale `scale` closure — see the identical fix for TasbihScreen's dial.
  const setScale = useCallback((next: number | ((prev: number) => number)) => {
    writeGen.current++;
    setScaleState((prev) => {
      const clamped = clampScale(typeof next === "function" ? next(prev) : next);
      void store.writeScale(clamped);
      return clamped;
    });
  }, []);

  const setTransliteration = useCallback((on: boolean) => {
    writeGen.current++;
    setTransliterationState(on);
    void store.writeTransliteration(on);
  }, []);

  const setWordTransliteration = useCallback((on: boolean) => {
    writeGen.current++;
    setWordTransliterationState(on);
    void store.writeWordTransliteration(on);
  }, []);

  const setTapToHear = useCallback((on: boolean) => {
    writeGen.current++;
    setTapToHearState(on);
    void store.writeTapToHear(on);
  }, []);

  const setScript = useCallback((next: QuranScript) => {
    writeGen.current++;
    setScriptState(next);
    void store.writeScript(next);
  }, []);

  const setComfort = useCallback((patch: Partial<Comfort>) => {
    writeGen.current++;
    setComfortState((prev) => {
      const next = mergeComfort(prev, patch);
      void writeComfort(next);
      return next;
    });
  }, []);

  const value = useMemo<SettingsValue>(
    () => ({
      editions,
      editionsChosen,
      keepEditions,
      readingMode,
      readingTranslation,
      reciterId,
      reciters,
      reciter,
      tafsirId,
      tafsirCompare,
      scale,
      transliteration,
      wordTransliteration,
      tapToHear,
      script,
      catalogue,
      tafsirs,
      setEditions,
      setReadingMode,
      setReadingTranslation,
      setReciterId,
      setTafsirId,
      setTafsirCompare,
      setScale,
      setTransliteration,
      setWordTransliteration,
      setTapToHear,
      setScript,
      comfort,
      setComfort,
    }),
    [
      editions,
      editionsChosen,
      keepEditions,
      readingMode,
      readingTranslation,
      reciterId,
      reciters,
      reciter,
      tafsirId,
      tafsirCompare,
      scale,
      transliteration,
      wordTransliteration,
      tapToHear,
      script,
      catalogue,
      tafsirs,
      setEditions,
      setReadingMode,
      setReadingTranslation,
      setReciterId,
      setTafsirId,
      setTafsirCompare,
      setScale,
      setTransliteration,
      setWordTransliteration,
      setTapToHear,
      setScript,
      comfort,
      setComfort,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
