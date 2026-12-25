import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "../Type";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KIDS_SURAHS, type Surah } from "@ummahlibrary/core";
import { Icon } from "@ummahlibrary/ui";
import { api } from "../api";
import { useTheme, type Palette } from "../theme";
import { FONT } from "../fonts";
import { useIntl } from "../i18n/I18nProvider";
import { useSettings } from "../state/SettingsContext";
import { readKidsFinished } from "../kids-store";
import { HoldButton } from "./HoldButton";

/**
 * Kids mode home (ADR 0041), as on web: short surahs as big tiles with a calm
 * "finished" tick. A grown-up leaves Kids mode by pressing and holding.
 */
export function KidsHome({ onOpen }: { onOpen: (surah: number) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf, num } = useIntl();
  const { comfort, setComfort } = useSettings();
  const insets = useSafeAreaInsets();
  const [surahs, setSurahs] = useState<Surah[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [finished, setFinished] = useState<Set<number>>(new Set());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    api
      .listSurahs()
      .then((all) => active && setSurahs(all))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);

  useFocusEffect(
    useCallback(() => {
      void readKidsFinished().then(setFinished);
    }, []),
  );

  const kidsMode = comfort.mode === "kids";
  const list = KIDS_SURAHS.map((n) => surahs?.find((s) => s.number === n)).filter(
    (s): s is Surah => s !== undefined,
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: kidsMode ? insets.top + 16 : 16 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        {t("kids.title")}
      </Text>
      <Text style={styles.intro}>{t("kids.intro")}</Text>
      {kidsMode ? (
        <HoldButton label={t("kids.holdToLeave")} onHold={() => setComfort({ mode: "standard" })} />
      ) : (
        <Pressable style={styles.modeBtn} onPress={() => setComfort({ mode: "kids" })}>
          <Text style={styles.name}>{t("kids.turnOn")}</Text>
        </Pressable>
      )}
      {failed && (
        <Pressable style={styles.modeBtn} onPress={() => setAttempt((a) => a + 1)}>
          <Text style={styles.name}>{t("rd.retry")}</Text>
        </Pressable>
      )}
      {list.map((s) => {
        const done = finished.has(s.number);
        return (
          <Pressable
            key={s.number}
            style={[styles.tile, done && styles.tileDone]}
            onPress={() => onOpen(s.number)}
            accessibilityRole="button"
          >
            <View style={styles.badge}>
              {done ? (
                <Icon name="check" size={24} color={colors.accent} sw={2} />
              ) : (
                <Text style={styles.badgeText}>{num(s.number)}</Text>
              )}
            </View>
            <View style={styles.body}>
              <Text style={styles.name}>{s.transliteration}</Text>
              <Text style={styles.sub}>
                {tf("rd.ayahCount", { n: s.ayahCount })}
                {done ? ` · ${t("kids.finished")}` : ""}
              </Text>
            </View>
            <Text style={styles.arabic}>{s.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    title: { color: c.fg, fontSize: 28, fontFamily: FONT.bold },
    intro: { color: c.muted, fontSize: 17, lineHeight: 26 },
    modeBtn: {
      alignSelf: "flex-start",
      minHeight: 52,
      justifyContent: "center",
      paddingHorizontal: 18,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    tile: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      minHeight: 96,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    tileDone: { borderColor: c.accent },
    badge: {
      width: 48,
      height: 48,
      borderRadius: 14,
      backgroundColor: c.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { color: c.accent, fontSize: 18, fontFamily: FONT.bold },
    body: { flex: 1, minWidth: 0 },
    name: { color: c.fg, fontSize: 18, fontFamily: FONT.semibold },
    sub: { color: c.muted, fontSize: 14 },
    arabic: { color: c.accent, fontSize: 26, fontFamily: FONT.arQuran, lineHeight: 48 },
  });
}
