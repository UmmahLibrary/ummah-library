/**
 * The one recitation player for the whole app. It lives above navigation, so a
 * recitation carries on across screens and tabs, and there is only ever one:
 * starting another replaces it. Sequential āyah playback with word-by-word
 * highlighting, built on expo-audio. For reciters that have quran.com word
 * timings (`quranComId`) we play quran.com's audio so the segment timings line
 * up, and highlight the current word from `player.currentTime`; otherwise we
 * fall back to the reciter's own per-āyah MP3 (no word sync). A stall watchdog
 * skips an āyah that makes no progress within STALL_MS so a flaky connection
 * degrades gracefully.
 *
 * A single AudioPlayer is re-sourced with `replace()` for each āyah. Play and
 * pause pressed outside the app (notification, headset, another app taking the
 * sound) reach us as play-intent changes, added to expo-audio by our patch
 * (patches/expo-audio@1.1.1.patch), so a paused recitation is never restarted.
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
import { AppState } from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import {
  clampPlaybackRate,
  reciterAudioUrl,
  repeatRange,
  type ReciterPlugin,
  type Surah,
  type VerseKey,
} from "@ummahlibrary/core";
import { KEYS, getString, setString } from "../storage";
import { api } from "../api";
import { useIntl } from "../i18n/I18nProvider";
import { mobileAudioStore } from "./audio-store";
import { parsePlaces, sourceUrl, withPlace, type AudioSource, type Places } from "./session";

const STALL_MS = 8000;
const POLL_MS = 60;

/** quran.com word-timing segment: [wordIndex, position, startMs, endMs]. */
type Segment = [number, number, number, number];
interface Timing {
  url: string;
  segments: Segment[];
}

export const verseKeyOf = (v: VerseKey): string => `${v.sura}:${v.aya}`;

const timingCache = new Map<string, Promise<Timing | null>>();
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
        return audio
          ? { url: `https://verses.quran.com/${audio.url}`, segments: audio.segments }
          : null;
      } catch {
        return null;
      }
    })();
    timingCache.set(cacheKey, pending);
  }
  return pending;
}

// Bundled word timings (ADR 0036): one fetch per (reciter, surah) from our own
// API, cached for the session. Preferred over the live quran.com timings so
// highlighting / tap-to-hear work for the covered reciters without a third-party
// call; null for uncovered reciters/surahs (then we fall back to live).
const surahTimingCache = new Map<string, Promise<Map<number, Segment[]> | null>>();
function bundledTimings(reciterId: string, surah: number): Promise<Map<number, Segment[]> | null> {
  const cacheKey = `${reciterId}:${surah}`;
  let pending = surahTimingCache.get(cacheKey);
  if (!pending) {
    pending = api
      .getTimings(reciterId, surah)
      .then((doc) => {
        if (!doc?.ayahs) return null;
        const map = new Map<number, Segment[]>();
        for (const [aya, words] of Object.entries(doc.ayahs)) {
          map.set(
            Number(aya),
            words.map(([w, startMs, endMs]) => [w, w + 1, startMs, endMs] as Segment),
          );
        }
        return map;
      })
      .catch(() => null);
    surahTimingCache.set(cacheKey, pending);
  }
  return pending;
}

/**
 * Audio URL + word timings for one āyah (ADR 0036). Prefers the bundled
 * quran-align timings (offline, no quran.com API) — playing the reciter's own
 * everyayah audio so the timings line up; falls back to the live quran.com timing
 * for reciters/āyāt the bundle doesn't cover, then to plain audio with no sync.
 */
async function getTiming(reciter: ReciterPlugin, verse: VerseKey): Promise<Timing> {
  const bundled = await bundledTimings(reciter.id, verse.sura);
  const segs = bundled?.get(verse.aya);
  if (segs && segs.length) return { url: reciterAudioUrl(reciter, verse), segments: segs };
  if (reciter.quranComId) {
    const live = await fetchTiming(reciter.quranComId, verseKeyOf(verse));
    if (live) return live;
  }
  return { url: reciterAudioUrl(reciter, verse), segments: [] };
}

