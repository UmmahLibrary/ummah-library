import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { goTo } from "../navigation/routes";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "../Type";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { searchText, type Surah } from "@ummahlibrary/core";
import { Icon } from "@ummahlibrary/ui";
import { api } from "../api";
import { useTheme, type Palette } from "../theme";
import { FONT } from "../fonts";
import { KEYS, getJSON, setJSON } from "../storage";
import type { ReadStackParamList } from "../navigation/types";
import { useIntl } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

type Props = NativeStackScreenProps<ReadStackParamList, "Search">;

const ENGLISH_URL =
  "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/eng-mustafakhattaba.min.json";
const MAX_HISTORY = 6;
// Search words, not labels: the corpus is Arabic + English, so these stay English.
const TOPICS = ["mercy", "patience", "Mulk", "forgiveness", "knowledge", "guidance", "light"];

type ResultType = "ayah" | "surah" | "name" | "adhkar";

// The index is cached for the session, so interface words (refs, counts) are
// not baked into it — only data; the labels are formatted at render time.
interface SearchItem {
  type: ResultType;
  text: string; // haystack core's searchText folds
  title: string;
  ar?: string;
  sub?: string;
  surah?: number; // ayah / surah navigation target
  aya?: number;
  /** "Al-Kahf · The Cave" for āyah refs; the surah's āyah count for surah rows. */
  label?: string;
  count?: number;
  /** A name of Allah's number (1–99). */
  nameN?: number;
}

const TYPE_LABEL: Record<ResultType, MessageKey> = {
  ayah: "rd.search.verse",
  surah: "rd.surah",
  name: "rd.search.nameOfAllah",
  adhkar: "rd.search.adhkar",
};

const FILTERS: { key: "all" | ResultType; label: MessageKey }[] = [
  { key: "all", label: "rd.search.all" },
  { key: "ayah", label: "rd.search.quran" },
  { key: "name", label: "rd.search.names" },
  { key: "adhkar", label: "rd.search.adhkar" },
];

// The unified index is large (~6k āyāt × 2 languages); build it once per session
// — but only cache a *complete* build. A build that hit a network failure (e.g.
// the very first search happened offline) is retried on the next mount instead
// of leaving search permanently degraded for the rest of the session.
let indexCache: Promise<{ items: SearchItem[]; complete: boolean }> | null = null;

async function buildIndex(surahs: Surah[]): Promise<{ items: SearchItem[]; complete: boolean }> {
  const labelFor = new Map(
    surahs.map((s) => [s.number, `${s.transliteration} · ${s.englishName}`]),
  );
  const items: SearchItem[] = [];

  for (const s of surahs) {
    items.push({
      type: "surah",
      text: `${s.transliteration} ${s.englishName} surah ${s.number}`,
      title: s.transliteration,
      ar: s.name,
      sub: s.englishName,
      count: s.ayahCount,
      surah: s.number,
    });
  }

  const results = await Promise.allSettled([
    api.getSearchCorpus(),
    fetch(ENGLISH_URL).then((r) =>
      r.ok
        ? (r.json() as Promise<{ quran: { chapter: number; verse: number; text: string }[] }>)
        : Promise.reject(new Error(`HTTP ${r.status}`)),
    ),
    api.listNames(),
    api.listAdhkar(),
  ]);
  const [arabicResult, englishResult, namesResult, adhkarResult] = results;
  const arabic = arabicResult.status === "fulfilled" ? arabicResult.value : [];
  const english = englishResult.status === "fulfilled" ? englishResult.value : null;
  const names = namesResult.status === "fulfilled" ? namesResult.value : [];
  const adhkar = adhkarResult.status === "fulfilled" ? adhkarResult.value : [];
  const complete = results.every((r) => r.status === "fulfilled");

  for (const v of arabic) {
    items.push({
      type: "ayah",
      text: v.t,
      title: "",
      ar: v.t,
      label: labelFor.get(v.s),
      surah: v.s,
      aya: v.a,
    });
  }
  for (const v of english?.quran ?? []) {
    items.push({
      type: "ayah",
      text: v.text,
      title: v.text,
      label: labelFor.get(v.chapter),
      surah: v.chapter,
      aya: v.verse,
    });
  }
  for (const n of names) {
    items.push({
      type: "name",
      text: `${n.transliteration} ${n.meaning}`,
      title: n.transliteration,
      ar: n.arabic,
      sub: n.meaning,
      nameN: n.number,
    });
  }
  for (const d of adhkar) {
    items.push({
      type: "adhkar",
      text: `${d.translation} ${d.transliteration}`,
      title: d.translation,
      ar: d.arabic,
      sub: d.occasions.map((o) => o[0]?.toUpperCase() + o.slice(1)).join(" · "),
    });
  }

  return { items, complete };
}

