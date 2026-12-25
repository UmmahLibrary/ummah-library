"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  TOTAL_AYAHS,
  type HeatmapDay,
  activityDateKey,
  activityHeatmap,
  daysThisWeek,
  hifzStreaks,
  weakestSurahs,
} from "@ummahlibrary/core";
import { N, Khatam, Btn } from "@ummahlibrary/ui";
import { useT } from "../i18n/I18nProvider";
import {
  HIFZ_EVENT,
  allRecords,
  dueRecords,
  surahProgressMap,
  type SurahProgress,
} from "../lib/hifz-store";
import { getStreak } from "../lib/hifz-streak";
import { readReviewLog } from "../lib/hifz-review-log-store";
import { useShowStreaks } from "../lib/use-show-streaks";

export interface SurahMeta {
  number: number;
  name: string;
  transliteration: string;
  ayahCount: number;
}

interface QueueItem extends SurahProgress {
  name: string;
  transliteration: string;
  ayahCount: number;
}

function relativeDue(nextDue: string | null): string {
  if (!nextDue) return "—";
  const diff = Math.round((new Date(nextDue).getTime() - Date.now()) / 86400000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `In ${diff}d`;
}

function StrengthBar({ value }: { value: number }) {
  const color = value > 0.65 ? N.gold : value > 0.35 ? "#C9A24B" : N.goldDim;
  return (
    <div style={{ flex: 1, maxWidth: 100, height: 4, borderRadius: 2, background: N.border }}>
      <div
        style={{
          width: `${Math.round(value * 100)}%`,
          height: "100%",
          borderRadius: 2,
          background: color,
        }}
      />
    </div>
  );
}

/** Gold ramp for a heatmap cell's intensity level (0 = empty). */
function levelColor(level: number): string {
  switch (level) {
    case 1:
      return `color-mix(in srgb, ${N.gold} 24%, transparent)`;
    case 2:
      return `color-mix(in srgb, ${N.gold} 48%, transparent)`;
    case 3:
      return `color-mix(in srgb, ${N.gold} 72%, transparent)`;
    case 4:
      return N.gold;
    default:
      return N.borderSoft;
  }
}

/** GitHub-style activity grid: columns are weeks (Sunday-first), coloured by level. */
function HeatmapGrid({ days }: { days: HeatmapDay[] }) {
  const weeks: HeatmapDay[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const active = days.filter((d) => d.count > 0).length;
  const reviews = days.reduce((n, d) => n + d.count, 0);
  return (
    <div
      // Colour-only cells with hover titles: give the grid one spoken summary.
      role="img"
      aria-label={`Reviews over the last ${days.length} days: ${reviews} review${
        reviews === 1 ? "" : "s"
      } on ${active} day${active === 1 ? "" : "s"}`}
      style={{ display: "flex", gap: 3, overflowX: "auto", paddingBottom: 4 }}
    >
      {weeks.map((week, wi) => (
        <div key={wi} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {week.map((d) => (
            <div
              key={d.date}
              title={`${d.date} · ${d.count} review${d.count === 1 ? "" : "s"}`}
              style={{ width: 11, height: 11, borderRadius: 2, background: levelColor(d.level) }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function StatCard({ value, label }: { value: string; label: string }) {
  return (
    <div
      style={{
        background: N.card,
        border: `1px solid ${N.border}`,
        borderRadius: 14,
        padding: "18px 20px",
      }}
    >
      <div
        style={{
          fontSize: 26,
          fontWeight: 800,
          color: N.gold,
          letterSpacing: -1,
          fontFamily: N.ui,
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 12.5, color: N.faint, marginTop: 3, fontFamily: N.ui }}>{label}</div>
    </div>
  );
}

export function HifzDashboard({ surahs }: { surahs: SurahMeta[] }) {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [totalTracked, setTotalTracked] = useState(0);
  const [dueCount, setDueCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapDay[]>([]);
  const [longestStreak, setLongestStreak] = useState(0);
  const [reviewDays, setReviewDays] = useState(0);
  const showStreaks = useShowStreaks();
  const [weak, setWeak] = useState<QueueItem[]>([]);

  useEffect(() => {
    function refresh() {
      try {
        const now = new Date();
        const all = allRecords();
        const due = dueRecords(now);
        const streakData = getStreak();
        const progressMap = surahProgressMap(all, now);
        const surahByNum = new Map(surahs.map((s) => [s.number, s]));
        const withMeta = (p: SurahProgress): QueueItem | null => {
          const meta = surahByNum.get(p.surahNumber);
          return meta
            ? {
                ...p,
                name: meta.name,
                transliteration: meta.transliteration,
                ayahCount: meta.ayahCount,
              }
            : null;
        };

        setTotalTracked(all.length);
        setDueCount(due.length);
        setStreak(streakData.count);

        const items = [...progressMap.values()]
          .map(withMeta)
          .filter((x): x is QueueItem => x !== null)
          .sort((a, b) => b.dueCount - a.dueCount || a.surahNumber - b.surahNumber);
        setQueue(items);

        // Weakest surahs (lowest strength first) to guide focus.
        setWeak(
          weakestSurahs(progressMap.values(), 5)
            .map(withMeta)
            .filter((x): x is QueueItem => x !== null),
        );

        // Review-activity heatmap + longest streak from the forward-looking log.
        const log = readReviewLog();
        setHeatmap(activityHeatmap(log, now));
        setLongestStreak(hifzStreaks(log, now).longest);
        setReviewDays(
          daysThisWeek(
            Object.keys(log).filter((d) => (log[d] ?? 0) > 0),
            activityDateKey(now),
          ),
        );
      } finally {
        setReady(true);
      }
    }
    refresh();
    window.addEventListener(HIFZ_EVENT, refresh);
    return () => window.removeEventListener(HIFZ_EVENT, refresh);
  }, [surahs]);

  if (!ready) {
    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px,1fr))",
          gap: 12,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              background: N.card,
              border: `1px solid ${N.border}`,
              borderRadius: 14,
              padding: "18px 20px",
              height: 72,
              opacity: 0.4,
            }}
          />
        ))}
      </div>
    );
  }

  const memorizedPct =
    totalTracked === 0 ? "0%" : `${Math.round((totalTracked / TOTAL_AYAHS) * 100)}%`;

  if (totalTracked === 0) {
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
          {t("hifz.begin")}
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
          {t("hifz.andTap")}{" "}
          <strong style={{ color: N.gold }}>
            {t("ayah.more")} → {t("ayah.memorize")}
          </strong>{" "}
          {t("hifz.howItAppears")}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Stats */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px,1fr))",
          gap: 12,
        }}
      >
        <StatCard value={memorizedPct} label={t("hifz.quranMemorized")} />
        <StatCard value={String(dueCount)} label={t("hifz.dueToday")} />
        {/* Streak counts are opt-in (ADR 0041); otherwise a gentle weekly count. */}
        {showStreaks ? (
          <StatCard value={streak > 0 ? String(streak) : "—"} label={t("hifz.daysInRow")} />
        ) : (
          <StatCard value={`${reviewDays} of 7`} label={t("hifz.daysThisWeek")} />
        )}
        <StatCard value={String(totalTracked)} label={t("hifz.tracked")} />
      </div>

      {/* CTA */}
      {dueCount > 0 && (
        <div
          style={{
            background: `linear-gradient(135deg, ${N.cardHi}, ${N.card})`,
            border: `1px solid ${N.border}`,
            borderRadius: 16,
            padding: "22px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: N.fg, fontFamily: N.ui }}>
              {dueCount} {dueCount === 1 ? "āyah" : "āyāt"} {t("hifz.ready")}
            </div>
            <div style={{ fontSize: 13, color: N.muted, marginTop: 4, fontFamily: N.ui }}>
              {t("hifz.fewMinutes")}
            </div>
          </div>
          <Link href="/hifz/review">
            <Btn variant="gold" icon="play">
              {t("hifz.startReview")}
            </Btn>
          </Link>
        </div>
      )}

      {/* Queue */}
      <div>
        <div
          style={{
            fontSize: 12,
            letterSpacing: 1,
            textTransform: "uppercase",
            color: N.faint,
            fontWeight: 700,
            fontFamily: N.ui,
            marginBottom: 10,
          }}
        >
          {t("hifz.queue")}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {queue.map((item) => (
            <Link
              key={item.surahNumber}
              href={`/surah/${item.surahNumber}`}
              style={{ textDecoration: "none" }}
            >
              <div
                style={{
                  background: N.card,
                  border: `1px solid ${item.dueCount > 0 ? N.border : N.borderSoft}`,
                  borderRadius: 14,
                  padding: "14px 18px",
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                }}
              >
                {/* Surah number badge */}
                <div
                  style={{
                    width: 38,
                    height: 38,
                    position: "relative",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <Khatam size={38} color={N.goldDim} sw={1.2} />
                  <span
                    style={{
                      position: "absolute",
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: N.gold,
                      fontFamily: N.ui,
                    }}
                  >
                    {item.surahNumber}
                  </span>
                </div>

                {/* Name + strength */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
                    {item.transliteration}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                    <StrengthBar value={item.avgStrength} />
                    <span
                      style={{
                        fontSize: 12,
                        color: N.faint,
                        fontFamily: N.ui,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.trackedCount} / {item.ayahCount} āyāt ·{" "}
                      {Math.round(item.avgStrength * 100)}
                      {t("hifz.strength")}
                    </span>
                  </div>
                </div>

                {/* Due badge */}
                <div style={{ flexShrink: 0, textAlign: "right" }}>
                  {item.dueCount > 0 ? (
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: N.gold,
                        background: N.goldSoft,
                        border: `1px solid ${N.gold}`,
                        borderRadius: 8,
                        padding: "3px 9px",
                        fontFamily: N.ui,
                      }}
                    >
                      {item.dueCount} {t("hifz.due")}
                    </span>
                  ) : (
                    <span
                      style={{ fontSize: 12.5, fontWeight: 600, color: N.faint, fontFamily: N.ui }}
                    >
                      {relativeDue(item.nextDue)}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Review activity heatmap + longest streak */}
      <div>
        <div
          style={{
            fontSize: 12,
            letterSpacing: 1,
            textTransform: "uppercase",
            color: N.faint,
            fontWeight: 700,
            fontFamily: N.ui,
            marginBottom: 10,
          }}
        >
          {t("hifz.activity")}
        </div>
        <div
          style={{
            background: N.card,
            border: `1px solid ${N.border}`,
            borderRadius: 14,
            padding: "16px 18px",
          }}
        >
          <HeatmapGrid days={heatmap} />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              marginTop: 12,
            }}
          >
            {showStreaks ? (
              <span style={{ fontSize: 12.5, color: N.faint, fontFamily: N.ui }}>
                {t("hifz.longest")}{" "}
                <strong style={{ color: N.gold }}>
                  {longestStreak} {t("hifz.day")}
                  {longestStreak === 1 ? "" : "s"}
                </strong>
              </span>
            ) : (
              <span />
            )}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 11.5,
                color: N.faint,
                fontFamily: N.ui,
              }}
            >
              {t("hifz.less")}
              {[0, 1, 2, 3, 4].map((l) => (
                <span
                  key={l}
                  style={{ width: 11, height: 11, borderRadius: 2, background: levelColor(l) }}
                />
              ))}
              {t("hifz.more")}
            </span>
          </div>
        </div>
      </div>

      {/* Needs attention — weakest surahs */}
      {weak.length > 0 && (
        <div>
          <div
            style={{
              fontSize: 12,
              letterSpacing: 1,
              textTransform: "uppercase",
              color: N.faint,
              fontWeight: 700,
              fontFamily: N.ui,
              marginBottom: 10,
            }}
          >
            {t("hifz.needs")}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {weak.map((item) => (
              <Link
                key={item.surahNumber}
                href={`/surah/${item.surahNumber}`}
                style={{ textDecoration: "none" }}
              >
                <div
                  style={{
                    background: N.card,
                    border: `1px solid ${N.borderSoft}`,
                    borderRadius: 14,
                    padding: "14px 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      position: "relative",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Khatam size={38} color={N.goldDim} sw={1.2} />
                    <span
                      style={{
                        position: "absolute",
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: N.gold,
                        fontFamily: N.ui,
                      }}
                    >
                      {item.surahNumber}
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
                      {item.transliteration}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                      <StrengthBar value={item.avgStrength} />
                      <span
                        style={{
                          fontSize: 12,
                          color: N.faint,
                          fontFamily: N.ui,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.trackedCount} / {item.ayahCount} āyāt ·{" "}
                        {Math.round(item.avgStrength * 100)}
                        {t("hifz.strength")}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
