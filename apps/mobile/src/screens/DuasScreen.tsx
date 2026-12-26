import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "../Type";
import { Khatam } from "@ummahlibrary/ui";
import { useTheme, type Palette } from "../theme";
import { LTR_TEXT } from "../text-direction";
import { FONT } from "../fonts";
import { DUAS, DUA_CATEGORIES, duaOfToday } from "@ummahlibrary/core";
import { useT } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

const CATEGORY_KEY: Record<(typeof DUA_CATEGORIES)[number], MessageKey> = {
  Comprehensive: "lr.duaCat.comprehensive",
  Forgiveness: "lr.duaCat.forgiveness",
  "Guidance & knowledge": "lr.duaCat.guidance",
  "Ease in hardship": "lr.duaCat.hardship",
  "Trust & protection": "lr.duaCat.trust",
  "Gratitude & family": "lr.duaCat.gratitude",
};

export function DuasScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const featured = duaOfToday();

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {/* Duʿā of the day */}
      <View style={styles.featured}>
        <View style={styles.featuredWatermark} pointerEvents="none">
          <Khatam size={140} color={colors.accent} sw={1.1} opacity={0.06} />
        </View>
        <Text style={styles.featuredKicker}>{t("lr.duaOfDay")}</Text>
        <Text style={styles.featuredAr}>{featured.ar}</Text>
        <Text style={[styles.featuredEn, LTR_TEXT]}>“{featured.en}”</Text>
        <Text style={styles.featuredRef}>{featured.ref}</Text>
      </View>

      {DUA_CATEGORIES.map((cat) => {
        const list = DUAS.filter((d) => d.category === cat);
        if (list.length === 0) return null;
        return (
          <View key={cat}>
            <Text style={styles.sectionLabel}>{t(CATEGORY_KEY[cat])}</Text>
            {list.map((d) => (
              <View key={d.ref} style={styles.card}>
                <Text style={styles.cardAr}>{d.ar}</Text>
                <Text style={[styles.cardEn, LTR_TEXT]}>{d.en}</Text>
                <Text style={styles.cardRef}>{d.ref}</Text>
              </View>
            ))}
          </View>
        );
      })}

      <Text style={styles.foot}>{t("lr.duasFoot")}</Text>
    </ScrollView>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { padding: 18, backgroundColor: c.bg, paddingBottom: 32 },
    featured: {
      backgroundColor: c.bgElev,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 16,
      padding: 20,
      overflow: "hidden",
      marginBottom: 8,
      gap: 12,
    },
    featuredWatermark: { position: "absolute", end: -36, top: -40 },
    featuredKicker: {
      color: c.accent,
      fontSize: 11,
      letterSpacing: 1.2,
      textTransform: "uppercase",
      fontFamily: FONT.bold,
    },
    featuredAr: {
      color: c.fg,
      fontSize: 25,
      lineHeight: 48,
      textAlign: "right",
      writingDirection: "rtl",
    },
    featuredEn: { color: c.muted, fontSize: 14.5, lineHeight: 23 },
    featuredRef: { color: c.accent, fontSize: 13, fontFamily: FONT.semibold },
    sectionLabel: {
      color: c.faint,
      fontSize: 12,
      letterSpacing: 1.2,
      textTransform: "uppercase",
      fontFamily: FONT.bold,
      marginTop: 22,
      marginBottom: 11,
    },
    card: {
      backgroundColor: c.bgElev,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 14,
      padding: 16,
      marginBottom: 10,
      gap: 10,
    },
    cardAr: {
      color: c.fg,
      fontSize: 22,
      lineHeight: 42,
      textAlign: "right",
      writingDirection: "rtl",
    },
    cardEn: { color: c.muted, fontSize: 14, lineHeight: 22 },
    cardRef: { color: c.accent, fontSize: 12.5, fontFamily: FONT.semibold },
    foot: { color: c.faint, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 16 },
  });
}
