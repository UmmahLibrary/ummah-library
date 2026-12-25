import type { Metadata } from "next";
import { NoorPageFrame } from "../../components/NoorPageFrame";
import { ReadingGoalsView } from "../../components/ReadingGoalsView";

export const metadata: Metadata = {
  title: "Reading goals",
  description:
    "Set a daily Quran reading goal, keep a streak, and plan a khatma — all tracked privately on your device.",
  alternates: { canonical: "/goals" },
};

export default function GoalsPage() {
  return (
    <NoorPageFrame
      titleKey="page.goals.title"
      subKey="page.goals.sub"
      glyph="◎"
      back="/"
      maxW={820}
    >
      <ReadingGoalsView />
    </NoorPageFrame>
  );
}
