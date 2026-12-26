import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList } from "react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "../Type";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  JUZ_STARTS,
  editionLangCode,
  pageNumberOf,
  TOTAL_JUZ,
  resolveActiveTranslation,
  revealAyah,
  revealWord,
  totalWords,
  type VerseKey,
} from "@ummahlibrary/core";
import { api, ApiError } from "../api";
import { RECITER, RECITERS } from "../plugins";
import { useTheme, type Palette } from "../theme";
import { useSettings } from "../state/SettingsContext";
import { useFollowRecitation } from "../useFollowRecitation";
import { recordMushafPage } from "../reading-goals";
import type { ViewToken } from "react-native";
import { AyahView } from "../components/AyahView";
import { useSurahAudio, verseKeyOf } from "../audio/useSurahAudio";
import { AudioRangeControls } from "../components/AudioRangeControls";
import { DownloadButton } from "../components/DownloadButton";
import { MemorizeBar } from "../components/MemorizeBar";
import { DEFAULT_EDITION, TRANSLIT_EDITION } from "../types";
import { fetchSurahWordTranslit } from "../word-translit";
import { fetchSurahIndopak } from "../indopak";
import type { ReadStackParamList } from "../navigation/types";
import { useIntl } from "../i18n/I18nProvider";

type Props = NativeStackScreenProps<ReadStackParamList, "JuzReader">;

interface Line {
  sura: number;
  aya: number;
  arabic: string;
  /** The āyah's words for per-word render (peek/wbw): IndoPak numbered words when
   *  selected (some contain an internal space, so they can't be space-split), else
   *  the Uthmani text split on spaces. */
  words: string[];
  translation: string;
  /** Latin transliteration line (#150); empty when the toggle is off. */
  transliteration: string;
  /** Per-word transliteration (#144); empty when the toggle is off. */
  translitWords: string[];
  surahHeader?: string;
}

/** The surahs and per-surah ayah bounds that make up a juzʾ. */
function juzRange(juz: number): { sura: number; from: number; toExclusive: number | null }[] {
  const start: VerseKey = JUZ_STARTS[juz - 1]!;
  const end: VerseKey | null = juz < TOTAL_JUZ ? JUZ_STARTS[juz]! : null;
  const lastSura = end ? end.sura : 114;
  const parts: { sura: number; from: number; toExclusive: number | null }[] = [];
  for (let s = start.sura; s <= lastSura; s++) {
    parts.push({
      sura: s,
      from: s === start.sura ? start.aya : 1,
      toExclusive: end && s === end.sura ? end.aya : null,
    });
  }
  return parts;
}

