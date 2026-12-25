"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { parseGoTo, searchText } from "@ummahlibrary/core";
import { N, Icon, Khatam, STATUS_HUES, readableHue } from "@ummahlibrary/ui";
import type { IconName } from "@ummahlibrary/ui";
import { FEATURE_KEYWORDS, NAV_DESTINATIONS } from "../lib/nav";
import { en as EN } from "../i18n/messages";
import {
  clearHistory as clearStoredHistory,
  readHistory,
  writeHistory,
} from "../lib/search-history-store";
import { useIntl, useT } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

const ENGLISH_EDITION = "eng-mustafakhattaba";
const ENGLISH_URL = `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${ENGLISH_EDITION}.min.json`;
const MAX_HISTORY = 6;

const TOPICS = [
  "mercy",
  "patience",
  "Mulk",
  "forgiveness",
  "knowledge",
  "Raḥmān",
  "guidance",
  "light",
];

interface SurahRef {
  number: number;
  name: string;
  transliteration: string;
  englishName: string;
  ayahCount: number;
}

type ResultType = "feature" | "ayah" | "surah" | "name" | "adhkar";

type Translate = (key: MessageKey) => string;
type Format = (key: MessageKey, vars: Record<string, string | number>) => string;

/** A unit in the unified index. `text` is the haystack core's searchText folds. */
interface SearchItem {
  type: ResultType;
  text: string;
  /** Primary line (English / transliteration). */
  title: string;
  ar?: string;
  /** Transliteration line (names, adhkār). */
  tr?: string;
  /** Secondary line. */
  sub?: string;
  /** Top-right reference label. */
  ref: string;
  href: string;
  /** For ayahs: whether the Arabic or the English line matched. */
  source?: "ar" | "en";
}

/** Per-type presentation: badge label, accent colour, icon. */
const TYPE_META: Record<ResultType, { label: MessageKey; color: string; icon: IconName }> = {
  feature: { label: "search.inApp", color: readableHue(STATUS_HUES.fair), icon: "grid" },
  ayah: { label: "search.verse", color: readableHue(STATUS_HUES.fair), icon: "book" },
  surah: { label: "search.surah", color: readableHue(STATUS_HUES.fair), icon: "book" },
  name: { label: "search.nameOfAllah", color: readableHue(STATUS_HUES.blue), icon: "star" },
  adhkar: { label: "search.adhkar", color: readableHue(STATUS_HUES.violet), icon: "repeat" },
};

/** Filter pills — only those with results are shown. `ayah` also counts surahs. */
const FILTERS: { key: "all" | ResultType; label: MessageKey }[] = [
  { key: "all", label: "search.all" },
  { key: "feature", label: "search.features" },
  { key: "ayah", label: "search.quran" },
  { key: "name", label: "search.namesShort" },
  { key: "adhkar", label: "search.adhkar" },
];

/** Empty-state "Search across" shortcuts. Hadith opens its page (its full text
 *  isn't indexed on the client — see ADR 0021). */
const SOURCES: { label: MessageKey; icon: IconName; href: string }[] = [
  { label: "search.quran", icon: "book", href: "/" },
  { label: "search.hadith", icon: "globe", href: "/hadith" },
  { label: "search.adhkar", icon: "repeat", href: "/adhkar" },
  { label: "search.names", icon: "star", href: "/names" },
];

interface NameDTO {
  number: number;
  arabic: string;
  transliteration: string;
  meaning: string;
  description: string;
}
interface DhikrDTO {
  id: string;
  arabic: string;
  translation: string;
  transliteration: string;
  occasions: string[];
  reference?: string;
}

/** Build the unified index once: surahs (prop) + Quran ayahs (Arabic corpus +
 *  English translation) + the 99 Names + the adhkār. Resilient to any one
 *  source failing (e.g. the offline English CDN). */
