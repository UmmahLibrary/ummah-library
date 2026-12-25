import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "../Type";
import { HADITH_GRADE_LABEL, hadithGradeCategory } from "@ummahlibrary/core";
import { api, type RelatedHadithItem } from "../api";
import { useTheme, type Palette } from "../theme";
import { FONT } from "../fonts";
import { LTR_TEXT } from "../text-direction";
import { useIntl } from "../i18n/I18nProvider";

/** How many to show before "Show all" — some āyāt are quoted dozens of times. */
const PREVIEW = 3;

/**
 * Hadith that quote this āyah (#200, ADR 0044), as in the web reader. The links
 * are generated from shared wording, not curated, so the matched span is shown.
 */
export function RelatedHadith({ sura, aya }: { sura: number; aya: number }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf } = useIntl();
  const [items, setItems] = useState<RelatedHadithItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    setItems(null);
    setFailed(false);
    api
      .getRelatedHadith(sura, aya)
      .then((list) => active && setItems(list))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [sura, aya]);

  const status = failed
    ? t("related.failed")
    : items === null
      ? t("related.loading")
      : items.length === 0
        ? t("related.none")
        : null;
  if (status !== null || items === null) {
    return (
      <View style={styles.frame}>
        <Text style={styles.muted} accessibilityLiveRegion="polite">
          {status}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      <Text style={styles.count}>
        {tf(items.length === 1 ? "related.countOne" : "related.countMany", { n: items.length })}
      </Text>
      <Text style={styles.muted}>{t("related.note")}</Text>
      {(showAll ? items : items.slice(0, PREVIEW)).map((h) => (
        <View key={`${h.collectionId}:${h.number}`} style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.ref}>
              {h.collectionName} · {h.number}
            </Text>
            <Text style={styles.grade}>
              {HADITH_GRADE_LABEL[hadithGradeCategory(h.collectionId, h.grades)]}
            </Text>
          </View>
          {h.arabic ? <Text style={styles.arabic}>{h.arabic}</Text> : null}
          <Text style={[styles.text, LTR_TEXT]}>{h.text}</Text>
          <Text style={styles.muted}>{t("related.sharedWording")}</Text>
          <Text style={styles.quote}>{h.quote}</Text>
        </View>
      ))}
      {!showAll && items.length > PREVIEW && (
        <Pressable style={styles.more} onPress={() => setShowAll(true)}>
          <Text style={styles.ref}>{tf("related.showAll", { n: items.length })}</Text>
        </Pressable>
      )}
    </View>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    frame: {
      marginTop: 10,
      padding: 14,
      gap: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    muted: { color: c.muted, fontSize: 13, lineHeight: 20 },
    count: { color: c.fg, fontSize: 15, fontFamily: FONT.semibold },
    card: {
      padding: 12,
      gap: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.borderSoft,
      backgroundColor: c.bg,
    },
    head: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
    ref: { color: c.accent, fontSize: 14, fontFamily: FONT.semibold },
    grade: { color: c.muted, fontSize: 12, fontFamily: FONT.semibold },
    arabic: {
      color: c.fg,
      fontSize: 18,
      lineHeight: 36,
      textAlign: "right",
      writingDirection: "rtl",
      fontFamily: FONT.arQuran,
      direction: "ltr",
    },
    text: { color: c.fg, fontSize: 14, lineHeight: 22 },
    quote: {
      color: c.muted,
      fontSize: 15,
      lineHeight: 30,
      textAlign: "right",
      writingDirection: "rtl",
      fontFamily: FONT.arQuran,
      direction: "ltr",
    },
    more: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  });
}
