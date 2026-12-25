import type { Metadata } from "next";
import { NoorPageFrame } from "../../components/NoorPageFrame";
import { CollectionsView } from "../../components/CollectionsView";

export const metadata: Metadata = {
  title: "Bookmarks",
  description: "Your saved verses and collections — kept privately on your device.",
  alternates: { canonical: "/bookmarks" },
};

export default function BookmarksPage() {
  return (
    <NoorPageFrame
      titleKey="page.bookmarks.title"
      subKey="page.bookmarks.sub"
      glyph="❑"
      back="/"
      maxW={860}
    >
      <CollectionsView />
    </NoorPageFrame>
  );
}
