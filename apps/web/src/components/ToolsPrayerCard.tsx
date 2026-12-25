"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  type Coordinates,
  OBLIGATORY_PRAYERS,
  type PrayerTimings,
  nextPrayer,
} from "@ummahlibrary/core";
import { Icon, Khatam, N } from "@ummahlibrary/ui";
import { useIntl, useT } from "../i18n/I18nProvider";
import { fmtPrayerTime, timeZoneFor } from "../lib/prayer-time-format";
import { PRAYER_SETTINGS_EVENT, webPrayerSettingsStore } from "../lib/prayer-settings-store";
import { webPrayerTimingsProvider } from "../lib/prayer-timings-provider";

function countdown(target: Date, now: Date): string {
  if (Number.isNaN(target.getTime())) return "—";
  let s = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const heroStyle = {
  borderRadius: 18,
  padding: 24,
  background: `linear-gradient(135deg, ${N.cardHi}, ${N.card})`,
  border: `1px solid ${N.border}`,
  position: "relative" as const,
  overflow: "hidden" as const,
  textDecoration: "none" as const,
  display: "block" as const,
};

/** The Tools "Next prayer" hero — the upcoming prayer + a mini grid of the day's
 *  obligatory times (from the saved location), or a prompt when none is set. */
export function ToolsPrayerCard() {
  const tx = useT();
  const { tf } = useIntl();
  const t = useT();
  const [ready, setReady] = useState(false);
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setReady(true);
    const loadSettings = () => {
      void webPrayerSettingsStore.read().then(({ coords: c }) => setCoords(c));
      void webPrayerTimingsProvider.getTodaysTimings().then((t) => {
        if (t) setTimings(t);
      });
    };
    loadSettings();
    window.addEventListener(PRAYER_SETTINGS_EVENT, loadSettings);
    return () => window.removeEventListener(PRAYER_SETTINGS_EVENT, loadSettings);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const upcoming = timings ? nextPrayer(timings, now) : null;
  const next =
    upcoming ??
    (timings
      ? { name: "fajr" as const, at: new Date(new Date(timings.fajr).getTime() + 86400000) }
      : null);
  // Name the saved location's timezone city (the times are computed for it),
  // not the device's — a traveller in London on a Dubai-set phone saw "Dubai".
  const place = (() => {
    try {
      const zone = timeZoneFor(coords) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
      return zone.split("/").pop()?.replace(/_/g, " ");
    } catch {
      return undefined;
    }
  })();

  const label = (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        marginBottom: 14,
      }}
    >
      <span
        style={{
          fontSize: 11.5,
          letterSpacing: 1.2,
          textTransform: "uppercase",
          color: N.faint,
          fontWeight: 700,
          fontFamily: N.ui,
        }}
      >
        {tx("salah.next")}
      </span>
      <span style={{ fontSize: 22 }}>🕌</span>
    </div>
  );

  return (
    <Link href="/prayer-times" style={heroStyle}>
      <div
        aria-hidden="true"
        style={{ position: "absolute", right: -36, bottom: -40, pointerEvents: "none" }}
      >
        <Khatam size={160} color={N.gold} sw={1.1} opacity={0.08} />
      </div>
      {ready && timings && next ? (
        <>
          {label}
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              flexWrap: "wrap",
              marginBottom: 3,
            }}
          >
            <span
              style={{
                fontSize: 30,
                fontWeight: 800,
                color: N.gold,
                lineHeight: 1.4,
                fontFamily: N.ui,
              }}
            >
              {t(`prayer.${next.name}`)}
            </span>
            <span style={{ fontSize: 20, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
              {fmtPrayerTime(next.at, coords)}
            </span>
          </div>
          <div style={{ fontSize: 13.5, color: N.muted, fontFamily: N.ui, marginBottom: 16 }}>
            {tf("salah.inTime", { time: countdown(next.at, now) })}
            {place ? ` · ${place}` : ""}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(86px, 1fr))",
              gap: 8,
            }}
          >
            {OBLIGATORY_PRAYERS.map((p) => {
              const isNext = upcoming?.name === p;
              return (
                <div
                  key={p}
                  style={{
                    padding: "10px 8px",
                    borderRadius: 10,
                    textAlign: "center",
                    border: `1px solid ${isNext ? N.gold : N.border}`,
                    background: isNext ? N.goldSoft : N.card,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.5,
                      color: isNext ? N.gold : N.faint,
                      fontFamily: N.ui,
                      marginBottom: 3,
                    }}
                  >
                    {t(`prayer.${p}`)}
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: isNext ? N.goldHi : N.fg,
                      fontFamily: N.ui,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {fmtPrayerTime(timings[p], coords)}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {label}
          <div
            style={{
              fontSize: 30,
              fontWeight: 800,
              color: N.gold,
              lineHeight: 1.4,
              fontFamily: N.ui,
              margin: "5px 0 3px",
            }}
          >
            {tx("page.prayerTimes.title")}
          </div>
          <div style={{ fontSize: 13.5, color: N.muted, fontFamily: N.ui, marginBottom: 16 }}>
            {tx("salah.daily")}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: N.gold,
              fontSize: 13.5,
              fontWeight: 600,
              fontFamily: N.ui,
            }}
          >
            <Icon name="arrowR" size={16} color={N.gold} /> {tx("salah.view")}
          </div>
        </>
      )}
    </Link>
  );
}