export function JuzReaderScreen({ route }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf, num, locale } = useIntl();
  const {
    editions,
    catalogue,
    readingTranslation,
    reciterId,
    scale,
    comfort,
    transliteration,
    wordTransliteration,
    tapToHear,
    script,
  } = useSettings();
  const reciter = RECITERS.find((r) => r.id === reciterId) ?? RECITER;
  const audio = useSurahAudio(reciter, { kind: "juz", id: Number(route.params.juz) });

  const juz = route.params.juz;
  // "None — Arabic only" (ADR 0041): no translation at all, not an English fallback.
  const edition =
    editions.length === 0
      ? null
      : resolveActiveTranslation(editions, readingTranslation, DEFAULT_EDITION);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const retry = useCallback(() => setReloadToken((t) => t + 1), []);

  // Memorize / hide-and-peek (#134) — ephemeral, so a juzʾ never opens hidden.
  const [peek, setPeek] = useState(false);
  const [revealed, setRevealed] = useState(0);
  const [peekExtra, setPeekExtra] = useState<Set<number>>(new Set());
  const [hideTr, setHideTr] = useState(false);

  useEffect(() => {
    let active = true;
    setLines(null);
    setError(null);
    if (!Number.isInteger(Number(juz)) || Number(juz) < 1 || Number(juz) > TOTAL_JUZ) {
      setError(new ApiError("Invalid juzʾ number", { isNetworkError: false }));
      return () => {
        active = false;
      };
    }
    const parts = juzRange(Number(juz));
    Promise.all(
      parts.map(async (p) => {
        const [surah, tr, translit, wordTranslit, indopak] = await Promise.all([
          api.getSurah(p.sura),
          edition
            ? api.getCatalogTranslation(edition, p.sura).catch(() => [])
            : Promise.resolve([]),
          transliteration
            ? api.getCatalogTranslation(TRANSLIT_EDITION, p.sura).catch(() => [])
            : Promise.resolve([]),
          wordTransliteration
            ? fetchSurahWordTranslit(p.sura).catch(() => new Map<number, string[]>())
            : Promise.resolve(new Map<number, string[]>()),
          script === "indopak"
            ? fetchSurahIndopak(p.sura).catch(() => new Map<number, string[]>())
            : Promise.resolve(new Map<number, string[]>()),
        ]);
        const trByAya = new Map(tr.map((t) => [t.aya, t.text]));
        const translitByAya = new Map(translit.map((t) => [t.aya, t.text]));
        const inRange = surah.ayahs.filter(
          (a) => a.aya >= p.from && (p.toExclusive === null || a.aya < p.toExclusive),
        );
        return inRange.map((a, i): Line => {
          // IndoPak (ADR 0035): quran.com's numbered words when loaded, else Uthmani.
          const ipk = script === "indopak" ? (indopak.get(a.aya) ?? null) : null;
          return {
            sura: p.sura,
            aya: a.aya,
            arabic: ipk ? ipk.join(" ") : a.text,
            words: ipk ?? a.text.split(" "),
            translation: trByAya.get(a.aya) ?? "",
            transliteration: translitByAya.get(a.aya) ?? "",
            translitWords: wordTranslit.get(a.aya) ?? [],
            surahHeader:
              i === 0
                ? `${surah.surah.transliteration}${locale === "en" ? ` · ${surah.surah.englishName}` : ""}`
                : undefined,
          };
        });
      }),
    )
      .then((groups) => {
        if (active) setLines(groups.flat());
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof ApiError ? e : new ApiError("Failed", { isNetworkError: true }));
      });
    return () => {
      active = false;
    };
  }, [juz, edition, transliteration, wordTransliteration, script, reloadToken]);

  const verses = useMemo(() => (lines ?? []).map((l) => ({ sura: l.sura, aya: l.aya })), [lines]);
  const listSurahs = useMemo(() => Array.from(new Set(verses.map((v) => v.sura))), [verses]);

  // Peek geometry: per-āyah words and the global index each āyah starts at, so the
  // shared reveal cursor maps onto every word in reading order.
  const peekWords = useMemo(() => (lines ?? []).map((l) => l.words), [lines]);
  const wordsPerAyah = useMemo(() => peekWords.map((w) => w.length), [peekWords]);
  const peekStarts = useMemo(() => {
    const starts: number[] = [];
    let acc = 0;
    for (const c of wordsPerAyah) {
      starts.push(acc);
      acc += c;
    }
    return starts;
  }, [wordsPerAyah]);
  const peekTotal = useMemo(() => totalWords(wordsPerAyah), [wordsPerAyah]);

  const onPeekWord = useCallback((gi: number) => setPeekExtra((p) => new Set(p).add(gi)), []);
  const togglePeek = useCallback(() => {
    setPeek((p) => {
      const next = !p;
      setRevealed(0);
      setPeekExtra(new Set());
      if (!next) setHideTr(false);
      return next;
    });
  }, []);

  // One set of callbacks per surah, so memoized rows don't all re-render.
  const { playFrom, playWord } = audio;
  const handlers = useMemo(
    () =>
      new Map(
        listSurahs.map((sura) => [
          sura,
          {
            from: (aya: number) => playFrom(verses, { sura, aya }, true),
            one: (aya: number) => playFrom(verses, { sura, aya }, false),
            word: (aya: number, index: number) => playWord({ sura, aya }, index),
          },
        ]),
      ),
    [listSurahs, verses, playFrom, playWord],
  );

  const listRef = useRef<FlatList<Line>>(null);
  const playingIndex = verses.findIndex((v) => verseKeyOf(v) === audio.playingKey);
  const { onRowLayout, onTextLayout, onListLayout, onDrag } = useFollowRecitation({
    list: listRef,
    playingKey: audio.playingKey,
    index: playingIndex,
    word: audio.activeWord,
    wordCount: lines?.[playingIndex]?.words.length ?? 0,
    animated: true,
  });
  // Pages reached here count towards plans and the khatma, as in the sūrah
  // reader. One write at a time: each reads the stored progress first.
  const lastPageRef = useRef(0);
  const writes = useRef(Promise.resolve());
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const line = viewableItems[viewableItems.length - 1]?.item as Line | undefined;
    if (!line) return;
    const page = pageNumberOf({ sura: line.sura, aya: line.aya });
    if (page === lastPageRef.current) return;
    lastPageRef.current = page;
    writes.current = writes.current.then(() => recordMushafPage(page)).catch(() => {});
  }).current;
  const viewability = useRef({ viewAreaCoveragePercentThreshold: 20 }).current;
  const textReporters = useMemo(
    () =>
      new Map(
        listSurahs.map((sura) => [
          sura,
          (aya: number, h: number) => onTextLayout(verseKeyOf({ sura, aya }), h),
        ]),
      ),
    [listSurahs, onTextLayout],
  );

  const meta = catalogue.find((e) => e.id === edition);

  if (error) {
    const message = error.isNetworkError
      ? t("rd.juz.errNetwork")
      : error.status && error.status >= 500
        ? t("rd.errServer")
        : t("rd.juz.err");
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{message}</Text>
        <Pressable style={styles.chip} onPress={retry}>
          <Text style={styles.chipText}>{t("rd.tryAgain")}</Text>
        </Pressable>
      </View>
    );
  }
  if (!lines) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const header = (
    <View>
      <View style={styles.audioBar}>
        <Pressable
          style={styles.audioPlay}
          onPress={() => {
            if (!audio.playingKey) {
              const from = audio.resumeAt ?? verses[0];
              if (from) audio.playFrom(verses, from, true);
            } else if (audio.paused) audio.resume();
            else audio.pause();
          }}
        >
          <Text style={styles.audioPlayText}>
            {!audio.playingKey
              ? audio.resumeAt
                ? `▶ ${tf("rd.dock.resumeFrom", {
                    ref: `${num(audio.resumeAt.sura)}:${num(audio.resumeAt.aya)}`,
                  })}`
                : `▶ ${t("rd.juz.play")}`
              : audio.paused
                ? `▶ ${t("pl.play")}`
                : audio.buffering
                  ? t("rd.loading")
                  : `⏸ ${t("pl.pause")}`}
          </Text>
        </Pressable>
        {(audio.playingKey || audio.resumeAt) && (
          // Ends the recitation; with nothing playing, forgets the saved place.
          <Pressable
            style={styles.loopBtn}
            onPress={audio.playingKey ? audio.stop : audio.forgetPlace}
            accessibilityRole="button"
            accessibilityLabel={audio.playingKey ? t("pl.close") : t("rd.dismiss")}
          >
            <Text style={styles.loopText}>✕</Text>
          </Pressable>
        )}
        <Text style={styles.audioStatus} numberOfLines={1}>
          {audio.playingKey
            ? tf("rd.juz.playing", {
                ref: audio.playingKey
                  .split(":")
                  .map((p) => num(Number(p)))
                  .join(":"),
              })
            : reciter.name}
        </Text>
        <Pressable
          style={[styles.loopBtn, audio.loop && styles.loopBtnOn]}
          onPress={() => audio.setLoop(!audio.loop)}
        >
          <Text style={[styles.loopText, audio.loop && styles.loopTextOn]}>
            🔁 {t("rd.range.loop")}
          </Text>
        </Pressable>
        <DownloadButton audio={audio} surahs={listSurahs} colors={colors} />
      </View>
      <View style={styles.audioExtras}>
        <AudioRangeControls audio={audio} verses={verses} />
      </View>
      <View style={styles.memorize}>
        <MemorizeBar
          on={peek}
          hideTr={hideTr}
          onToggle={togglePeek}
          onPeekWord={() => setRevealed((r) => revealWord(r, peekTotal))}
          onRevealAyah={() => setRevealed((r) => revealAyah(r, wordsPerAyah))}
          onShowAll={() => {
            setRevealed(peekTotal);
            setPeekExtra(new Set());
          }}
          onHideAll={() => {
            setRevealed(0);
            setPeekExtra(new Set());
          }}
          onToggleTr={() => setHideTr((v) => !v)}
        />
      </View>
    </View>
  );

  return (
    <FlatList
      keyboardShouldPersistTaps="handled"
      ref={listRef}
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={lines}
      keyExtractor={verseKeyOf}
      ListHeaderComponent={header}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={11}
      onScrollToIndexFailed={() => {}}
      onLayout={onListLayout}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={viewability}
      onScrollBeginDrag={onDrag}
      onScrollEndDrag={onDrag}
      renderItem={({ item: l, index: i }) => {
        const playing = audio.playingKey === verseKeyOf(l);
        const h = handlers.get(l.sura)!;
        return (
          <View onLayout={(e) => onRowLayout(verseKeyOf(l), e.nativeEvent.layout.height)}>
            {l.surahHeader && <Text style={styles.surahHeader}>{l.surahHeader}</Text>}
            <AyahView
              sura={l.sura}
              aya={l.aya}
              arabic={l.arabic}
              words={l.words}
              translations={
                l.translation && edition
                  ? [
                      {
                        id: edition,
                        name: meta?.name ?? edition,
                        text: l.translation,
                        direction: meta?.direction ?? "ltr",
                        language: editionLangCode(meta?.language ?? "") ?? meta?.language ?? "en",
                      },
                    ]
                  : []
              }
              transliteration={l.transliteration && !hideTr ? l.transliteration : null}
              translitWords={l.translitWords.length > 0 ? l.translitWords : null}
              tapToHear={tapToHear}
              indopak={script === "indopak"}
              onPlayWord={h.word}
              activeWord={playing ? audio.activeWord : -1}
              playing={playing}
              scale={scale}
              trScale={comfort.trScale}
              onPlayFrom={h.from}
              onPlayOne={h.one}
              peek={peek}
              peekStart={peekStarts[i] ?? 0}
              peekRevealed={revealed}
              peekExtra={peekExtra}
              peekHideTr={hideTr}
              onPeekWord={onPeekWord}
              onTextHeight={textReporters.get(l.sura)}
            />
          </View>
        );
      }}
    />
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    center: {
      flex: 1,
      backgroundColor: c.bg,
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
    },
    error: { color: c.error, fontSize: 15, textAlign: "center", paddingHorizontal: 24 },
    chip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
    },
    chipText: { color: c.muted, fontSize: 13 },
    content: { paddingHorizontal: 18, paddingBottom: 40 },
    audioBar: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
    audioExtras: { marginBottom: 12 },
    memorize: { marginBottom: 14 },
    audioPlay: {
      paddingVertical: 8,
      paddingHorizontal: 18,
      borderRadius: 20,
      backgroundColor: c.accentSoft,
      borderWidth: 1,
      borderColor: c.accent,
    },
    audioPlayText: { color: c.accent, fontSize: 14, fontWeight: "700" },
    audioStatus: { color: c.muted, fontSize: 13, flex: 1 },
    loopBtn: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    loopBtnOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
    loopText: { color: c.muted, fontSize: 13, fontWeight: "600" },
    loopTextOn: { color: c.accent },
    surahHeader: {
      color: c.accent,
      fontSize: 15,
      fontWeight: "700",
      marginTop: 18,
      marginBottom: 4,
    },
  });
}
