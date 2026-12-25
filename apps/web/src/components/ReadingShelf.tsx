"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BOOKMARKS_EVENT, readBookmarks } from "../lib/bookmarks";
import { LAST_READ_EVENT, readLastRead } from "../lib/reader-prefs-store";
import { useT } from "../i18n/I18nProvider";

interface SurahRef {
  number: number;
  transliteration: string;
  englishName: string;
}

/** Client-only "continue reading" + bookmarks, backed by the reader-prefs store. */
export function ReadingShelf({ surahs }: { surahs: SurahRef[] }) {
  const t = useT();
  const [lastRead, setLastRead] = useState<number | null>(null);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLastRead(readLastRead());
    void readBookmarks().then(setBookmarks);
    setReady(true);

    const onLastRead = () => setLastRead(readLastRead());
    const onBookmarks = () => void readBookmarks().then(setBookmarks);
    window.addEventListener(LAST_READ_EVENT, onLastRead);
    window.addEventListener(BOOKMARKS_EVENT, onBookmarks);
    return () => {
      window.removeEventListener(LAST_READ_EVENT, onLastRead);
      window.removeEventListener(BOOKMARKS_EVENT, onBookmarks);
    };
  }, []);

  if (!ready || (lastRead === null && bookmarks.length === 0)) return null;

  const byNumber = new Map(surahs.map((s) => [s.number, s]));
  const last = lastRead !== null ? byNumber.get(lastRead) : undefined;

  return (
    <section className="shelf">
      {last && (
        <Link href={`/surah/${last.number}`} className="shelf-continue">
          <span className="shelf-label">{t("shelf.continue")}</span>
          <span className="shelf-surah">
            {last.transliteration} · {last.englishName}
          </span>
        </Link>
      )}
      {bookmarks.length > 0 && (
        <div className="shelf-bookmarks">
          <span className="shelf-label">{t("shelf.bookmarks")}</span>
          <div className="shelf-chips">
            {bookmarks.map((n) => {
              const s = byNumber.get(n);
              return s ? (
                <Link key={n} href={`/surah/${n}`} className="chip">
                  {s.transliteration}
                </Link>
              ) : null;
            })}
          </div>
        </div>
      )}
    </section>
  );
}
