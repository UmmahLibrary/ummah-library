import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "../Type";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Ayah, Surah, VerseKey } from "@ummahlibrary/core";
import { api } from "../api";
import { RECITER, RECITERS } from "../plugins";
import { useSurahAudio, verseKeyOf } from "../audio/useSurahAudio";
import { BISMILLAH, toArabicDigits } from "../format";
import { markKidsFinished, readKidsFinished } from "../kids-store";
import { useTheme, type Palette } from "../theme";
import { FONT } from "../fonts";
import { useSettings } from "../state/SettingsContext";
import { useIntl } from "../i18n/I18nProvider";
import type { HomeStackParamList, LearnStackParamList } from "../navigation/types";

// Registered twice: in Learn, and in Today for Kids mode.
type Props =
  | NativeStackScreenProps<LearnStackParamList, "KidsReader">
  | NativeStackScreenProps<HomeStackParamList, "TodayKidsReader">;

/**
 * Kids reader (ADR 0041), as on web: very large Arabic, tap a word to hear it,
 * a button for the whole surah and a calm "I finished" at the end.
 */
export function KidsReaderScreen({ navigation, route }: Props) {
  const n = Number(route.params.surah);
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf, dir } = useIntl();
  const { reciterId, scale } = useSettings();
  const audio = useSurahAudio(RECITERS.find((r) => r.id === reciterId) ?? RECITER);
  const [data, setData] = useState<{ surah: Surah; ayahs: Ayah[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    api
      .getSurah(n)
      .then((d) => active && setData(d))
      .catch(() => active && setFailed(true));
    void readKidsFinished().then((done) => active && setFinished(done.has(n)));
    return () => {
      active = false;
    };
  }, [n, attempt]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: data?.surah.transliteration ?? "" });
  }, [navigation, data]);

  const verses = useMemo<VerseKey[]>(
    () => data?.ayahs.map((a) => ({ sura: n, aya: a.aya })) ?? [],
    [data, n],
  );
  const { playingKey, activeWord, playFrom, playWord, stop } = audio;
  // Leaving the screen stops the recitation.
  useEffect(() => stop, [stop]);

  const playAll = useCallback(() => {
    if (playingKey) stop();
    else if (verses[0]) playFrom(verses, verses[0], true);
  }, [playingKey, stop, playFrom, verses]);

  if (!data) {
    return (
      <View style={styles.center}>
        <Text style={styles.hint}>{failed ? t("related.failed") : ""}</Text>
        {failed && (
          <Pressable style={styles.btn} onPress={() => setAttempt((a) => a + 1)}>
            <Text style={styles.btnText}>{t("rd.retry")}</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const size = 40 * scale;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.hint}>{t("kids.tapWord")}</Text>
      <Pressable style={[styles.btn, styles.gold]} onPress={playAll} accessibilityRole="button">
        <Text style={styles.goldText}>
          {playingKey ? `■ ${t("rd.stop")}` : `▶ ${t("home.listen")}`}
        </Text>
      </Pressable>
      {n !== 1 && n !== 9 && (
        <Text style={[styles.basmala, { fontSize: size * 0.7, lineHeight: size * 1.5 }]}>
          {BISMILLAH}
        </Text>
      )}
      {data.ayahs.map((a) => {
        const key = verseKeyOf({ sura: n, aya: a.aya });
        return (
          // Yoga flips row-reverse under an RTL interface, so choose the value
          // that keeps the Arabic words running right to left either way.
          <View key={a.aya} style={[styles.words, dir === "rtl" && { flexDirection: "row" }]}>
            {a.text.split(/\s+/).map((w, i) => (
              <Pressable key={i} onPress={() => playWord({ sura: n, aya: a.aya }, i)}>
                <Text
                  style={[
                    styles.word,
                    { fontSize: size, lineHeight: size * 2 },
                    playingKey === key && i === activeWord && styles.active,
                  ]}
                >
                  {w}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => playFrom(verses, { sura: n, aya: a.aya }, false)}
              accessibilityRole="button"
              accessibilityLabel={tf("kids.playAyah", { aya: a.aya })}
              style={styles.marker}
            >
              <Text style={[styles.markerText, { fontSize: size * 0.6, lineHeight: size * 2 }]}>
                {"\uFD3F" + toArabicDigits(a.aya) + "\uFD3E"}
              </Text>
            </Pressable>
          </View>
        );
      })}
      {finished ? (
        <Text style={styles.done} accessibilityLiveRegion="polite">
          {tf("kids.youFinished", { surah: data.surah.transliteration })}
        </Text>
      ) : (
        <Pressable
          style={[styles.btn, styles.gold]}
          onPress={() => {
            void markKidsFinished(n);
            setFinished(true);
          }}
        >
          <Text style={styles.goldText}>{t("kids.iFinished")}</Text>
        </Pressable>
      )}
      <Pressable style={styles.btn} onPress={() => navigation.goBack()}>
        <Text style={styles.btnText}>{t("kids.chooseAnother")}</Text>
      </Pressable>
    </ScrollView>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { padding: 16, paddingBottom: 40, gap: 12 },
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
    hint: { color: c.muted, fontSize: 16, textAlign: "center" },
    basmala: {
      color: c.fg,
      textAlign: "center",
      writingDirection: "rtl",
      fontFamily: FONT.arQuran,
      direction: "ltr",
    },
    words: {
      flexDirection: "row-reverse",
      flexWrap: "wrap",
      justifyContent: "center",
      alignItems: "center",
      columnGap: 12,
    },
    word: { color: c.fg, fontFamily: FONT.arQuran, direction: "ltr" },
    active: { color: c.accent },
    marker: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
    markerText: { color: c.accent, fontFamily: FONT.arQuran },
    btn: {
      minHeight: 60,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 20,
    },
    gold: { backgroundColor: c.accent, borderColor: c.accent },
    btnText: { color: c.fg, fontSize: 18, fontFamily: FONT.semibold },
    goldText: { color: c.ink, fontSize: 18, fontFamily: FONT.bold },
    done: { color: c.accent, fontSize: 20, fontFamily: FONT.bold, textAlign: "center" },
  });
}
