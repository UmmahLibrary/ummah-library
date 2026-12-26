"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type ReciterPlugin,
  ayahCountOf,
  cyclePlaybackRate,
  downloadSurahAudio,
  quranComAudioUrl,
  reciterAudioUrl,
  repeatRange,
} from "@ummahlibrary/core";
import { N, Icon } from "@ummahlibrary/ui";
import { readReciter, writeReciter } from "../lib/reader-prefs";
import { LOOP_EVENT, readLoop, readRate, writeLoop, writeRate } from "../lib/reader-prefs-store";
import { type Segment, bundledSegments } from "../lib/audio-timing";
import { webAudioStore } from "../lib/audio-store";
import { useIntl } from "../i18n/I18nProvider";
import { scrollBehavior } from "../lib/motion";
import { followAyah, followWord } from "../lib/audio-follow";

const RECITER_KEY = "ul.reciter";
/** How long hand scrolling holds off following the recited word. */
const SCROLL_HOLD_MS = 4000;

/** Repeat-count choices for an A→B range loop (∞ repeats until stopped). */
const REPEAT_COUNTS: { label: string; value: number }[] = [
  { label: "∞", value: Infinity },
  { label: "2×", value: 2 },
  { label: "3×", value: 3 },
  { label: "5×", value: 5 },
  { label: "10×", value: 10 },
];
const rateLabel = (rate: number): string => `${rate}×`;

interface Verse {
  sura: number;
  aya: number;
}
const keyOf = (v: Verse): string => `${v.sura}:${v.aya}`;
const parseKey = (key: string): Verse => {
  const [sura, aya] = key.split(":").map(Number);
  return { sura: sura!, aya: aya! };
};

interface Timing {
  url: string;
  segments: Segment[];
}

const timingCache = new Map<string, Promise<Timing | null>>();
/** Live word timings from the quran.com API — the fallback for reciters/ayahs that
 *  aren't in the bundled quran-align set (ADR 0036). */
function fetchTiming(recitationId: number, verseKey: string): Promise<Timing | null> {
  const cacheKey = `${recitationId}:${verseKey}`;
  let pending = timingCache.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch(
          `https://api.quran.com/api/v4/verses/by_key/${verseKey}?audio=${recitationId}`,
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          verse?: { audio?: { url: string; segments: Segment[] } };
        };
        const audio = data.verse?.audio;
        return audio ? { url: quranComAudioUrl(audio.url), segments: audio.segments } : null;
      } catch {
        return null;
      }
    })();
    timingCache.set(cacheKey, pending);
  }
  return pending;
}

/**
 * Audio URL + word timings for one verse (ADR 0036). Prefers the bundled
 * quran-align timings (offline, no API): for those, the audio comes from the
 * reciter's own everyayah template via `reciterAudioUrl`. Falls back to the live
 * quran.com timing API for reciters/ayahs the bundle doesn't cover, then to plain
 * audio with no highlighting.
 */
async function getTiming(reciter: ReciterPlugin, verseKey: string): Promise<Timing> {
  const [sura, aya] = verseKey.split(":").map(Number) as [number, number];
  const bundled = await bundledSegments(reciter.id, sura, aya);
  if (bundled) return { url: reciterAudioUrl(reciter, { sura, aya }), segments: bundled };
  if (reciter.quranComId) {
    const live = await fetchTiming(reciter.quranComId, verseKey);
    if (live) return live;
  }
  return { url: reciterAudioUrl(reciter, { sura, aya }), segments: [] };
}

/**
 * Audio player for an ordered list of verses, which may span surahs (used by
 * both the surah reader and the juzʾ reader). Each ayah block must have
 * id="sura:aya"; play buttons use data-play-key (play from there) or
 * data-play-one (play just that ayah). Words highlight via quran.com timing.
 */
