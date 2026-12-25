"use client";
import Link from "next/link";
import { N } from "@ummahlibrary/ui";
import { ToolsPrayerCard } from "../../components/ToolsPrayerCard";
import { ToolsQiblaCard } from "../../components/ToolsQiblaCard";

import { T } from "../../i18n/T";
import type { MessageKey } from "../../i18n/messages";

const TOOLS: { key: string; label: MessageKey; glyph: string; note: MessageKey }[] = [
  { key: "/prayer-times", label: "page.prayerTimes.title", glyph: "🕌", note: "tools.salahTimes" },
  { key: "/ramadan", label: "page.ramadan.title", glyph: "🌙", note: "tools.suhurIftar" },
  { key: "/tracker", label: "page.tracker.title", glyph: "📿", note: "tools.logStreaks" },
  { key: "/duas", label: "page.duas.title", glyph: "🤲", note: "tools.fortress" },
  { key: "/plans", label: "page.plans.title", glyph: "🗺", note: "tools.journeys" },
  { key: "/qibla", label: "ui.qibla", glyph: "🧭", note: "tools.qiblaDir" },
  { key: "/mosques", label: "page.mosques.title", glyph: "📍", note: "tools.findPray" },
  { key: "/hifz", label: "tools.name.hifz", glyph: "✦", note: "tools.spaced" },
  { key: "/calendar", label: "page.calendar.title", glyph: "☾", note: "tools.dates" },
  { key: "/names", label: "search.names", glyph: "﷽", note: "page.names.sub" },
  { key: "/tasbih", label: "tools.name.tasbih", glyph: "◍", note: "tools.dhikr" },
  { key: "/adhkar", label: "page.adhkar.title", glyph: "☼", note: "tools.morningEvening" },
  { key: "/zakat", label: "tools.name.zakat", glyph: "⊜", note: "tools.calc" },
  { key: "/hadith", label: "page.hadith.title", glyph: "📖", note: "tools.searchColl" },
  { key: "/downloads", label: "page.downloads.title", glyph: "⤓", note: "tools.offline" },
];

export default function ToolsPage() {
  return (
    <div
      className="noor-scroll"
      style={{ height: "100%", overflowY: "auto", overflowX: "hidden", position: "relative" }}
    >
      <div
        className="noor-rise"
        style={{
          maxWidth: 1080,
          margin: "0 auto",
          padding: "clamp(20px, 4vw, 34px) clamp(16px, 4vw, 36px) 60px",
        }}
      >
        <h1
          style={{
            fontSize: "clamp(24px, 4vw, 28px)",
            fontWeight: 800,
            letterSpacing: -0.6,
            margin: "0 0 4px",
            fontFamily: N.ui,
          }}
        >
          <T k="tools.title" />
        </h1>
        <div style={{ fontSize: 14, color: N.muted, marginBottom: 24, fontFamily: N.ui }}>
          <T k="tools.sub" />
        </div>

        {/* Featured cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 16,
            marginBottom: 16,
          }}
        >
          {/* Prayer times featured */}
          <ToolsPrayerCard />

          {/* Qibla featured */}
          <ToolsQiblaCard />
        </div>

        {/* All tools grid */}
        <div style={{ fontSize: 16, fontWeight: 700, margin: "10px 0 14px", fontFamily: N.ui }}>
          <T k="tools.all" />
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: 12,
          }}
        >
          {TOOLS.map((t) => (
            <Link
              key={t.key}
              href={t.key}
              style={{
                padding: "18px 16px",
                borderRadius: 14,
                background: N.card,
                border: `1px solid ${N.border}`,
                textDecoration: "none",
                transition: "border-color .15s",
              }}
            >
              <div style={{ fontSize: 24, marginBottom: 10 }}>{t.glyph}</div>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: N.fg, fontFamily: N.ui }}>
                <T k={t.label} />
              </div>
              <div style={{ fontSize: 12.5, color: N.faint, marginTop: 2, fontFamily: N.ui }}>
                <T k={t.note} />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