async function buildIndex(surahs: SurahRef[], t: Translate, tf: Format): Promise<SearchItem[]> {
  const labelFor = new Map(
    surahs.map((s) => [s.number, `${s.transliteration} · ${s.englishName}`]),
  );
  const items: SearchItem[] = [];

  // Every app feature is findable by name, description or everyday synonym
  // ("namaz", "kaaba", "beads") — the sidebar stays short, search finds the rest.
  for (const d of NAV_DESTINATIONS) {
    for (const f of d.items) {
      items.push({
        type: "feature",
        // English stays searchable whatever the interface language is.
        text: `${t(f.label)} ${t(f.note)} ${t(d.label)} ${EN[f.label]} ${EN[f.note]} ${EN[d.label]} ${FEATURE_KEYWORDS[f.href] ?? ""}`,
        title: t(f.label),
        sub: tf("search.inGroup", { note: t(f.note), group: t(d.label) }),
        ref: t(d.label),
        href: f.href,
      });
    }
  }

  for (const s of surahs) {
    items.push({
      type: "surah",
      text: `${s.transliteration} ${s.englishName} surah ${s.number}`,
      title: s.transliteration,
      ar: s.name,
      sub: tf("search.ayahsCount", { name: s.englishName, n: s.ayahCount }),
      ref: tf("ui.surahN", { n: s.number }),
      href: `/surah/${s.number}`,
    });
  }

  const [arabic, english, names, adhkar] = await Promise.all([
    fetch("/api/v1/search/corpus")
      .then((r) =>
        r.ok ? (r.json() as Promise<{ verses: { s: number; a: number; t: string }[] }>) : null,
      )
      .catch(() => null),
    fetch(ENGLISH_URL)
      .then((r) =>
        r.ok
          ? (r.json() as Promise<{ quran: { chapter: number; verse: number; text: string }[] }>)
          : null,
      )
      .catch(() => null),
    fetch("/api/v1/names")
      .then((r) => (r.ok ? (r.json() as Promise<{ names: NameDTO[] }>) : null))
      .catch(() => null),
    fetch("/api/v1/adhkar")
      .then((r) => (r.ok ? (r.json() as Promise<{ dhikr: DhikrDTO[] }>) : null))
      .catch(() => null),
  ]);

  for (const v of arabic?.verses ?? []) {
    items.push({
      type: "ayah",
      source: "ar",
      text: v.t,
      title: "",
      ar: v.t,
      ref: `${labelFor.get(v.s) ?? tf("ui.surahN", { n: v.s })} ${v.s}:${v.a}`,
      href: `/surah/${v.s}#${v.s}:${v.a}`,
    });
  }
  for (const v of english?.quran ?? []) {
    items.push({
      type: "ayah",
      source: "en",
      text: v.text,
      title: v.text,
      ref: `${labelFor.get(v.chapter) ?? tf("ui.surahN", { n: v.chapter })} ${v.chapter}:${v.verse}`,
      href: `/surah/${v.chapter}#${v.chapter}:${v.verse}`,
    });
  }
  for (const n of names?.names ?? []) {
    items.push({
      type: "name",
      text: `${n.transliteration} ${n.meaning} ${n.description}`,
      title: n.transliteration,
      ar: n.arabic,
      sub: n.meaning,
      ref: tf("search.nameRef", { n: n.number }),
      href: "/names",
    });
  }
  for (const d of adhkar?.dhikr ?? []) {
    const when = d.occasions.map((o) => t(`occ.${o}` as MessageKey)).join(" · ");
    items.push({
      type: "adhkar",
      text: `${d.translation} ${d.transliteration}`,
      title: d.translation,
      ar: d.arabic,
      tr: d.transliteration,
      sub: [when, d.reference].filter(Boolean).join(" · ") || t("search.adhkar"),
      ref: when || t("search.adhkar"),
      href: "/adhkar",
    });
  }

  return items;
}

