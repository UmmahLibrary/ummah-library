/**
 * A reader's view of the app-wide recitation ({@link PlayerProvider}): what of
 * it belongs to this screen, plus this reciter's offline downloads. Leaving the
 * screen leaves the recitation playing.
 */
import { useCallback, useEffect, useState } from "react";
import {
  ayahCountOf,
  downloadSurahAudio,
  type ReciterPlugin,
  type VerseKey,
} from "@ummahlibrary/core";
import { mobileAudioStore } from "./audio-store";
import { useActiveWord, usePlayerActions, usePlayerState, verseKeyOf } from "./PlayerProvider";
import { sameSource, sourceKey, type AudioSource } from "./session";

export { verseKeyOf };

export interface SurahAudio {
  playingKey: string | null;
  buffering: boolean;
  activeWord: number;
  loop: boolean;
  setLoop: (on: boolean) => void;
  /** Playback speed (clamped to [0.5, 2]); persisted across sessions. */
  rate: number;
  setRate: (rate: number) => void;
  playFrom: (verses: VerseKey[], start: VerseKey, advance: boolean) => void;
  /** Loop the inclusive A→B range `count` times (Infinity = until stopped). */
  playRange: (verses: VerseKey[], from: VerseKey, to: VerseKey, count: number) => void;
  /** Tap-a-word-to-hear (#145): play just one word of a verse, from its timing segment. */
  playWord: (verse: VerseKey, wordIndex: number) => void;
  /** True while this reader's recitation is paused. */
  paused: boolean;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** Where listening last stopped here, when nothing of this reader is playing. */
  resumeAt: VerseKey | null;
  forgetPlace: () => void;
  /** Offline downloads (#202): surahs of the current reciter saved on-device. */
  savedSurahs: Set<number>;
  /** In-flight download progress across every surah being downloaded, or null. */
  downloadProgress: { done: number; total: number } | null;
  /** True if the most recent `downloadSurahs` call failed partway through. */
  downloadError: boolean;
  /** Download every listed surah's audio for the current reciter, with progress. */
  downloadSurahs: (surahs: number[]) => void;
}

export function useSurahAudio(reciter: ReciterPlugin, source: AudioSource): SurahAudio {
  const actions = usePlayerActions();
  const { session, places, loop, rate } = usePlayerState();
  const word = useActiveWord();
  const { kind, id } = source;
  const mine = session && sameSource(session.source, source) ? session : null;

  // Offline downloads (#202): in-flight progress + which of this reciter's
  // surahs are already saved on-device.
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [downloadError, setDownloadError] = useState(false);
  const [savedSurahs, setSavedSurahs] = useState<Set<number>>(new Set());

  // Reflect which of this reciter's surahs are already downloaded. Runs on
  // every mount of every surah/juzʾ reader screen, so a storage read failure
  // here (corrupted state, a revoked permission, an unsupported platform)
  // must not become an unhandled rejection on every navigation — fall back to
  // "nothing downloaded yet" instead, same as `savedSurahs()`'s own
  // no-directory-yet case.
  const refreshSaved = useCallback(() => {
    void mobileAudioStore
      .savedSurahs()
      .catch(() => [])
      .then((saved) => {
        setSavedSurahs(
          new Set(
            saved
              .filter((s) => s.reciterId === reciter.id && s.ayahCount >= ayahCountOf(s.surah))
              .map((s) => s.surah),
          ),
        );
      });
  }, [reciter.id]);
  useEffect(refreshSaved, [refreshSaved]);

  // Download every listed surah's audio for the current reciter (#202), reporting
  // progress across the whole batch (a juzʾ spans several surahs).
  const downloadSurahs = useCallback(
    (surahs: number[]) => {
      if (downloadProgress) return;
      const total = surahs.reduce((n, s) => n + ayahCountOf(s), 0);
      let done = 0;
      setDownloadProgress({ done: 0, total });
      setDownloadError(false);
      void (async () => {
        try {
          for (const s of surahs) {
            await downloadSurahAudio(mobileAudioStore, reciter, s, {
              onProgress: () => setDownloadProgress({ done: ++done, total }),
            });
          }
        } catch {
          // audio-store's save() already cleans up any partial file it left
          // behind — this just stops the failure from becoming an unhandled
          // promise rejection and lets the button tell the user to retry
          // instead of silently going back to "Download for offline listening".
          setDownloadError(true);
        } finally {
          setDownloadProgress(null);
          refreshSaved();
        }
      })();
    },
    [reciter, downloadProgress, refreshSaved],
  );

  const playFrom = useCallback(
    (verses: VerseKey[], start: VerseKey, advance: boolean) =>
      actions.playFrom({ kind, id }, reciter, verses, start, advance),
    [actions, reciter, kind, id],
  );
  const playRange = useCallback(
    (verses: VerseKey[], from: VerseKey, to: VerseKey, count: number) =>
      actions.playRange({ kind, id }, reciter, verses, from, to, count),
    [actions, reciter, kind, id],
  );
  const playWord = useCallback(
    (verse: VerseKey, wordIndex: number) =>
      actions.playWord({ kind, id }, reciter, verse, wordIndex),
    [actions, reciter, kind, id],
  );
  const forgetPlace = useCallback(() => actions.forgetPlace({ kind, id }), [actions, kind, id]);

  return {
    playingKey: mine?.playingKey ?? null,
    buffering: mine?.buffering ?? false,
    paused: mine?.paused ?? false,
    activeWord: mine ? word : -1,
    loop,
    setLoop: actions.setLoop,
    rate,
    setRate: actions.setRate,
    playFrom,
    playRange,
    playWord,
    pause: actions.pause,
    resume: actions.resume,
    stop: actions.stop,
    resumeAt: mine ? null : (places[sourceKey({ kind, id })] ?? null),
    forgetPlace,
    savedSurahs,
    downloadProgress,
    downloadError,
    downloadSurahs,
  };
}
