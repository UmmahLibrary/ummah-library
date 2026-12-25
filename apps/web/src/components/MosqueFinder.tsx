"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Coordinates,
  type Place,
  directionsUrl,
  distanceKm,
  formatDistanceKm,
} from "@ummahlibrary/core";
import { N } from "@ummahlibrary/ui";
import { PRAYER_COORDS_EVENT, webPrayerSettingsStore } from "../lib/prayer-settings-store";
import { useIntl, useT } from "../i18n/I18nProvider";

type Status =
  | "idle"
  | "locating"
  | "loading"
  | "ready"
  | "denied"
  | "unavailable"
  | "error"
  | "offline";

const RADIUS_OPTIONS = [
  { meters: 2000, km: 2 },
  { meters: 5000, km: 5 },
  { meters: 10000, km: 10 },
  { meters: 20000, km: 20 },
];

const cardStyle: CSSProperties = {
  background: N.card,
  border: `1px solid ${N.border}`,
  borderRadius: 16,
};

const ctaCard: CSSProperties = {
  ...cardStyle,
  padding: 24,
  display: "flex",
  flexDirection: "column",
  gap: 14,
};

const ctaBtn: CSSProperties = {
  fontFamily: N.ui,
  fontSize: 14,
  fontWeight: 700,
  color: N.ink,
  background: N.goldGrad,
  border: "none",
  borderRadius: 11,
  padding: "11px 20px",
  cursor: "pointer",
  alignSelf: "flex-start",
};

const ghostBtn: CSSProperties = {
  fontFamily: N.ui,
  fontSize: 13.5,
  color: N.muted,
  background: N.card,
  border: `1px solid ${N.border}`,
  borderRadius: 10,
  padding: "8px 14px",
  cursor: "pointer",
};