/** Wrap the first case-insensitive match of `q` in `text` with the `hl` style. */
function highlight(text: string, q: string, hl: object): ReactNode {
  if (!q) return text;
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0) return text;
  return [
    text.slice(0, at),
    <Text key="hl" style={hl}>
      {text.slice(at, at + q.length)}
    </Text>,
    text.slice(at + q.length),
  ];
}

export function SearchScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf, num, dir } = useIntl();
  const rtl = dir === "rtl";

  const surahRef = (n: number) => tf("rd.search.surahRef", { n });
  const refOf = (r: SearchItem): string => {
    if (r.type === "surah") return surahRef(r.surah ?? 0);
    if (r.type === "ayah")
      return `${r.label ?? surahRef(r.surah ?? 0)} · ${num(r.surah ?? 0)}:${num(r.aya ?? 0)}`;
    if (r.type === "name") return tf("rd.search.nameRef", { n: r.nameN ?? 0, total: 99 });
    return t("rd.search.adhkar");
  };
  const subOf = (r: SearchItem): string | undefined => {
    if (r.type === "surah") return `${r.sub ?? ""} · ${tf("rd.ayahCount", { n: r.count ?? 0 })}`;
    if (r.type === "adhkar") return r.sub || t("rd.search.adhkar");
    return r.sub;
  };

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | ResultType>("all");
  const [results, setResults] = useState<(SearchItem & { score: number })[]>([]);
  const [indexReady, setIndexReady] = useState(false);
  const [indexError, setIndexError] = useState(false);
  const [indexAttempt, setIndexAttempt] = useState(0);
  const [history, setHistory] = useState<string[]>([]);
  const indexRef = useRef<SearchItem[] | null>(null);
  const queryRef = useRef("");
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void getJSON<string[]>(KEYS.searchHistory, [], Array.isArray).then(setHistory);
    if (!indexCache) {
      indexCache = api
        .listSurahs()
        .then(buildIndex)
        .catch((err: unknown) => {
          // listSurahs() itself failed (e.g. fully offline) — don't cache a
          // rejected promise forever; let the next mount try again.
          indexCache = null;
          throw err;
        });
    }
    let active = true;
    void indexCache
      .then(({ items, complete }) => {
        if (!complete) indexCache = null; // partial build — retry next time, not this session forever
        if (!active) return;
        indexRef.current = items;
        setIndexError(false);
        setIndexReady(true);
        // The user may have typed before the index finished — search now.
        const pending = queryRef.current.trim();
        if (pending.length >= 2) setResults(searchText(items, pending, 60));
      })
      .catch(() => {
        if (active) {
          setIndexError(true);
          setIndexReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [indexAttempt]);

  function retryIndex() {
    indexCache = null;
    indexRef.current = null;
    setResults([]);
    setIndexError(false);
    setIndexReady(false);
    setIndexAttempt((attempt) => attempt + 1);
  }

  const q = query.trim();

  function run(value: string) {
    setQuery(value);
    queryRef.current = value;
    setFilter("all");
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      const index = indexRef.current;
      setResults(index && value.trim().length >= 2 ? searchText(index, value, 60) : []);
    }, 160);
  }

  function remember(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 2) return;
    const next = [trimmed, ...history.filter((h) => h !== trimmed)].slice(0, MAX_HISTORY);
    setHistory(next);
    void setJSON(KEYS.searchHistory, next);
  }

  function openResult(r: SearchItem) {
    remember(q);
    if ((r.type === "ayah" || r.type === "surah") && r.surah) {
      navigation.navigate("SurahReader", { surah: r.surah, aya: r.aya });
    } else if (r.type === "name") {
      goTo(navigation, "Names");
    } else if (r.type === "adhkar") {
      goTo(navigation, "Adhkar");
    }
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: results.length };
    for (const r of results) {
      const k = r.type === "surah" ? "ayah" : r.type;
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [results]);

  const filtered =
    filter === "all"
      ? results
      : results.filter((r) => r.type === filter || (filter === "ayah" && r.type === "surah"));

  return (
    <View style={styles.screen}>
      <View style={styles.field}>
        <Icon name="search" size={20} color={colors.muted} sw={1.8} />
        <TextInput
          style={styles.input}
          placeholder={t("rd.search.ph")}
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={run}
          onBlur={() => remember(query)}
          autoFocus
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable
            onPress={() => run("")}
            hitSlop={8}
            accessibilityLabel={t("rd.search.clearA11y")}
          >
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        )}
      </View>

      {q.length >= 2 && indexReady && !indexError && (
        <View style={styles.filters}>
          {FILTERS.map((f) => {
            const count = counts[f.key] ?? 0;
            if (f.key !== "all" && !count) return null;
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                style={[styles.pill, on && styles.pillOn]}
                onPress={() => setFilter(f.key)}
              >
                <Text style={[styles.pillText, on && styles.pillTextOn]}>
                  {t(f.label)} {num(count)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {q.length < 2 ? (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {history.length > 0 && (
            <>
              <Text style={[styles.sectionLabel, rtl && styles.noTrack]}>
                {t("rd.search.recent")}
              </Text>
              <View style={styles.chipWrap}>
                {history.map((h) => (
                  <Pressable key={h} style={styles.chip} onPress={() => run(h)}>
                    <Text style={styles.chipText}>↺ {h}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <Text style={[styles.sectionLabel, rtl && styles.noTrack]}>{t("rd.search.topic")}</Text>
          <View style={styles.chipWrap}>
            {TOPICS.map((topic) => (
              <Pressable key={topic} style={styles.chip} onPress={() => run(topic)}>
                <Text style={styles.chipText}>{topic}</Text>
              </Pressable>
            ))}
          </View>
          {!indexReady && (
            <View style={styles.indexing}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.muted}>{t("rd.search.building")}</Text>
            </View>
          )}
          {indexError && (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t("rd.search.unavailable")}</Text>
              <Text style={styles.muted}>{t("rd.search.unavailableHint")}</Text>
              <Pressable style={styles.chip} onPress={retryIndex} accessibilityRole="button">
                <Text style={styles.chipText}>{t("rd.retry")}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.resultMeta}>
            {!indexReady
              ? t("rd.search.searching")
              : indexError
                ? t("rd.search.unavailable")
                : tf(filtered.length === 1 ? "rd.search.result1" : "rd.search.resultN", {
                    n: filtered.length,
                    q,
                  })}
          </Text>
          {filtered.map((r, i) => (
            <Pressable
              key={`${r.type}:${r.surah ?? ""}:${r.aya ?? r.nameN ?? ""}:${i}`}
              style={styles.card}
              onPress={() => openResult(r)}
            >
              <View style={styles.cardHead}>
                <Text style={styles.badge}>{t(TYPE_LABEL[r.type])}</Text>
                <Text style={styles.cardRef}>{refOf(r)}</Text>
              </View>
              {r.ar ? (
                <Text
                  style={[
                    styles.cardAr,
                    r.type === "name" && styles.cardArName,
                    r.type === "ayah" && styles.cardQuran,
                  ]}
                >
                  {r.ar}
                </Text>
              ) : null}
              {r.title ? (
                <Text
                  style={[styles.cardTitle, r.type === "name" && styles.cardTitleName]}
                  numberOfLines={3}
                >
                  {highlight(r.title, q, styles.hl)}
                </Text>
              ) : null}
              {subOf(r) ? (
                <Text style={styles.cardSub}>{highlight(subOf(r) ?? "", q, styles.hl)}</Text>
              ) : null}
            </Pressable>
          ))}
          {indexReady && !indexError && filtered.length === 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t("rd.search.nothing")}</Text>
              <Text style={styles.muted}>{tf("rd.search.nothingHint", { topic: "“mercy”" })}</Text>
            </View>
          )}
          {indexError && (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t("rd.search.unavailable")}</Text>
              <Text style={styles.muted}>{t("rd.search.unavailableHint")}</Text>
              <Pressable style={styles.chip} onPress={retryIndex} accessibilityRole="button">
                <Text style={styles.chipText}>{t("rd.retry")}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg, padding: 16 },
    field: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.bgElev,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 14,
      paddingHorizontal: 16,
      height: 52,
    },
    fieldIcon: { fontSize: 16 },
    input: { flex: 1, color: c.fg, fontSize: 16 },
    clear: { color: c.faint, fontSize: 16, paddingHorizontal: 4 },
    filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
    pill: {
      paddingVertical: 7,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    pillOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
    pillText: { color: c.muted, fontSize: 13 },
    pillTextOn: { color: c.accent, fontWeight: "700" },
    body: { paddingTop: 16, paddingBottom: 40, gap: 10 },
    sectionLabel: {
      color: c.faint,
      fontSize: 12,
      letterSpacing: 1,
      textTransform: "uppercase",
      fontWeight: "700",
      marginTop: 8,
    },
    chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    chip: {
      backgroundColor: c.bgElev,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 14,
      paddingVertical: 10,
      paddingHorizontal: 15,
    },
    chipText: { color: c.fg, fontSize: 14 },
    indexing: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 24 },
    resultMeta: { color: c.muted, fontSize: 13.5, marginBottom: 4 },
    card: {
      backgroundColor: c.bgElev,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 16,
      padding: 16,
    },
    cardHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    badge: {
      color: c.accent,
      fontSize: 11.5,
      fontWeight: "700",
      backgroundColor: c.accentSoft,
      borderWidth: 1,
      borderColor: c.accent,
      borderRadius: 999,
      paddingVertical: 2,
      paddingHorizontal: 9,
      overflow: "hidden",
    },
    cardRef: {
      color: c.accent,
      fontSize: 12.5,
      fontWeight: "600",
      flexShrink: 1,
      textAlign: "right",
    },
    cardAr: {
      color: c.fg,
      fontSize: 21,
      lineHeight: 38,
      textAlign: "right",
      writingDirection: "rtl",
      fontFamily: FONT.ar,
    },
    cardQuran: { fontFamily: FONT.arQuran, direction: "ltr", lineHeight: 50 },
    cardArName: { fontSize: 26, marginBottom: 2 },
    cardTitle: { color: c.muted, fontSize: 15, lineHeight: 23, marginTop: 8 },
    hl: { color: c.fg, backgroundColor: c.accentSoft, fontFamily: FONT.bold },
    cardTitleName: { color: c.accent, fontWeight: "700", marginTop: 2 },
    cardSub: { color: c.faint, fontSize: 12.5, marginTop: 6 },
    empty: { alignItems: "center", paddingVertical: 50, gap: 6 },
    emptyTitle: { color: c.fg, fontSize: 17, fontWeight: "700" },
    muted: { color: c.muted, fontSize: 14 },
    // Arabic/Urdu interface text must not be letter-spaced (it breaks the joins).
    noTrack: { letterSpacing: 0 },
  });
}
