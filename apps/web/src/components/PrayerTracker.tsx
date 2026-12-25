"use client";

import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import {
  OBLIGATORY_PRAYERS,
  type HaidLog,
  type PrayerStatus,
  type PrayerTrackerLog,
  isDatePaused,
  longestPrayerStreakWithPause,
  onTimeRate,
  prayedCount,
  prayerStreakWithPause,
  recentDays,
  statusFor,
} from "@ummahlibrary/core";
import { Icon, N } from "@ummahlibrary/ui";
import { useT, useIntl } from "../i18n/I18nProvider";
import { dateTag } from "../i18n/format";
import type { MessageKey } from "../i18n/messages";
import { PRAYER_TRACKER_EVENT, cyclePrayer, readPrayerLog, today } from "../lib/prayer-tracker";
import { HAID_EVENT, readHaid } from "../lib/haid";
import { useShowStreaks } from "../lib/use-show-streaks";

// A warm bronze for "late", distinct from the gold used for "on time".
const LATE = "#C98A57";

const statusColor = (s: PrayerStatus): string =>
  s === "ontime" ? N.gold : s === "late" ? LATE : N.border;
const statusLabel = (s: PrayerStatus): MessageKey =>
  s === "ontime" ? "track.ontime" : s === "late" ? "track.late" : "track.notYet";

const card: CSSProperties = {
  background: N.card,
  border: `1px solid ${N.border}`,
  borderRadius: 16,
};
const sectionLabel: CSSProperties = {
  fontSize: 12,
  letterSpacing: 1,
  textTransform: "uppercase",
  color: N.faint,
  fontWeight: 700,
};

function weekdayInitial(date: string, tag: string | undefined): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(tag, { weekday: "narrow" });
}

