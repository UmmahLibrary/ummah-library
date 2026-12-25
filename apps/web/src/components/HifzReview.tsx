"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { type ReviewRating, reviewByRating } from "@ummahlibrary/core";
import { N, Khatam, Icon, STATUS_HUES, readableHue } from "@ummahlibrary/ui";
import { type HifzRecord, allRecords, dueRecords, setCard } from "../lib/hifz-store";
import { touchStreak } from "../lib/hifz-streak";
import { recordReview } from "../lib/hifz-review-log-store";
import { useIntl, useT } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

interface SurahArabic {
  ayahs: { aya: number; text: string }[];
}

const arabicCache = new Map<number, Promise<Map<number, string>>>();
function loadSurahArabic(surah: number): Promise<Map<number, string>> {
  let pending = arabicCache.get(surah);
  if (!pending) {
    pending = fetch(`/api/v1/surahs/${surah}`)
      .then((r) => (r.ok ? (r.json() as Promise<SurahArabic>) : { ayahs: [] }))
      .then((d) => new Map(d.ayahs.map((a) => [a.aya, a.text])));
    arabicCache.set(surah, pending);
  }
  return pending;
}

const RATINGS: { rating: ReviewRating; label: MessageKey; color: string }[] = [
  { rating: "again", label: "hifz.again", color: readableHue(STATUS_HUES.alert) },
  { rating: "hard", label: "hifz.hard", color: N.muted },
  { rating: "good", label: "hifz.good", color: N.gold },
  { rating: "easy", label: "hifz.easy", color: readableHue(STATUS_HUES.good) },
];

