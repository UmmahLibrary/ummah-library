"use client";

import { type CSSProperties, useEffect, useState } from "react";
import {
  type BadgeStats,
  computeStreak,
  evaluateBadges,
  longestStreak,
  newlyUnlocked,
  prayerStreak,
  totalSavedAyahs,
  unlockedIds,
} from "@ummahlibrary/core";
import { N, Khatam } from "@ummahlibrary/ui";
import { ASMA_EVENT, countLearned } from "../lib/asma-store";
import { HIFZ_EVENT, allRecords, surahProgressMap } from "../lib/hifz-store";
import { getStreak } from "../lib/hifz-streak";
import { useShowStreaks } from "../lib/use-show-streaks";
import { readComfort } from "../lib/comfort-store";
import { PRAYER_TRACKER_EVENT, readPrayerLog, today } from "../lib/prayer-tracker";
import { READING_EVENT, readReadingState } from "../lib/reading-goals";
import { COLLECTIONS_EVENT, readCollections } from "../lib/collections";
import { BADGES_EVENT, acknowledge, readAcknowledged } from "../lib/achievements";
import { useIntl, useT } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

/** Underlying keys a badge/stat is derived from — re-run the stats+unlock pass
 * when any of them change live (e.g. a sync-applied change to another device's
 * hifz progress), not just on mount. */
const STATS_REFRESH_EVENTS = [
  HIFZ_EVENT,
  ASMA_EVENT,
  PRAYER_TRACKER_EVENT,
  READING_EVENT,
  COLLECTIONS_EVENT,
  BADGES_EVENT,
];

interface Stats {
  hifzStreak: number;
  memorized: number;
  surahsStarted: number;
  prayerStreak: number;
  names: number;
  saved: number;
  bestStreak: number;
}

const ZERO: Stats = {
  hifzStreak: 0,
  memorized: 0,
  surahsStarted: 0,
  prayerStreak: 0,
  names: 0,
  saved: 0,
  bestStreak: 0,
};

const toBadgeStats = (s: Stats): BadgeStats => ({
  memorized: s.memorized,
  surahsStarted: s.surahsStarted,
  prayerStreak: s.prayerStreak,
  bestStreak: s.bestStreak,
  namesLearned: s.names,
  savedVerses: s.saved,
});

/** Badges that count days in a row — hidden unless streaks are switched on. */
const STREAK_METRICS: ReadonlySet<string> = new Set(["bestStreak", "prayerStreak"]);

const toastStyle: CSSProperties = {
  position: "fixed",
  left: "50%",
  bottom: 24,
  transform: "translateX(-50%)",
  background: N.goldGrad,
  color: N.ink,
  fontWeight: 800,
  fontSize: 14,
  padding: "12px 20px",
  borderRadius: 999,
  boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
  zIndex: 50,
  fontFamily: N.ui,
};

/**
 * "Your journey" — a progress dashboard built entirely from the local-first data
 * the app already keeps (Hifz, prayer log, reading log, names learned,
 * collections). No account — honest for a local-first app (ADR 0006), and a
 * match for the mobile Profile screen.
 */