/** "Wed, Nov 18" — the grid's column heads are single letters (T, S twice). */
function dayName(date: string, tag: string | undefined): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(tag, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function PrayerTracker() {
  const t = useT();
  const { tf, locale } = useIntl();
  const tag = dateTag(locale);
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<PrayerTrackerLog>({});
  const [haid, setHaid] = useState<HaidLog>([]);
  const [todayStr, setTodayStr] = useState("");
  const showStreaks = useShowStreaks();

  useEffect(() => {
    setTodayStr(today());
    const refresh = () => {
      void readPrayerLog().then(setLog);
      void readHaid().then(setHaid);
    };
    refresh();
    setReady(true);
    window.addEventListener(PRAYER_TRACKER_EVENT, refresh);
    window.addEventListener(HAID_EVENT, refresh);
    return () => {
      window.removeEventListener(PRAYER_TRACKER_EVENT, refresh);
      window.removeEventListener(HAID_EVENT, refresh);
    };
  }, []);

  if (!ready) return null;

  const todayLog = log[todayStr];
  const days = recentDays(log, todayStr, 7);

  // Streak counts are opt-in (ADR 0041) — and never with a fire emoji.
  const stats: [string, string][] = [
    [`${prayedCount(todayLog)}/5`, t("stat.prayedToday")],
    ...(showStreaks
      ? ([[`${prayerStreakWithPause(log, haid, todayStr)}`, t("track.daysRow")]] as [
          string,
          string,
        ][])
      : []),
    [`${onTimeRate(log, todayStr)}%`, t("stat.onTime30")],
    ...(showStreaks
      ? ([[`${longestPrayerStreakWithPause(log, haid)}`, "Best streak"]] as [string, string][])
      : []),
  ];

  return (
    <>
      {/* Stats */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
          marginBottom: 18,
        }}
      >
        {stats.map(([value, label]) => (
          <div key={label} style={{ ...card, padding: "18px 20px" }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: N.gold, letterSpacing: -0.5 }}>
              {value}
            </div>
            <div style={{ fontSize: 12.5, color: N.faint, marginTop: 3 }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Today — tap to log */}
      <div style={{ ...card, padding: 24, marginBottom: 18 }}>
        <div style={{ ...sectionLabel, marginBottom: 16 }}>{t("track.today")}</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(56px, 1fr))",
            gap: 8,
          }}
        >
          {OBLIGATORY_PRAYERS.map((p) => {
            const st = statusFor(todayLog, p);
            const lit = st !== "none";
            return (
              <button
                key={p}
                type="button"
                onClick={() => void cyclePrayer(todayStr, p).then(setLog)}
                style={{
                  padding: "16px 6px",
                  borderRadius: 13,
                  border: `1px solid ${lit ? statusColor(st) : N.border}`,
                  background: lit ? N.goldSoft : "transparent",
                  cursor: "pointer",
                  fontFamily: N.ui,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    display: "grid",
                    placeItems: "center",
                    background: st === "ontime" ? N.goldGrad : "transparent",
                    border: st === "ontime" ? "none" : `1.5px solid ${statusColor(st)}`,
                  }}
                >
                  {st === "ontime" ? (
                    <Icon name="check" size={18} color={N.ink} />
                  ) : st === "late" ? (
                    <Icon name="check" size={16} color={LATE} />
                  ) : (
                    <span
                      style={{ width: 8, height: 8, borderRadius: 4, background: N.border }}
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: N.fg }}>
                  {t(`prayer.${p}`)}
                </span>
                <span style={{ fontSize: 11, color: lit ? N.gold : N.faint, fontWeight: 600 }}>
                  {t(statusLabel(st))}
                </span>
                <span className="sr-only"> {t("track.tapChange")}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Last 7 days */}
      <div style={{ ...card, padding: 24 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <div style={sectionLabel}>{t("track.last7")}</div>
          <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: N.faint }}>
            <Legend swatch={{ background: N.gold }}>{t("track.ontime")}</Legend>
            <Legend swatch={{ background: LATE }}>{t("track.late")}</Legend>
            <Legend swatch={{ border: `1px solid ${N.border}` }}>{t("ui.missed")}</Legend>
            <Legend swatch={{ border: `1px dashed ${N.muted}` }}>{t("goals.paused")}</Legend>
          </div>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "auto repeat(7, minmax(0, 1fr))",
            gap: "clamp(4px, 1.8vw, 8px)",
            alignItems: "center",
          }}
        >
          <div />
          {days.map((d) => (
            <div
              key={d.date}
              style={{ textAlign: "center", fontSize: 11.5, color: N.faint, fontWeight: 700 }}
            >
              {weekdayInitial(d.date, tag)}
            </div>
          ))}
          {OBLIGATORY_PRAYERS.map((p, pi) => (
            <FragmentRow key={p}>
              <div style={{ fontSize: 12.5, color: N.muted, fontWeight: 600, paddingRight: 8 }}>
                {t(`prayer.${p}`)}
              </div>
              {days.map((d) => {
                const st = d.statuses[pi] ?? "none";
                const dayPaused = isDatePaused(haid, d.date);
                return (
                  <button
                    key={d.date}
                    type="button"
                    disabled={dayPaused}
                    onClick={() => void cyclePrayer(d.date, p).then(setLog)}
                    aria-label={tf("track.cellChange", {
                      prayer: t(`prayer.${p}`),
                      day: dayName(d.date, tag),
                      state: dayPaused ? t("goals.paused") : t(statusLabel(st)),
                    })}
                    title={tf("track.cell", {
                      prayer: t(`prayer.${p}`),
                      day: dayName(d.date, tag),
                      state: dayPaused ? t("goals.paused") : t(statusLabel(st)),
                    })}
                    style={{
                      display: "block",
                      aspectRatio: "1",
                      width: "100%",
                      maxWidth: 30,
                      margin: "0 auto",
                      padding: 0,
                      borderRadius: 7,
                      background: dayPaused || st === "none" ? "transparent" : statusColor(st),
                      border: dayPaused
                        ? `1px dashed ${N.muted}`
                        : st === "none"
                          ? `1px solid ${N.border}`
                          : "none",
                      cursor: dayPaused ? "default" : "pointer",
                      fontFamily: N.ui,
                    }}
                  />
                );
              })}
            </FragmentRow>
          ))}
        </div>
      </div>
    </>
  );
}

function Legend({ swatch, children }: { swatch: CSSProperties; children: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <span style={{ width: 9, height: 9, borderRadius: 2, ...swatch }} />
      {children}
    </span>
  );
}

// A row of grid children (the prayer label + its seven day cells) without an
// extra wrapper element, so they flow into the parent grid.
function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