export function ReadingAudio({
  verses,
  reciters,
  variant = "inline",
  onAyah,
  startVerse,
  positionLabel,
  trailing,
  above,
}: {
  verses: Verse[];
  reciters: ReciterPlugin[];
  /** "inline" = compact bar inside content (juzʾ); "dock" = fixed bottom player (surah reader). */
  variant?: "inline" | "dock";
  /** Called when an āyah starts playing — lets the reader advance its resume position. */
  onAyah?: (verse: Verse) => void;
  /** Where a fresh ▶ should begin (the reader's current āyah). Falls back to the
   *  first verse when it returns null. */
  startVerse?: () => Verse | null;
  /** Dock only: where the reader is, e.g. "Āyah 10 of 110 · Juz 15 · Page 294". */
  positionLabel?: string;
  /**
   * Dock only: extra control at the end of the main row (the Recite toggle).
   * A phone has room for one panel above the row, so it is told when the
   * Options or A–B panel is open and can close them.
   */
  trailing?: (dock: { panelOpen: boolean; closePanels: () => void }) => ReactNode;
  /** Dock only: an in-flow row above the main row (the "Back to" chip). */
  above?: ReactNode;
}) {
  const [reciterId, setReciterId] = useState(reciters[0]?.id ?? "");
  // Localized strings for the reader dock (the legacy bar stays English).
  const { t, tf } = useIntl();
  const [current, setCurrent] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  // The recitation couldn't load (offline without a download, a failed stream):
  // say so instead of a Play button that silently does nothing.
  const [failed, setFailed] = useState(false);
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  // A→B range-repeat UI state (the panel + the chosen bounds/count).
  const [showRange, setShowRange] = useState(false);
  // Dock: the labelled options row (speed, range, download, repeat, reciter).
  const [showOptions, setShowOptions] = useState(false);
  const [rangeFrom, setRangeFrom] = useState<string | null>(null);
  const [rangeTo, setRangeTo] = useState<string | null>(null);
  const [repeatCount, setRepeatCount] = useState<number>(Infinity);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tokenRef = useRef(0);
  // Read live inside the playback `onended` closure, not a stale capture.
  const loopRef = useRef(false);
  const rateRef = useRef(1);
  // The verse list the current playback traverses — the whole list, or an A→B
  // slice while range-repeating. `repeatRef` holds the countdown while a range
  // loop is active (Infinity = until stopped); null otherwise.
  const activeListRef = useRef<Verse[]>(verses);
  const repeatRef = useRef<{ remaining: number } | null>(null);
  const versesRef = useRef(verses);
  versesRef.current = verses;
  const scrolledAtRef = useRef(0);
  const wordRef = useRef<{ block: HTMLElement | null; segments: Segment[] | null; last: number }>({
    block: null,
    segments: null,
    last: -1,
  });
  // The live blob: object URL for a downloaded ayah, revoked before the next one.
  const objectUrlRef = useRef<string | null>(null);
  // Offline downloads (#202): in-flight progress + which of this list's surahs are saved.
  const [download, setDownload] = useState<{ done: number; total: number } | null>(null);
  const [savedSurahs, setSavedSurahs] = useState<Set<number>>(new Set());

  /** Set the audio source, revoking any previous blob URL so it can't leak. */
  function setAudioSrc(audio: HTMLAudioElement, src: string) {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (src.startsWith("blob:")) objectUrlRef.current = src;
    audio.src = src;
  }

  /** The distinct surahs the current verse list spans (one for a surah, many for a juzʾ). */
  const listSurahs = Array.from(new Set(verses.map((v) => v.sura)));

  // Reflect which of this list's surahs are already downloaded for the reciter.
  useEffect(() => {
    let live = true;
    void webAudioStore.savedSurahs().then((saved) => {
      if (!live) return;
      const full = new Set(
        saved
          .filter((s) => s.reciterId === reciterId && s.ayahCount >= ayahCountOf(s.surah))
          .map((s) => s.surah),
      );
      setSavedSurahs(full);
    });
    return () => {
      live = false;
    };
  }, [reciterId, verses, download]);

  /** Download every surah in the current list for the selected reciter, with progress. */
  async function downloadAudio() {
    const reciter = reciters.find((r) => r.id === reciterId) ?? reciters[0];
    if (!reciter || download) return;
    const total = listSurahs.reduce((n, s) => n + ayahCountOf(s), 0);
    let done = 0;
    setDownload({ done: 0, total });
    try {
      for (const s of listSurahs) {
        await downloadSurahAudio(webAudioStore, reciter, s, {
          onProgress: () => setDownload({ done: ++done, total }),
        });
      }
    } finally {
      setDownload(null);
    }
  }

  useEffect(() => {
    void readReciter().then((saved) => {
      if (saved && reciters.some((r) => r.id === saved)) setReciterId(saved);
    });
    const savedLoop = readLoop();
    setLoop(savedLoop);
    loopRef.current = savedLoop;
    const savedRate = readRate();
    setRate(savedRate);
    rateRef.current = savedRate;

    // The reader toolbar can change the reciter; keep the dock in sync.
    const onReciter = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (reciters.some((r) => r.id === id)) {
        setReciterId(id);
        stop();
      }
    };
    const onLoop = () => {
      const next = readLoop();
      setLoop(next);
      loopRef.current = next;
    };
    window.addEventListener(RECITER_KEY, onReciter as EventListener);
    window.addEventListener(LOOP_EVENT, onLoop);
    return () => {
      window.removeEventListener(RECITER_KEY, onReciter as EventListener);
      window.removeEventListener(LOOP_EVENT, onLoop);
    };
  }, [reciters]);

  function toggleLoop() {
    const next = !loopRef.current;
    loopRef.current = next;
    setLoop(next);
    writeLoop(next);
  }

  /** Cycle the playback speed, persist it, and apply it to the live audio at once. */
  function cycleRate() {
    const next = cyclePlaybackRate(rateRef.current);
    rateRef.current = next;
    setRate(next);
    writeRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  /** Play the whole list from `start`, advancing ayah-to-ayah (no range loop). */
  function playAll(start: Verse) {
    repeatRef.current = null;
    activeListRef.current = versesRef.current;
    void play(start, true);
  }

  /** Loop the inclusive A→B range `count` times (Infinity = until stopped). */
  function playRange(from: string | null, to: string | null, count: number) {
    const slice = repeatRange(versesRef.current, from, to);
    const start = slice[0];
    if (!start) return;
    repeatRef.current = { remaining: count };
    activeListRef.current = slice;
    void play(start, true);
  }

  useEffect(() => {
    const onHandScroll = () => (scrolledAtRef.current = Date.now());
    window.addEventListener("wheel", onHandScroll, { passive: true });
    window.addEventListener("touchmove", onHandScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onHandScroll);
      window.removeEventListener("touchmove", onHandScroll);
    };
  }, []);

  function clearWord() {
    document.querySelectorAll(".w--active").forEach((el) => el.classList.remove("w--active"));
    wordRef.current = { block: null, segments: null, last: -1 };
  }

  function highlightAyah(key: string | null) {
    document
      .querySelectorAll(".ayah--playing")
      .forEach((el) => el.classList.remove("ayah--playing"));
    if (key === null) return;
    const el = document.getElementById(key);
    el?.classList.add("ayah--playing");
    if (el) followAyah(el, scrollBehavior());
  }

  function onTimeUpdate() {
    const state = wordRef.current;
    const audio = audioRef.current;
    if (!state.block || !state.segments || !audio) return;
    const ms = audio.currentTime * 1000;
    let index = -1;
    for (const seg of state.segments) {
      if (ms >= seg[2] && ms < seg[3]) {
        index = seg[0];
        break;
      }
    }
    if (index === state.last) return;
    state.last = index;
    state.block.querySelectorAll(".w--active").forEach((el) => el.classList.remove("w--active"));
    if (index < 0) return;
    const word = state.block.querySelector<HTMLElement>(`.w[data-w="${index}"]`);
    if (!word) return;
    word.classList.add("w--active");
    // Keep up with a long āyah, but not while the reader is scrolling by hand.
    if (Date.now() - scrolledAtRef.current > SCROLL_HOLD_MS) followWord(word, scrollBehavior());
  }

  function stop() {
    repeatRef.current = null;
    audioRef.current?.pause();
    setIsPlaying(false);
    setCurrent(null);
    highlightAyah(null);
    clearWord();
  }

  async function play(verse: Verse, advance: boolean) {
    const reciter = reciters.find((r) => r.id === reciterId) ?? reciters[0];
    if (!reciter) {
      stop();
      return;
    }
    const key = keyOf(verse);
    const token = ++tokenRef.current;
    const audio = (audioRef.current ??= new Audio());
    // Detach the previous āyah's handlers and pause it BEFORE any await: playAll/
    // playRange mutate the shared refs (activeListRef/repeatRef) synchronously, so a
    // stale onended firing during the fetchTiming await would advance the wrong āyah
    // or decrement the new range's count. Neutralize it here, before we yield.
    audio.onended = null;
    audio.ontimeupdate = null;
    audio.pause();
    clearWord();

    // Prefer a downloaded copy (offline #202): play the local blob and use the
    // bundled word timings, touching no network. Else stream as before.
    const local = await webAudioStore.localUrl(reciter.id, verse);
    if (token !== tokenRef.current) {
      if (local) URL.revokeObjectURL(local);
      return;
    }
    let src: string;
    let segments: Segment[] | null;
    if (local) {
      src = local;
      segments = await bundledSegments(reciter.id, verse.sura, verse.aya);
    } else {
      let timing: Timing;
      try {
        timing = await getTiming(reciter, key);
      } catch {
        if (token === tokenRef.current) fail();
        return;
      }
      if (token !== tokenRef.current) return;
      src = timing.url;
      segments = timing.segments.length ? timing.segments : null;
    }

    wordRef.current = { block: document.getElementById(key), segments, last: -1 };
    setAudioSrc(audio, src);
    audio.playbackRate = rateRef.current;
    audio.ontimeupdate = segments ? onTimeUpdate : null;
    audio.onended = () => {
      if (!advance) return stop();
      const list = activeListRef.current;
      const idx = list.findIndex((v) => v.sura === verse.sura && v.aya === verse.aya);
      const next = idx >= 0 ? list[idx + 1] : undefined;
      if (next) return void play(next, true);
      // Reached the end of the active list.
      const rep = repeatRef.current;
      if (rep) {
        rep.remaining -= 1; // Infinity - 1 stays Infinity ⇒ loops until stopped
        if (rep.remaining > 0 && list[0]) return void play(list[0], true);
        return stop();
      }
      // Whole-surah/juzʾ loop: repeat from the top.
      if (loopRef.current && list[0]) return void play(list[0], true);
      stop();
    };
    audio.onerror = () => {
      if (token === tokenRef.current) fail();
    };
    void audio.play().then(
      () => {
        setFailed(false);
        setCurrent(key);
        setIsPlaying(true);
        highlightAyah(key);
        onAyah?.(verse);
      },
      (err: unknown) => {
        // A blocked autoplay or an interrupted load isn't a failure to report.
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "AbortError") stop();
        else if (token === tokenRef.current) fail();
      },
    );
  }

  function fail() {
    stop();
    setFailed(true);
  }

  /**
   * Tap-a-word-to-hear (#145): seek the verse audio to one word's timing segment
   * and play just that word, then pause at its segment end. Reuses the same
   * quran.com word timings the reciting highlight uses; needs a reciter with
   * `quranComId` (word timings) — a no-op otherwise.
   */
  async function playWord(verseKey: string, wordIndex: number) {
    const reciter = reciters.find((r) => r.id === reciterId) ?? reciters[0];
    if (!reciter) return;
    const token = ++tokenRef.current; // cancels any running recitation
    repeatRef.current = null;
    const timing = await getTiming(reciter, verseKey);
    if (token !== tokenRef.current) return;
    const seg = timing.segments.find((s) => s[0] === wordIndex);
    if (!seg) return;

    const audio = (audioRef.current ??= new Audio());
    audio.onended = null;
    audio.ontimeupdate = null;
    audio.pause();
    clearWord();

    const startSec = seg[2] / 1000;
    const endSec = seg[3] / 1000;
    wordRef.current = {
      block: document.getElementById(verseKey),
      segments: timing.segments,
      last: -1,
    };
    const [wSura, wAya] = verseKey.split(":").map(Number) as [number, number];
    const localWord = await webAudioStore.localUrl(reciter.id, { sura: wSura, aya: wAya });
    if (token !== tokenRef.current) {
      if (localWord) URL.revokeObjectURL(localWord);
      return;
    }
    setAudioSrc(audio, localWord ?? timing.url);
    audio.playbackRate = rateRef.current;

    const begin = () => {
      if (token !== tokenRef.current) return;
      audio.currentTime = startSec;
      audio.ontimeupdate = () => {
        const a = audioRef.current;
        if (!a) return;
        if (a.currentTime >= endSec) {
          a.pause();
          a.ontimeupdate = null;
          clearWord();
          setIsPlaying(false);
        } else {
          onTimeUpdate();
        }
      };
      audio.onended = () => {
        clearWord();
        setIsPlaying(false);
      };
      void audio.play().then(
        () => setIsPlaying(true),
        () => {},
      );
    };
    // `load()` guarantees a fresh `loadedmetadata` (so the seek lands) even when
    // the same verse is tapped twice in a row.
    audio.load();
    audio.addEventListener("loadedmetadata", begin, { once: true });
  }

  function toggle() {
    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      setIsPlaying(false);
      // Drop the reciting highlight on pause so it can't linger on one āyah while
      // the reader's current marker sits on another (the resume marker takes over).
      highlightAyah(null);
    } else if (current && audio) {
      void audio.play();
      setIsPlaying(true);
      highlightAyah(current);
    } else {
      // A fresh ▶ begins at the reader's current āyah (where you are), not the
      // surah start; fall back to the first verse before anything is marked.
      const start = startVerse?.() ?? versesRef.current[0];
      if (start) playAll(start);
    }
  }

  // Flag the body while audio actively plays, so the reader can hide its current
  // marker and leave the reciting highlight as the sole indicator (see CSS).
  useEffect(() => {
    document.body.classList.toggle("audio-playing", isPlaying);
    return () => document.body.classList.remove("audio-playing");
  }, [isPlaying]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const node = event.target as HTMLElement;
      // Tap-a-word-to-hear (#145): in this mode a word tap plays just that word.
      if (document.body.classList.contains("tap-hear-on")) {
        const word = node.closest<HTMLElement>(".w");
        const block = word?.closest<HTMLElement>(".ayah");
        if (word && block?.id && word.dataset.w !== undefined) {
          event.preventDefault();
          void playWord(block.id, Number(word.dataset.w));
          return;
        }
      }
      const one = node.closest<HTMLElement>("[data-play-one]");
      if (one) {
        event.preventDefault();
        void play(parseKey(one.dataset.playOne!), false);
        return;
      }
      const from = node.closest<HTMLElement>("[data-play-key]");
      if (!from) return;
      event.preventDefault();
      playAll(parseKey(from.dataset.playKey!));
    }
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      audioRef.current?.pause();
    };
  }, [reciterId]);

  if (reciters.length === 0) return null;

  // Shared speed + A→B range controls (rendered in both variants).
  const list = versesRef.current;
  const multiSurah = new Set(list.map((v) => v.sura)).size > 1;
  const ayahLabel = (v: Verse): string => (multiSurah ? `${v.sura}:${v.aya}` : `${v.aya}`);
  const fromVal = rangeFrom ?? (list[0] ? keyOf(list[0]) : "");
  const toVal = rangeTo ?? (list.length ? keyOf(list[list.length - 1]!) : "");
  const ctrlStyle = {
    background: "none",
    border: `1px solid ${N.border}`,
    borderRadius: 8,
    cursor: "pointer",
    fontFamily: N.ui,
    fontSize: 12.5,
    fontWeight: 600,
    padding: "5px 8px",
    flexShrink: 0,
  } as const;
  const selStyle = {
    background: N.card,
    color: N.fg,
    border: `1px solid ${N.border}`,
    borderRadius: 8,
    padding: "5px 8px",
    fontFamily: N.ui,
    fontSize: 12.5,
  } as const;
  const speedButton = (
    <button
      type="button"
      onClick={cycleRate}
      title={t("audio.speed")}
      aria-label={`Playback speed ${rateLabel(rate)}`}
      style={{ ...ctrlStyle, color: rate !== 1 ? N.gold : N.muted, minWidth: 40 }}
    >
      {rateLabel(rate)}
    </button>
  );
  const rangeButton = (
    <button
      type="button"
      onClick={() => setShowRange((v) => !v)}
      aria-pressed={showRange}
      title={t("audio.range")}
      style={{ ...ctrlStyle, color: showRange ? N.gold : N.muted }}
    >
      A–B
    </button>
  );
  const allSaved = listSurahs.length > 0 && listSurahs.every((s) => savedSurahs.has(s));
  const downloadPct = download
    ? Math.round((download.done / Math.max(1, download.total)) * 100)
    : 0;
  const downloadButton = (
    <button
      type="button"
      onClick={() => void downloadAudio()}
      disabled={download !== null || allSaved}
      aria-label={
        download
          ? tf("audio.pct", { pct: downloadPct })
          : allSaved
            ? t("audio.saved")
            : t("audio.download")
      }
      title={
        download
          ? tf("audio.downloading", { pct: downloadPct })
          : allSaved
            ? t("audio.saved")
            : t("audio.download")
      }
      style={{
        ...ctrlStyle,
        color: download || allSaved ? N.gold : N.muted,
        minWidth: download ? 44 : 34,
        display: "grid",
        placeItems: "center",
      }}
    >
      {download ? `${downloadPct}%` : <Icon name={allSaved ? "check" : "download"} size={16} />}
    </button>
  );
  const rangePanel = showRange ? (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        padding: "8px clamp(14px, 4vw, 40px)",
        borderTop: `1px solid ${N.border}`,
        background: N.bg2,
        fontFamily: N.ui,
        fontSize: 12.5,
        color: N.muted,
      }}
    >
      <span style={{ fontWeight: 600, color: N.fg }}>{t("audio.repeat")}</span>
      <select
        aria-label={t("audio.fromAyah")}
        value={fromVal}
        onChange={(e) => setRangeFrom(e.target.value)}
        style={selStyle}
      >
        {list.map((v) => (
          <option key={keyOf(v)} value={keyOf(v)}>
            {ayahLabel(v)}
          </option>
        ))}
      </select>
      <span aria-hidden>→</span>
      <select
        aria-label={t("audio.toAyah")}
        value={toVal}
        onChange={(e) => setRangeTo(e.target.value)}
        style={selStyle}
      >
        {list.map((v) => (
          <option key={keyOf(v)} value={keyOf(v)}>
            {ayahLabel(v)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("audio.count")}
        value={String(repeatCount)}
        onChange={(e) => setRepeatCount(Number(e.target.value))}
        style={selStyle}
      >
        {REPEAT_COUNTS.map((c) => (
          <option key={c.label} value={String(c.value)}>
            {c.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => playRange(fromVal, toVal, repeatCount)}
        style={{
          background: N.goldGrad,
          color: N.ink,
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
          fontFamily: N.ui,
          fontWeight: 600,
          fontSize: 12.5,
          padding: "6px 12px",
        }}
      >
        {t("audio.loopRange")}
      </button>
    </div>
  ) : null;

  if (variant === "dock") {
    const pos = current ? list.findIndex((v) => keyOf(v) === current) : -1;
    const pct = pos >= 0 && list.length > 0 ? ((pos + 1) / list.length) * 100 : 0;
    const currentAya = current ? parseKey(current).aya : null;
    const reciterName =
      reciters.find((r) => r.id === reciterId)?.name ?? reciters[0]?.name ?? t("dock.reciter");
    // Labelled option buttons: icon/value on top, a word underneath, 48px tall.
    const opt = (active: boolean) =>
      ({
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        minWidth: 64,
        minHeight: 48,
        padding: "4px 10px",
        borderRadius: 12,
        border: `1px solid ${active ? N.gold : N.border}`,
        background: active ? N.goldSoft : N.card,
        color: active ? N.gold : N.fg,
        fontFamily: N.ui,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        flexShrink: 0,
      }) as const;
    const optionsRow = showOptions ? (
      <div className="dock-options" role="group" aria-label={t("dock.audioOptions")}>
        <button
          type="button"
          onClick={cycleRate}
          style={opt(rate !== 1)}
          aria-label={tf("dock.speedAria", { rate: rateLabel(rate) })}
        >
          <span style={{ fontSize: 15, fontWeight: 800 }}>{rateLabel(rate)}</span>
          <span>{t("dock.speed")}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowRange((v) => !v)}
          aria-pressed={showRange}
          style={opt(showRange)}
        >
          <span style={{ fontSize: 15, fontWeight: 800 }}>A–B</span>
          <span>{t("dock.repeatRange")}</span>
        </button>
        <button type="button" onClick={toggleLoop} aria-pressed={loop} style={opt(loop)}>
          <Icon name="repeat" size={18} />
          <span>{t("dock.repeatSurah")}</span>
        </button>
        <button
          type="button"
          onClick={() => void downloadAudio()}
          disabled={download !== null || allSaved}
          style={opt(download !== null || allSaved)}
        >
          {download ? (
            <span style={{ fontSize: 15, fontWeight: 800 }}>
              {tf("dock.percent", { n: downloadPct })}
            </span>
          ) : (
            <Icon name={allSaved ? "check" : "download"} size={18} />
          )}
          <span>
            {allSaved
              ? t("dock.savedOffline")
              : download
                ? t("dock.saving")
                : t("dock.saveOffline")}
          </span>
        </button>
        {reciters.length > 1 && (
          <label
            style={{
              display: "grid",
              gap: 2,
              fontFamily: N.ui,
              fontSize: 13,
              fontWeight: 600,
              color: N.muted,
            }}
          >
            {t("dock.reciter")}
            <select
              aria-label={t("dock.reciter")}
              value={reciterId}
              onChange={(e) => {
                setReciterId(e.target.value);
                void writeReciter(e.target.value);
                stop();
              }}
              style={{
                minHeight: 44,
                background: N.card,
                color: N.fg,
                border: `1px solid ${N.border}`,
                borderRadius: 12,
                padding: "8px 10px",
                fontFamily: N.ui,
                fontSize: 14.5,
                maxWidth: 220,
              }}
            >
              {reciters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    ) : null;
    const status = isPlaying
      ? `${reciterName}${currentAya ? ` · ${tf("dock.ayahN", { aya: currentAya })}` : ""}`
      : failed
        ? t("dock.cantPlay")
        : (positionLabel ?? (current ? t("dock.paused") : reciterName));
    return (
      <div
        className="reader-dock"
        style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}
      >
        <span className="sr-only" role="status">
          {failed && !isPlaying ? t("dock.cantPlay") : ""}
        </span>
        {above}
        {rangePanel}
        {optionsRow}
        <div className="reader-dock-row">
          <button
            type="button"
            onClick={toggle}
            // The name already flips Play/Pause; aria-pressed as well read "Pause, pressed".
            aria-label={isPlaying ? t("dock.pauseAria") : t("dock.playAria")}
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: N.goldGrad,
              color: N.ink,
              display: "grid",
              placeItems: "center",
              border: "none",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <Icon name={isPlaying ? "pause" : "play"} size={20} color={N.ink} />
          </button>
          <div style={{ flex: 1, minWidth: 0, fontFamily: N.ui }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: N.fg }}>
              {isPlaying ? t("dock.listening") : t("dock.listen")}
            </div>
            <div
              style={{
                fontSize: 13.5,
                color: failed && !isPlaying ? N.error : N.muted,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {status}
            </div>
            {current && (
              <div style={{ height: 3, borderRadius: 2, background: N.border, marginTop: 5 }}>
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    borderRadius: 2,
                    background: N.gold,
                    transition: "width .3s",
                  }}
                />
              </div>
            )}
          </div>
          {trailing?.({
            panelOpen: showOptions || showRange,
            closePanels: () => {
              setShowOptions(false);
              setShowRange(false);
            },
          })}
          <button
            type="button"
            className="dock-lbtn"
            onClick={() => setShowOptions((v) => !v)}
            aria-expanded={showOptions}
            style={{ color: showOptions ? N.gold : N.muted }}
          >
            <Icon name="settings" size={20} />
            <span>{t("dock.options")}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span className="sr-only" role="status">
        {failed && !isPlaying ? t("dock.cantPlay") : ""}
      </span>
      <div className="audio-bar">
        <button type="button" className="audio-play" onClick={toggle} aria-pressed={isPlaying}>
          {isPlaying ? t("audio.pause") : t("audio.play")}
        </button>
        <button
          type="button"
          className={loop ? "chip chip--on" : "chip"}
          onClick={toggleLoop}
          aria-pressed={loop}
          title={t("audio.loopSurah")}
        >
          {t("audio.loop")}
        </button>
        {speedButton}
        {rangeButton}
        {downloadButton}
        <span className="audio-status">
          {current
            ? tf("audio.playing", { what: current })
            : failed
              ? t("dock.cantPlay")
              : t("audio.hint")}
        </span>
        {reciters.length > 1 && (
          <select
            className="audio-reciter"
            aria-label={t("audio.reciter")}
            value={reciterId}
            onChange={(e) => {
              setReciterId(e.target.value);
              void writeReciter(e.target.value);
              stop();
            }}
          >
            {reciters.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {rangePanel}
    </div>
  );
}
