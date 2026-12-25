import { N } from "@ummahlibrary/ui";
import { pluginRegistry } from "@ummahlibrary/api";
import { NoorPageFrame } from "../../components/NoorPageFrame";
import { HadithBrowser } from "../../components/HadithBrowser";
import { T } from "../../i18n/T";

export const metadata = {
  title: "Hadith",
  description:
    "Search the prophetic tradition across the six major collections — Bukhārī, Muslim, Abū Dāwūd, Tirmidhī, Nasāʾī and Ibn Mājah — with grade filters, on Ummah Library.",
  alternates: { canonical: "/hadith" },
};

const COLLECTIONS = pluginRegistry.byKind("hadith").map((c) => ({ id: c.id, name: c.name }));

export default function HadithPage() {
  return (
    <NoorPageFrame
      titleKey="page.hadith.title"
      subKey="page.hadith.sub"
      glyph="📖"
      back="/"
      maxW={900}
    >
      <HadithBrowser collections={COLLECTIONS} />
      <p
        style={{
          fontSize: 12,
          color: N.faint,
          textAlign: "center",
          marginTop: 32,
          fontFamily: "'Hanken Grotesk', system-ui, sans-serif",
        }}
      >
        <T k="hadith.source" />
      </p>
    </NoorPageFrame>
  );
}