export function MosqueFinder() {
  const t = useT();
  const { tf } = useIntl();
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [places, setPlaces] = useState<readonly Place[]>([]);
  const [radius, setRadius] = useState(5000);
  const reqId = useRef(0);

  const fetchNearby = useCallback(async (c: Coordinates, radiusMeters: number) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
      return;
    }
    const id = ++reqId.current;
    setStatus("loading");
    try {
      const params = new URLSearchParams({
        lat: String(c.latitude),
        lng: String(c.longitude),
        radius: String(radiusMeters),
      });
      const res = await fetch(`/api/v1/places/nearby?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { places: Place[] };
      if (id !== reqId.current) return;
      setPlaces(data.places);
      setStatus("ready");
    } catch {
      if (id === reqId.current) setStatus("error");
    }
  }, []);

  // Restore the shared location (same key as prayer times / qibla) on mount,
  // and pick up a synced location change live — but only a location change:
  // this refetches from the network (Overpass, via our /api/v1/places/nearby),
  // so it must not fire on an unrelated method/madhab/high-lat sync.
  useEffect(() => {
    const loadCoords = () =>
      void webPrayerSettingsStore.read().then(({ coords: saved }) => {
        if (saved) {
          setCoords(saved);
          void fetchNearby(saved, radius);
        }
      });
    loadCoords();
    window.addEventListener(PRAYER_COORDS_EVENT, loadCoords);
    return () => window.removeEventListener(PRAYER_COORDS_EVENT, loadCoords);
    // `radius` is intentionally read fresh here, not re-triggered when it
    // changes (changeRadius below drives that refetch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchNearby]);

  function locate() {
    if (!navigator.geolocation) {
      setStatus("error");
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setCoords(c);
        void webPrayerSettingsStore.writeCoords(c);
        void fetchNearby(c, radius);
      },
      // Only code 1 is a refusal; a timeout or switched-off location services
      // (2/3) needs a different fix than the browser's permission setting.
      (err) => setStatus(err.code === 1 ? "denied" : "unavailable"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 3600000 },
    );
  }

  function changeRadius(meters: number) {
    setRadius(meters);
    if (coords) void fetchNearby(coords, meters);
  }

  const radiusKm = RADIUS_OPTIONS.find((r) => r.meters === radius)?.km ?? `${radius}m`;
  const radiusLabel = tf("mosque.km", { n: radiusKm ?? 0 });

  return (
    <div>
      {!coords && status !== "locating" && (
        <div style={ctaCard}>
          <p style={{ margin: 0, color: N.muted, lineHeight: 1.6 }}>{t("mosque.intro")}</p>
          <button type="button" style={ctaBtn} onClick={locate}>
            {t("salah.useLocation")}
          </button>
        </div>
      )}

      {status === "locating" && (
        <p role="status" style={{ color: N.muted }}>
          {t("salah.locating")}
        </p>
      )}

      {status === "unavailable" && (
        <div style={ctaCard} role="alert">
          <p style={{ margin: 0, color: N.muted, lineHeight: 1.6 }}>{t("salah.locFail")}</p>
          <button type="button" style={{ ...ghostBtn, alignSelf: "flex-start" }} onClick={locate}>
            {t("ui.tryAgain")}
          </button>
        </div>
      )}

      {status === "denied" && (
        <div style={ctaCard} role="alert">
          <p style={{ margin: 0, color: N.muted, lineHeight: 1.6 }}>{t("mosque.denied")}</p>
          <button type="button" style={{ ...ghostBtn, alignSelf: "flex-start" }} onClick={locate}>
            {t("ui.tryAgain")}
          </button>
        </div>
      )}

      {status === "offline" && (
        <div style={ctaCard} role="alert">
          <p style={{ margin: 0, color: N.muted, lineHeight: 1.6 }}>{t("mosque.offline")}</p>
          <button
            type="button"
            style={{ ...ghostBtn, alignSelf: "flex-start" }}
            onClick={() => coords && fetchNearby(coords, radius)}
          >
            {t("ui.tryAgain")}
          </button>
        </div>
      )}

      {status === "error" && (
        <div style={ctaCard} role="alert">
          <p style={{ margin: 0, color: N.muted, lineHeight: 1.6 }}>{t("mosque.loadFail")}</p>
          <button
            type="button"
            style={{ ...ghostBtn, alignSelf: "flex-start" }}
            onClick={() => coords && fetchNearby(coords, radius)}
          >
            {t("ui.tryAgain")}
          </button>
        </div>
      )}

      {coords && (status === "ready" || status === "loading") && (
        <>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <span style={{ fontSize: 12.5, color: N.muted }}>{t("mosque.radius")}</span>
            {RADIUS_OPTIONS.map((r) => (
              <button
                key={r.meters}
                type="button"
                onClick={() => changeRadius(r.meters)}
                aria-pressed={radius === r.meters}
                style={{
                  ...ghostBtn,
                  padding: "6px 12px",
                  borderColor: radius === r.meters ? N.gold : N.border,
                  color: radius === r.meters ? N.gold : N.muted,
                }}
              >
                {tf("mosque.km", { n: r.km })}
              </button>
            ))}
            <button type="button" style={{ ...ghostBtn, marginLeft: "auto" }} onClick={locate}>
              {t("salah.update")}
            </button>
          </div>

          {status === "loading" && (
            <p role="status" style={{ color: N.muted }}>
              {t("mosque.searching")}
            </p>
          )}

          {status === "ready" && places.length === 0 && (
            <p style={{ color: N.muted }}>{tf("mosque.noneWithin", { radius: radiusLabel })}</p>
          )}

          {status === "ready" && places.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {places.map((p) => (
                <div
                  key={p.id}
                  style={{
                    ...cardStyle,
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: N.fg }}>{p.name}</div>
                    <div style={{ fontSize: 12.5, color: N.faint, marginTop: 2 }}>
                      {formatDistanceKm(distanceKm(coords, p.coordinates))}
                      {p.address ? ` · ${p.address}` : ""}
                    </div>
                  </div>
                  <a
                    href={directionsUrl(p.coordinates)}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ ...ghostBtn, textDecoration: "none", flexShrink: 0 }}
                  >
                    {t("mosque.directions")}
                  </a>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <p style={{ marginTop: 18, color: N.faint, fontSize: 12.5 }}>{t("mosque.data")}</p>
    </div>
  );
}