export interface PlayerSession {
  source: AudioSource;
  reciterName: string;
  playingKey: string;
  paused: boolean;
  buffering: boolean;
  /** A single tapped word, not a recitation: no mini player, no notification. */
  word: boolean;
}

export interface PlayerActions {
  playFrom: (
    source: AudioSource,
    reciter: ReciterPlugin,
    verses: VerseKey[],
    start: VerseKey,
    advance: boolean,
  ) => void;
  /** Loop the inclusive A→B range `count` times (Infinity = until stopped). */
  playRange: (
    source: AudioSource,
    reciter: ReciterPlugin,
    verses: VerseKey[],
    from: VerseKey,
    to: VerseKey,
    count: number,
  ) => void;
  /** Tap-a-word-to-hear (#145): play just one word of a verse. */
  playWord: (
    source: AudioSource,
    reciter: ReciterPlugin,
    verse: VerseKey,
    wordIndex: number,
  ) => void;
  pause: () => void;
  resume: () => void;
  /** End the recitation and remove its notification. The place is kept. */
  stop: () => void;
  setLoop: (on: boolean) => void;
  setRate: (rate: number) => void;
  forgetPlace: (source: AudioSource) => void;
}

interface PlayerState {
  session: PlayerSession | null;
  places: Places;
  loop: boolean;
  rate: number;
  surahs: Surah[];
}

const ActionsContext = createContext<PlayerActions | null>(null);
const StateContext = createContext<PlayerState | null>(null);
// Apart from the rest: it changes several times a second.
const WordContext = createContext(-1);