export function ProfileView() {
  const tx = useT();
  const { tf } = useIntl();
  const [s, setS] = useState<Stats>(ZERO);
  // Kept as data and worded at render, so it follows the interface language.
  const [toast, setToast] = useState<{ id?: string; n: number } | null>(null);
  const showStreaks = useShowStreaks();

  useEffect(() => {
    function refresh() {
      const t = today();
      const hifzStreak = getStreak().count;
      void Promise.all([
        readReadingState(),
        readCollections(),
        readPrayerLog(),
        readAcknowledged(),
      ]).then(([reading, collections, log, ack]) => {
        const prayer = prayerStreak(log, t);
        const next: Stats = {
          hifzStreak,
          memorized: allRecords().length,
          surahsStarted: surahProgressMap(allRecords(), new Date()).size,
          prayerStreak: prayer,
          names: countLearned(),
          saved: totalSavedAyahs(collections),
          bestStreak: Math.max(
            hifzStreak,
            prayer,
            longestStreak(log),
            computeStreak(reading.activeDates, t),
          ),
        };
        setS(next);

        const bs = toBadgeStats(next);
        // No "streak unlocked" toast for someone who turned streaks off.
        const streaksOn = readComfort().showStreaks;
        const fresh = newlyUnlocked(bs, ack).filter(
          (b) => streaksOn || !STREAK_METRICS.has(b.metric),
        );
        if (fresh.length > 0) {
          const first = fresh[0];
          setToast({ id: fresh.length === 1 ? first?.id : undefined, n: fresh.length });
          void acknowledge(unlockedIds(bs));
        }
      });
    }
    refresh();
    for (const event of STATS_REFRESH_EVENTS) window.addEventListener(event, refresh);
    return () => {
      for (const event of STATS_REFRESH_EVENTS) window.removeEventListener(event, refresh);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Streak counts and streak badges are opt-in (ADR 0041).
  const badgeProgress = evaluateBadges(toBadgeStats(s)).filter(
    (b) => showStreaks || !STREAK_METRICS.has(b.badge.metric),
  );
  const earned = badgeProgress.filter((b) => b.unlocked).length;

  const statCards: [string, string][] = [
    ...(showStreaks ? ([[String(s.hifzStreak), "Hifz streak"]] as [string, string][]) : []),
    [String(s.memorized), s.memorized === 1 ? tx("profile.ayahOne") : tx("profile.ayahMany")],
    [
      String(s.surahsStarted),
      s.surahsStarted === 1 ? tx("profile.surahOne") : tx("profile.surahMany"),
    ],
    ...(showStreaks ? ([[String(s.prayerStreak), "Prayer streak"]] as [string, string][]) : []),
    [`${s.names}/99`, tx("profile.namesLearned")],
    [String(s.saved), tx("profile.savedVerses")],
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* Identity hero */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          background: `linear-gradient(135deg, ${N.cardHi}, ${N.card})`,
          border: `1px solid ${N.border}`,
          borderRadius: 16,
          padding: 22,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden="true"
          style={{ position: "absolute", right: -34, bottom: -40, pointerEvents: "none" }}
        >
          <Khatam size={150} color={N.gold} sw={1.1} opacity={0.08} />
        </div>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            background: N.goldGrad,
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          <Khatam size={34} color={N.ink} sw={2} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 21,
              fontWeight: 800,
              letterSpacing: -0.5,
              color: N.fg,
              fontFamily: N.ui,
            }}
          >
            {tx("profile.journey")}
          </div>
          <div style={{ fontSize: 13.5, color: N.muted, marginTop: 3, fontFamily: N.ui }}>
            {tx("profile.local")}
          </div>
        </div>
      </div>

      {/* Stat grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
        }}
      >
        {statCards.map(([v, l]) => (
          <div
            key={l}
            style={{
              background: N.card,
              border: `1px solid ${N.border}`,
              borderRadius: 14,
              padding: "16px 18px",
            }}
          >
            <div
              style={{
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: -0.5,
                color: N.gold,
                fontFamily: N.ui,
              }}
            >
              {v}
            </div>
            <div style={{ fontSize: 12.5, color: N.faint, marginTop: 4, fontFamily: N.ui }}>
              {l}
            </div>
          </div>
        ))}
      </div>

      {/* Achievements */}
      <div>
        <div
          style={{
            fontSize: 12,
            letterSpacing: 1.2,
            textTransform: "uppercase",
            color: N.faint,
            fontWeight: 700,
            marginBottom: 12,
            fontFamily: N.ui,
          }}
        >
          {tx("profile.achievements")} {earned}/{badgeProgress.length}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 12,
          }}
        >
          {badgeProgress.map(({ badge, unlocked }) => (
            <div
              key={badge.id}
              title={tx(`ach.${badge.id}.desc` as MessageKey)}
              style={{
                background: N.card,
                border: `1px solid ${N.border}`,
                borderRadius: 14,
                padding: "18px 10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 9,
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  display: "grid",
                  placeItems: "center",
                  fontSize: 22,
                  background: unlocked ? N.goldSoft : "transparent",
                  border: `1px solid ${unlocked ? N.gold : N.border}`,
                  // Dim only the decorative glyph, never the card: a card-wide
                  // opacity blended the "Locked" caption to 2.32:1.
                  opacity: unlocked ? 1 : 0.55,
                }}
              >
                {badge.glyph}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: N.fg,
                  textAlign: "center",
                  fontFamily: N.ui,
                }}
              >
                {tx(`ach.${badge.id}.title` as MessageKey)}
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: unlocked ? N.gold : N.muted,
                  fontFamily: N.ui,
                }}
              >
                {unlocked ? tx("profile.unlocked") : tx("profile.locked")}
              </div>
            </div>
          ))}
        </div>
      </div>

      {toast && (
        <div role="status" style={toastStyle}>
          {toast.id
            ? tf("profile.unlockedOne", { name: tx(`ach.${toast.id}.title` as MessageKey) })
            : tf("profile.unlockedMany", { n: toast.n })}
        </div>
      )}
    </div>
  );
}
