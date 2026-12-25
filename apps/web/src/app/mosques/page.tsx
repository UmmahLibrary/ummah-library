import type { Metadata } from "next";
import { NoorPageFrame } from "../../components/NoorPageFrame";
import { MosqueFinder } from "../../components/MosqueFinder";

export const metadata: Metadata = {
  title: "Nearby mosques",
  description:
    "Find mosques near you using OpenStreetMap, with directions to each. Your location stays on your device.",
  alternates: { canonical: "/mosques" },
};

export default function MosquesPage() {
  return (
    <NoorPageFrame
      titleKey="page.mosques.title"
      subKey="page.mosques.sub"
      glyph="🕌"
      back="/"
      maxW={720}
    >
      <MosqueFinder />
    </NoorPageFrame>
  );
}