function required<T>(value: T | null): T {
  if (value === null) throw new Error("PlayerProvider is missing");
  return value;
}
export const usePlayerActions = (): PlayerActions => required(useContext(ActionsContext));
export const usePlayerState = (): PlayerState => required(useContext(StateContext));
export const useActiveWord = (): number => useContext(WordContext);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { tf, locale } = useIntl();
  const [session, setSessionState] = useState<PlayerSession | null>(null);
  const [activeWord, setActiveWord] = useState(-1);
  const [places, setPlaces] = useState<Places>({});
  const [loop, setLoopState] = useState(false);
  const [rate, setRateState] = useState(1);
  const [surahs, setSurahs] = useState<Surah[]>([]);

  const playerRef = useRef<AudioPlayer | null>(null);
  const sessionRef = useRef<PlayerSession | null>(null);
  const tokenRef = useRef(0);
  const settleRef = useRef<(() => void) | null>(null);
  /** Freezes and restarts the current āyah's stall watchdog. */
  const holdRef = useRef<{ hold: () => void; release: () => void } | null>(null);
  const pausedRef = useRef(false);
  // True once the current session has asked the player to play; before that,
  // play-intent events still belong to the previous one.
  const liveRef = useRef(false);
  // Refs so the running playback loop reads the latest values.
  const loopRef = useRef(false);
  const rateRef = useRef(1);
  const placesRef = useRef<Places>({});
  const surahsRef = useRef<Surah[]>([]);
  surahsRef.current = surahs;
  const wordsRef = useRef({ tf, locale });
  wordsRef.current = { tf, locale };
  // Set when the app returns to the foreground so the next poll tick force-pushes
  // the word highlight, which can sit stale after being throttled.
  const resyncRef = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") resyncRef.current = true;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    void getString(KEYS.audioRate).then((saved) => {
      if (saved === null) return;
      const r = clampPlaybackRate(Number(saved));
      rateRef.current = r;
      setRateState(r);
    });
    void getString(KEYS.audioPlace).then((saved) => {
      placesRef.current = { ...parsePlaces(saved), ...placesRef.current };
      setPlaces(placesRef.current);
    });
  }, []);

  // Sūrah names, for the notification and the mini player.
  const loadSurahs = useCallback(() => {
    if (surahsRef.current.length) return;
    void api
      .listSurahs()
      .then(setSurahs)
      .catch(() => undefined);
  }, []);

  const setSession = useCallback((next: PlayerSession | null) => {
    sessionRef.current = next;
    setSessionState(next);
  }, []);
  const patchSession = useCallback(
    (patch: Partial<PlayerSession>) => {
      if (sessionRef.current) setSession({ ...sessionRef.current, ...patch });
    },
    [setSession],
  );

  const savePlace = useCallback((source: AudioSource, verse: VerseKey | null) => {
    placesRef.current = withPlace(placesRef.current, source, verse);
    setPlaces(placesRef.current);
    void setString(KEYS.audioPlace, JSON.stringify(placesRef.current));
  }, []);

  /** Silence the player and take down the notification. */
  const teardown = useCallback(() => {
    try {
      playerRef.current?.pause();
      playerRef.current?.setActiveForLockScreen(false);
    } catch {
      /* not playing */
    }
  }, []);

  const finish = useCallback(() => {
    pausedRef.current = false;
    liveRef.current = false;
    setSession(null);
    setActiveWord(-1);
    teardown();
  }, [setSession, teardown]);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    settleRef.current?.();
    finish();
  }, [finish]);

  const applyPaused = useCallback(
    (paused: boolean) => {
      if (pausedRef.current === paused) return;
      pausedRef.current = paused;
      patchSession({ paused });
      if (paused) holdRef.current?.hold();
      else holdRef.current?.release();
    },
    [patchSession],
  );

  const pause = useCallback(() => {
    if (!sessionRef.current) return;
    applyPaused(true);
    try {
      playerRef.current?.pause();
    } catch {
      /* not playing */
    }
  }, [applyPaused]);

  const resume = useCallback(() => {
    if (!sessionRef.current) return;
    try {
      // Before the first āyah has loaded there is nothing to start yet.
      if (liveRef.current) playerRef.current?.play();
    } catch {
      /* no active player */
    }
    applyPaused(false);
  }, [applyPaused]);

  // The one persistent player, created lazily and re-sourced with replace().
  const ensurePlayer = useCallback(
    (src: string): AudioPlayer => {
      if (!playerRef.current) {
        const created = createAudioPlayer({ uri: src });
        created.addListener("playbackStatusUpdate", (status) => {
          // Fields added by our expo-audio patch.
          const extra = status as { closed?: boolean; playWhenReadyChanged?: boolean };
          if (!sessionRef.current || !liveRef.current) return;
          if (extra.closed) stop();
          else if (typeof extra.playWhenReadyChanged === "boolean") {
            applyPaused(!extra.playWhenReadyChanged);
          }
        });
        playerRef.current = created;
      } else {
        playerRef.current.replace({ uri: src });
      }
      try {
        // Re-assert the chosen speed after every (re-)source — replace() can reset it.
        playerRef.current.shouldCorrectPitch = true;
        playerRef.current.playbackRate = rateRef.current;
      } catch {
        /* rate unsupported on this platform */
      }
      return playerRef.current;
    },
    [stop, applyPaused],
  );

  /** What the notification says, and where tapping it goes. */
  const metadataFor = useCallback(
    (source: AudioSource, reciter: ReciterPlugin, verse: VerseKey) => {
      const meta = surahsRef.current.find((s) => s.number === verse.sura);
      const { tf, locale } = wordsRef.current;
      const name =
        locale === "ar" || locale === "ur" ? meta?.name : (meta?.transliteration ?? undefined);
      return {
        title: tf("pl.nowPlaying", { surah: name ?? verse.sura, n: verse.aya }),
        artist: reciter.name,
        albumTitle: "Ummah Library",
        contentUrl: sourceUrl(source, verse),
      };
    },
    [],
  );

  // One playback session over `queue`, repeated per `repeat`: null = a whole-list
  // loop driven live by `loopRef`; a number = that many passes (Infinity = until
  // stopped). `keepPlace` remembers the āyah reached, to resume from later.
  const startSession = useCallback(
    (
      source: AudioSource,
      reciter: ReciterPlugin,
      queue: VerseKey[],
      repeat: number | null,
      keepPlace: boolean,
    ) => {
      const first = queue[0];
      if (!first) return;
      const token = ++tokenRef.current;
      // Settle any in-flight āyah loop now, and show "playing" at once (the audio
      // itself still has to fetch timings and buffer).
      settleRef.current?.();
      pausedRef.current = false;
      liveRef.current = false;
      setSession({
        source,
        reciterName: reciter.name,
        playingKey: verseKeyOf(first),
        paused: false,
        buffering: true,
        word: false,
      });
      setActiveWord(-1);
      loadSurahs();

      void (async () => {
        // Keep the audio session alive when the app backgrounds.
        // A recitation takes over from other audio, so music does not come back
        // over it or after a pause.
        setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: "doNotMix",
        }).catch(() => {});

        // Anything here can throw (a storage read, an unreachable source); end
        // the session rather than leaving it loading forever.
        try {
          let lockActive = false;
          let plays = 0;

          do {
            for (const v of queue) {
              if (tokenRef.current !== token) return;
              patchSession({ playingKey: verseKeyOf(v), buffering: true });
              setActiveWord(-1);
              if (keepPlace) savePlace(source, v);
              const setBuffering = (buffering: boolean) => {
                if (tokenRef.current === token && sessionRef.current?.buffering !== buffering) {
                  patchSession({ buffering });
                }
              };

              // Offline downloads (#202): prefer a saved copy over streaming. Word
              // highlighting still uses `getTiming`'s read-through cached timings.
              const [timing, local] = await Promise.all([
                getTiming(reciter, v),
                mobileAudioStore.localUrl(reciter.id, v),
              ]);
              if (tokenRef.current !== token) return;
              const src = local ?? timing.url;
              const segments: Segment[] | null = timing.segments.length ? timing.segments : null;

              const player = ensurePlayer(src);

              // The media notification (foreground service) is raised once per
              // session and then only relabelled: raising it again per āyah
              // rebuilds the MediaSession and flickers.
              try {
                if (!lockActive) {
                  player.setActiveForLockScreen(true, metadataFor(source, reciter, v));
                  lockActive = true;
                } else {
                  player.updateLockScreenMetadata(metadataFor(source, reciter, v));
                }
              } catch {
                /* lock-screen controls unavailable on this platform */
              }

              await new Promise<void>((resolve) => {
                let settled = false;
                // The one reused player lingers in the previous āyah's STATE_ENDED
                // until replace()+prepare() finishes asynchronously, and expo-audio
                // reports didJustFinish as a *level* (playbackState === ENDED), not
                // a one-shot edge. So a freshly-attached listener can observe the
                // *previous* āyah's leftover "finished" and skip this one in
                // silence. Gate every advance on this āyah having actually begun:
                // honour didJustFinish (and the word/stall poll) only once we have
                // seen real playback — the player report `playing`, or the position
                // genuinely move forward (a single leaked end-position stays
                // constant, so it never trips the progress check).
                let started = false;
                let lastTime = -1;
                let lastWord = -1;
                let ended = false;
                let timer: ReturnType<typeof setTimeout>;
                const done = () => {
                  if (settled) return;
                  settled = true;
                  clearTimeout(timer);
                  clearInterval(poll);
                  sub.remove();
                  settleRef.current = null;
                  holdRef.current = null;
                  resolve();
                };
                // A paused recitation holds its āyah: the watchdog only runs
                // while it is meant to be playing.
                const arm = () => {
                  clearTimeout(timer);
                  if (!pausedRef.current) timer = setTimeout(done, STALL_MS);
                };
                // End-of-āyah advance comes from the status event; the word
                // highlight and stall detection are driven by a tight poll of the
                // real playback position so the highlight tracks the audio
                // instead of lagging behind the coarse status-update cadence.
                const sub = player.addListener("playbackStatusUpdate", (status) => {
                  if (status.didJustFinish && started) {
                    if (pausedRef.current) ended = true;
                    else done();
                    return;
                  }
                  if (status.playing) {
                    // Genuinely playing: mark this āyah started and (re)start the
                    // stall countdown.
                    started = true;
                    arm();
                  } else if (pausedRef.current || (status.isLoaded && !status.isBuffering)) {
                    // Paused, and not mid-buffer — the
                    // screen went off, a call came in, or the system took audio
                    // focus. Freeze the stall watchdog so we hold on this āyah and
                    // its highlight instead of skipping ahead; playback (and the
                    // poll below) resumes us when audio comes back. A stuck
                    // *load* (started/buffering) deliberately keeps the watchdog
                    // armed so it still degrades a flaky connection gracefully.
                    if (started || pausedRef.current) clearTimeout(timer);
                  }
                });
                const poll = setInterval(() => {
                  let t: number;
                  try {
                    t = player.currentTime;
                  } catch {
                    return;
                  }
                  if (typeof t !== "number" || Number.isNaN(t) || t <= 0) return;
                  if (!started) {
                    // Two increasing samples confirm the new source is really
                    // advancing (not a stale end-position leaked from the last
                    // āyah). Until then, ignore the position entirely.
                    if (lastTime >= 0 && t > lastTime) started = true;
                    lastTime = t;
                    if (!started) return;
                  }
                  setBuffering(false);
                  if (t !== lastTime) {
                    lastTime = t;
                    arm();
                  }
                  if (segments) {
                    const ms = t * 1000;
                    let index = -1;
                    for (const seg of segments) {
                      if (ms >= seg[2] && ms < seg[3]) {
                        index = seg[0];
                        break;
                      }
                    }
                    // Re-push on app-resume even if the index is unchanged, so a
                    // highlight that went stale in the background snaps back to
                    // the live audio position.
                    const resync = resyncRef.current;
                    if (index !== lastWord || resync) {
                      lastWord = index;
                      setActiveWord(index);
                    }
                    if (resync) resyncRef.current = false;
                  }
                }, POLL_MS);
                settleRef.current = done;
                holdRef.current = {
                  hold: () => clearTimeout(timer),
                  release: () => (ended ? done() : arm()),
                };
                liveRef.current = true;
                // Paused while this āyah was loading: wait for Play.
                if (!pausedRef.current) player.play();
                arm();
              });

              if (tokenRef.current !== token) return;
            }
            plays += 1;
            // Repeat: a whole-list loop reads `loopRef` live; an A→B range runs a
            // fixed number of passes (Infinity ⇒ until stopped).
          } while (
            tokenRef.current === token &&
            (repeat === null ? loopRef.current : plays < repeat)
          );

          if (tokenRef.current === token) {
            // Heard to the end: nothing left to resume.
            if (keepPlace) savePlace(source, null);
            finish();
          }
        } catch {
          if (tokenRef.current === token) finish();
        }
      })();
    },
    [setSession, patchSession, loadSurahs, savePlace, ensurePlayer, metadataFor, finish],
  );

  const playFrom = useCallback<PlayerActions["playFrom"]>(
    (source, reciter, verses, start, advance) => {
      const startIdx = verses.findIndex((v) => v.sura === start.sura && v.aya === start.aya);
      if (startIdx < 0) return;
      const queue = advance ? verses.slice(startIdx) : [verses[startIdx]!];
      startSession(source, reciter, queue, null, advance);
    },
    [startSession],
  );

  const playRange = useCallback<PlayerActions["playRange"]>(
    (source, reciter, verses, from, to, count) => {
      const queue = repeatRange(verses, verseKeyOf(from), verseKeyOf(to));
      startSession(source, reciter, queue, count, false);
    },
    [startSession],
  );

  // Tap-a-word-to-hear (#145): seek the verse audio to one word's timing segment
  // and play just that word. Needs a reciter with word timings.
  const playWord = useCallback<PlayerActions["playWord"]>(
    (source, reciter, verse, wordIndex) => {
      stop();
      const token = ++tokenRef.current;
      const end = () => {
        if (tokenRef.current === token) finish();
      };
      void (async () => {
        try {
          const timing = await getTiming(reciter, verse);
          if (tokenRef.current !== token) return;
          const seg = timing.segments.find((s) => s[0] === wordIndex);
          if (!seg) {
            // No timing for this word: play the whole āyah, so the tap is heard.
            startSession(source, reciter, [verse], null, false);
            return;
          }
          const local = await mobileAudioStore.localUrl(reciter.id, verse);
          if (tokenRef.current !== token) return;
          // One word only dips other audio; it does not end it.
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: "duckOthers",
          }).catch(() => {});
          if (tokenRef.current !== token) return;
          const player = ensurePlayer(local ?? timing.url);
          setSession({
            source,
            reciterName: reciter.name,
            playingKey: verseKeyOf(verse),
            paused: false,
            buffering: false,
            word: true,
          });
          const endSec = seg[3] / 1000;
          try {
            await player.seekTo(seg[2] / 1000);
          } catch {
            /* seek unsupported — plays from the verse start */
          }
          if (tokenRef.current !== token) return;
          setActiveWord(wordIndex);
          liveRef.current = true;
          player.play();
          // Stop at the word's end, or if playback never advances.
          let lastTime = -1;
          let lastProgressAt = Date.now();
          const poll = setInterval(() => {
            if (tokenRef.current !== token) {
              clearInterval(poll);
              return;
            }
            let t: number;
            try {
              t = player.currentTime;
            } catch {
              clearInterval(poll);
              end();
              return;
            }
            if (typeof t === "number" && t !== lastTime) {
              lastTime = t;
              lastProgressAt = Date.now();
            }
            if ((typeof t === "number" && t >= endSec) || Date.now() - lastProgressAt > STALL_MS) {
              clearInterval(poll);
              end();
            }
          }, POLL_MS);
          settleRef.current = () => clearInterval(poll);
        } catch {
          end();
        }
      })();
    },
    [stop, finish, setSession, ensurePlayer, startSession],
  );

  const setLoop = useCallback((on: boolean) => {
    loopRef.current = on;
    setLoopState(on);
  }, []);

  const setRate = useCallback((next: number) => {
    const r = clampPlaybackRate(next);
    rateRef.current = r;
    setRateState(r);
    void setString(KEYS.audioRate, String(r));
    try {
      // Apply to the live player at once (pitch-corrected so the voice keeps its tone).
      if (playerRef.current) {
        playerRef.current.shouldCorrectPitch = true;
        playerRef.current.playbackRate = r;
      }
    } catch {
      /* no active player */
    }
  }, []);

  const forgetPlace = useCallback((source: AudioSource) => savePlace(source, null), [savePlace]);

  useEffect(
    () => () => {
      tokenRef.current += 1;
      settleRef.current?.();
      try {
        playerRef.current?.setActiveForLockScreen(false);
        playerRef.current?.remove();
      } catch {
        /* already gone */
      }
      playerRef.current = null;
    },
    [],
  );

  const actions = useMemo<PlayerActions>(
    () => ({
      playFrom,
      playRange,
      playWord,
      pause,
      resume,
      stop,
      setLoop,
      setRate,
      forgetPlace,
    }),
    [playFrom, playRange, playWord, pause, resume, stop, setLoop, setRate, forgetPlace],
  );
  const state = useMemo<PlayerState>(
    () => ({ session, places, loop, rate, surahs }),
    [session, places, loop, rate, surahs],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>
        <WordContext.Provider value={activeWord}>{children}</WordContext.Provider>
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
}