export function HifzReview({
  surahNames,
}: {
  surahNames: Record<number, { transliteration: string; name: string }>;
}) {
  const t = useT();
  const { tf } = useIntl();
  const [ready, setReady] = useState(false);
  const [total, setTotal] = useState(0);
  // Days until the soonest card is due, for "nothing due yet" (null = none tracked).
  const [nextInDays, setNextInDays] = useState<number | null>(null);
  const [queue, setQueue] = useState<HifzRecord[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [arabic, setArabic] = useState<string | null>(null);
  const streakTouched = useRef(false);
  // Keyboard/screen-reader flow: the Reveal button disappears on reveal and the
  // rating buttons on grading, so focus is moved on deliberately (only after
  // the reader has acted — never on first load).
  const acted = useRef(false);
  const revealBtn = useRef<HTMLButtonElement>(null);
  const ayahText = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!acted.current) return;
    if (revealed) ayahText.current?.focus();
    else revealBtn.current?.focus();
  }, [revealed, index]);

  useEffect(() => {
    const all = allRecords();
    const now = new Date();
    const due = dueRecords(now);
    setTotal(all.length);
    const soonest = Math.min(...all.map((r) => new Date(r.card.due).getTime()));
    setNextInDays(
      Number.isFinite(soonest)
        ? Math.max(1, Math.ceil((soonest - now.getTime()) / 86400000))
        : null,
    );
    setQueue(due);
    setReady(true);
  }, []);

  const current = queue[index];

  useEffect(() => {
    if (!current) return;
    setArabic(null);
    setRevealed(false);
    let active = true;
    void loadSurahArabic(current.ref.sura).then((m) => {
      if (active) setArabic(m.get(current.ref.aya) ?? "");
    });
    return () => {
      active = false;
    };
  }, [current]);

  function rate(rating: ReviewRating) {
    if (!current) return;
    acted.current = true;
    setCard(current.ref, reviewByRating(current.card, rating, new Date()));
    recordReview(); // every rating counts toward today's heatmap cell
    if (!streakTouched.current) {
      touchStreak();
      streakTouched.current = true;
    }
    setIndex((i) => i + 1);
  }

  if (!ready) return null;

  const surahMeta = current ? surahNames[current.ref.sura] : null;
  const progress = queue.length > 0 ? index / queue.length : 1;

  // ── Empty: nothing tracked ──────────────────────────────────────────
  if (total === 0) {
    return (
      <div style={{ textAlign: "center", padding: "56px 20px 32px" }}>
        <div
          style={{ display: "inline-grid", placeItems: "center", marginBottom: 18, opacity: 0.45 }}
        >
          <Khatam size={72} color={N.goldDim} sw={1.2} />
        </div>
        <div
          style={{ fontSize: 20, fontWeight: 800, color: N.fg, marginBottom: 10, fontFamily: N.ui }}
        >
          {t("hifz.nothing")}
        </div>
        <div
          style={{
            fontSize: 14.5,
            color: N.muted,
            maxWidth: 400,
            margin: "0 auto",
            lineHeight: 1.65,
            fontFamily: N.ui,
          }}
        >
          {t("hifz.openA")}{" "}
          <Link href="/" style={{ color: N.gold, fontWeight: 600 }}>
            {t("hifz.surah")}
          </Link>{" "}
          {t("hifz.andTap")} <strong style={{ color: N.gold }}>{t("hifz.addPlus")}</strong>{" "}
          {t("hifz.onAyah")}
        </div>
      </div>
    );
  }

  // ── Done: all due cards reviewed ────────────────────────────────────
  if (!current) {
    return (
      <div style={{ textAlign: "center", padding: "48px 20px 32px" }}>
        <div style={{ fontSize: 40, marginBottom: 14 }}>🎉</div>
        <div
          style={{ fontSize: 20, fontWeight: 800, color: N.fg, marginBottom: 8, fontFamily: N.ui }}
        >
          {t("hifz.caughtUp")}
        </div>
        <div style={{ fontSize: 14.5, color: N.muted, marginBottom: 28, fontFamily: N.ui }}>
          {queue.length === 0 && nextInDays !== null
            ? // Arrived with nothing due: "0 āyāt reviewed" said nothing useful.
              nextInDays === 1
              ? tf("salah.tomorrowReviews", { total })
              : tf("hifz.nextIn", { days: nextInDays, total })
            : tf("hifz.reviewed", { n: queue.length, total })}
        </div>
        <Link
          href="/hifz"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "11px 20px",
            borderRadius: 11,
            background: N.goldSoft,
            border: `1px solid ${N.gold}`,
            color: N.gold,
            fontFamily: N.ui,
            fontWeight: 700,
            fontSize: 14.5,
            textDecoration: "none",
          }}
        >
          <Icon name="arrowL" size={16} /> {t("hifz.back")}
        </Link>
      </div>
    );
  }

  // ── Active review card ──────────────────────────────────────────────
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Progress bar */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, height: 4, borderRadius: 2, background: N.border }}>
          <div
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: "100%",
              borderRadius: 2,
              background: N.gold,
              transition: "width 0.3s ease",
            }}
          />
        </div>
        <span style={{ fontSize: 12.5, color: N.faint, fontFamily: N.ui, whiteSpace: "nowrap" }}>
          {index} / {queue.length}
        </span>
      </div>

      {/* Card */}
      <div
        style={{
          background: `linear-gradient(160deg, ${N.cardHi}, ${N.card})`,
          border: `1px solid ${N.border}`,
          borderRadius: 20,
          padding: "28px 24px",
          textAlign: "center",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Decorative star */}
        <div
          style={{
            position: "absolute",
            right: -20,
            top: -20,
            opacity: 0.06,
            pointerEvents: "none",
          }}
        >
          <Khatam size={140} color={N.gold} sw={1} />
        </div>

        {/* Surah reference */}
        <div
          style={{
            fontSize: 12.5,
            color: N.faint,
            letterSpacing: 0.8,
            fontFamily: N.ui,
            marginBottom: 6,
          }}
        >
          {surahMeta?.transliteration ?? `Surah ${current.ref.sura}`} ·{" "}
          {tf("hifz.ayahN", { n: current.ref.aya })}
        </div>
        {surahMeta && (
          <div
            className="arabic"
            lang="ar"
            dir="rtl"
            style={{ fontSize: 18, color: N.goldDim, marginBottom: 18 }}
          >
            {surahMeta.name}
          </div>
        )}

        {revealed ? (
          <p
            ref={ayahText}
            tabIndex={-1}
            className="arabic"
            lang="ar"
            dir="rtl"
            style={{
              outline: "none",
              fontSize: "clamp(26px, 5vw, 38px)",
              lineHeight: 2,
              color: N.fg,
              margin: 0,
              direction: "rtl",
            }}
          >
            {arabic === null ? "…" : arabic}
          </p>
        ) : (
          <button
            ref={revealBtn}
            type="button"
            onClick={() => {
              acted.current = true;
              setRevealed(true);
            }}
            style={{
              margin: "16px auto",
              padding: "13px 32px",
              borderRadius: 12,
              border: `1px solid ${N.border}`,
              background: N.card,
              color: N.muted,
              fontFamily: N.ui,
              fontSize: 15,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Icon name="book" size={16} color={N.muted} /> {t("hifz.reveal")}
          </button>
        )}
      </div>

      {/* Rating buttons */}
      {revealed && (
        <div
          role="group"
          aria-label={t("hifz.howWell")}
          style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}
        >
          {RATINGS.map(({ rating, label, color }) => (
            <button
              key={rating}
              type="button"
              onClick={() => rate(rating)}
              style={{
                padding: "12px 8px",
                borderRadius: 12,
                border: `1px solid ${color}`,
                background: `color-mix(in srgb, ${color} 12%, transparent)`,
                color,
                fontFamily: N.ui,
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