function highlight(text: string, q: string): React.ReactNode {
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark style={{ background: N.goldSoft, color: N.goldHi, borderRadius: 3, padding: "0 2px" }}>
        {text.slice(at, at + q.length)}
      </mark>
      {text.slice(at + q.length)}
    </>
  );
}

/** Results render a page at a time; the count always reports every match. */
const PAGE = 60;

export function SearchView({ surahs }: { surahs: SurahRef[] }) {
  const tx = useT();
  const { tf, num, locale } = useIntl();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | ResultType>("all");
  const [results, setResults] = useState<(SearchItem & { score: number })[]>([]);
  const [indexReady, setIndexReady] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [history, setHistory] = useState<string[]>([]);
  const indexRef = useRef<SearchItem[] | null>(null);
  const queryRef = useRef("");
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setHistory(readHistory());
    // Seed from a ?q= deep link (or a search submitted from the top bar) so the
    // query survives navigation and refreshes. Read on the client to keep the
    // page statically rendered (no useSearchParams Suspense bailout).
    const urlQuery = new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
    if (urlQuery.length >= 2) {
      setQuery(urlQuery);
      queryRef.current = urlQuery;
    }
    let stale = false;
    void buildIndex(surahs, tx, tf).then((items) => {
      if (stale) return;
      indexRef.current = items;
      setIndexReady(true);
      // If the user already typed (or arrived with ?q=) before the index
      // finished, search now.
      const pending = queryRef.current.trim();
      if (pending.length >= 2) setResults(searchText(items, pending, Infinity));
    });
    return () => {
      stale = true;
    };
    // Rebuilt when the language changes; `tx` and `tf` are new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surahs, locale]);

  const q = query.trim();

  function run(value: string) {
    setQuery(value);
    queryRef.current = value;
    setFilter("all");
    setShown(PAGE);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      const index = indexRef.current;
      setResults(index && value.trim().length >= 2 ? searchText(index, value, Infinity) : []);
    }, 140);
  }

  function remember(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 2) return;
    const next = [trimmed, ...history.filter((h) => h !== trimmed)].slice(0, MAX_HISTORY);
    setHistory(next);
    writeHistory(next);
  }

  function clearHistory() {
    setHistory([]);
    clearStoredHistory();
  }

  // Count by filter key (surahs fold into "ayah"/Quran).
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: results.length };
    for (const r of results) {
      const k = r.type === "surah" ? "ayah" : r.type;
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [results]);

  // "2:255", "yasin", "juz 30", "page 3" — places, not words. The reader's Go-to
  // parser understands them; offer the jump above the text matches, unless the
  // matches already include that surah.
  const jump = useMemo(() => {
    if (q.length < 2) return null;
    const target = parseGoTo(q, surahs);
    if (!target) return null;
    if (target.kind === "surah" && results.some((r) => r.href === `/surah/${target.sura}`)) {
      return null;
    }
    const name = surahs.find((s) => s.number === target.sura)?.transliteration ?? "";
    switch (target.kind) {
      case "ayah":
        return {
          label: `${name} ${target.sura}:${target.aya}`,
          href: `/surah/${target.sura}#${target.sura}:${target.aya}`,
        };
      case "surah":
        return {
          label: tf("search.surahJump", { n: target.sura ?? 0, name }),
          href: `/surah/${target.sura}`,
        };
      case "juz":
        return { label: tf("search.juzN", { n: target.n ?? 0 }), href: `/juz/${target.n}` };
      case "page":
        return { label: tf("search.pageN", { n: target.n ?? 0 }), href: `/page/${target.n}` };
      default:
        return {
          label: tf("search.hizbN", {
            n: target.n ?? 0,
            ref: `${name} ${target.sura}:${target.aya}`,
          }),
          href: `/surah/${target.sura}#${target.sura}:${target.aya}`,
        };
    }
  }, [q, surahs, results, tf]);

  const filtered =
    filter === "all"
      ? results
      : results.filter((r) => r.type === filter || (filter === "ayah" && r.type === "surah"));

  const card = {
    background: N.card,
    border: `1px solid ${N.border}`,
    borderRadius: 16,
  } as const;
  const chip = {
    ...card,
    padding: "10px 17px",
    color: N.fg,
    fontFamily: N.ui,
    fontSize: 14,
    cursor: "pointer",
  } as const;
  const sectionLabel = {
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase" as const,
    color: N.faint,
    fontWeight: 700,
    fontFamily: N.ui,
  };

  return (
    <div>
      {/* Search field */}
      <div
        className="noor-field"
        style={{
          ...card,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "0 18px",
          height: 56,
          marginBottom: 16,
        }}
      >
        <Icon name="search" size={22} color={N.muted} />
        <input
          type="search"
          placeholder={tx("search.placeholder")}
          value={query}
          onChange={(e) => run(e.target.value)}
          onBlur={() => remember(query)}
          autoFocus
          aria-label={tx("nav.search")}
          style={{
            flex: 1,
            minWidth: 0,
            background: "none",
            border: "none",
            outline: "none",
            color: N.fg,
            fontFamily: N.ui,
            fontSize: 17,
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => run("")}
            aria-label={tx("search.clear")}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              display: "flex",
              // An 18px icon alone was an 18px target (WCAG 2.5.8 asks 24).
              padding: 7,
              margin: -7,
            }}
          >
            <Icon name="close" size={18} color={N.faint} />
          </button>
        )}
      </div>

      {/* Type filters */}
      {q.length >= 2 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
          {FILTERS.map((f) => {
            const count = counts[f.key] ?? 0;
            if (f.key !== "all" && !count) return null;
            const on = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setFilter(f.key);
                  setShown(PAGE);
                }}
                style={{
                  padding: "7px 14px",
                  borderRadius: 999,
                  border: `1px solid ${on ? N.gold : N.border}`,
                  background: on ? N.goldSoft : N.card,
                  color: on ? N.gold : N.muted,
                  fontSize: 13,
                  fontWeight: on ? 700 : 500,
                  cursor: "pointer",
                  fontFamily: N.ui,
                }}
              >
                {tx(f.label)} <span style={{ opacity: 0.7 }}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {q.length < 2 ? (
        /* ── Empty state (shown immediately; index loads in the background) ── */
        <div>
          {history.length > 0 && (
            <div style={{ marginBottom: 26 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 12,
                }}
              >
                <span style={sectionLabel}>{tx("search.recent")}</span>
                <button
                  type="button"
                  onClick={clearHistory}
                  style={{
                    background: "none",
                    border: "none",
                    color: N.faint,
                    fontFamily: N.ui,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  {tx("ui.clear")}
                </button>
              </div>
              <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
                {history.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => run(h)}
                    style={{ ...chip, display: "inline-flex", alignItems: "center", gap: 8 }}
                  >
                    <Icon name="repeat" size={14} color={N.faint} /> {h}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ ...sectionLabel, marginBottom: 12 }}>{tx("search.tryTopic")}</div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginBottom: 28 }}>
            {TOPICS.map((t) => (
              <button key={t} type="button" onClick={() => run(t)} style={chip}>
                {t}
              </button>
            ))}
          </div>

          <div style={{ ...sectionLabel, marginBottom: 12 }}>{tx("search.across")}</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
              gap: 12,
            }}
          >
            {SOURCES.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                style={{
                  ...card,
                  padding: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  textDecoration: "none",
                }}
              >
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 11,
                    background: N.goldSoft,
                    border: `1px solid ${N.gold}`,
                    display: "grid",
                    placeItems: "center",
                    color: N.gold,
                  }}
                >
                  <Icon name={s.icon} size={19} color={N.gold} />
                </span>
                <span style={{ fontSize: 14.5, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
                  {tx(s.label)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        /* ── Results ── */
        <div>
          <div style={{ fontSize: 13.5, color: N.muted, marginBottom: 14, fontFamily: N.ui }}>
            {!indexReady ? (
              "Searching…"
            ) : jump && filtered.length === 0 ? null : (
              <>
                <span style={{ color: N.fg, fontWeight: 700 }}>{num(filtered.length)}</span>{" "}
                {tx("search.resultsFor")} “<span style={{ color: N.gold }}>{q}</span>”
              </>
            )}
          </div>

          {jump && (
            <Link
              href={jump.href}
              onClick={() => remember(q)}
              style={{
                ...card,
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "14px 18px",
                marginBottom: 11,
                borderColor: N.gold,
                textDecoration: "none",
              }}
            >
              <Icon name="book" size={18} color={N.gold} />
              <span style={{ fontSize: 15, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
                {tf("search.goTo", { label: jump.label })}
              </span>
            </Link>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            {filtered.slice(0, shown).map((r, i) => {
              const m = TYPE_META[r.type];
              return (
                <Link
                  key={`${r.type}:${r.ref}:${r.source ?? ""}:${i}`}
                  href={r.href}
                  onClick={() => remember(q)}
                  style={{
                    ...card,
                    padding: "16px 18px",
                    textDecoration: "none",
                    display: "block",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      marginBottom: 10,
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 7,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: m.color,
                        background: `color-mix(in srgb, ${m.color} 14%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${m.color} 40%, transparent)`,
                        borderRadius: 999,
                        padding: "3px 10px",
                        fontFamily: N.ui,
                      }}
                    >
                      <Icon name={m.icon} size={13} color={m.color} /> {tx(m.label)}
                    </span>
                    <span
                      style={{
                        fontSize: 12.5,
                        color: N.gold,
                        fontWeight: 600,
                        flexShrink: 0,
                        fontFamily: N.ui,
                      }}
                    >
                      {r.ref}
                    </span>
                  </div>

                  {r.ar && (
                    <div
                      className={r.type === "ayah" ? "noor-quran" : "noor-ar"}
                      style={{
                        fontSize: r.type === "name" ? 26 : 21,
                        lineHeight: 1.9,
                        textAlign: "right",
                        color: N.fg,
                        marginBottom: r.type === "name" ? 4 : 10,
                      }}
                    >
                      {r.ar}
                    </div>
                  )}
                  {r.title && (
                    <div
                      style={{
                        fontSize: 15,
                        lineHeight: 1.6,
                        color: r.type === "name" ? N.gold : N.muted,
                        fontWeight: r.type === "name" ? 700 : 400,
                        fontFamily: N.ui,
                      }}
                    >
                      {highlight(r.title, q)}
                    </div>
                  )}
                  {r.tr && (
                    <div
                      style={{
                        fontSize: 13,
                        fontStyle: "italic",
                        color: N.faint,
                        marginTop: 4,
                        fontFamily: N.ui,
                      }}
                    >
                      {r.tr}
                    </div>
                  )}
                  {r.sub && (
                    <div style={{ fontSize: 12.5, color: N.faint, marginTop: 6, fontFamily: N.ui }}>
                      {highlight(r.sub, q)}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>

          {filtered.length > shown && (
            <button
              type="button"
              className="nf-btn"
              style={{ marginTop: 14, width: "100%" }}
              onClick={() => setShown((n) => n + PAGE)}
            >
              {tf("search.showMore", { n: filtered.length - shown })}
            </button>
          )}

          {indexReady && filtered.length === 0 && !jump && (
            <div style={{ textAlign: "center", padding: "50px 20px" }}>
              <div
                style={{
                  display: "inline-grid",
                  placeItems: "center",
                  marginBottom: 14,
                  opacity: 0.5,
                }}
              >
                <Khatam size={54} color={N.goldDim} sw={1.2} />
              </div>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6, fontFamily: N.ui }}>
                {tx("search.nothing")}
              </div>
              <div style={{ fontSize: 14, color: N.muted, fontFamily: N.ui }}>
                {tx("search.hint")}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
