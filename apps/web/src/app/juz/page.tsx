import Link from "next/link";
import { JUZ_STARTS, TOTAL_JUZ } from "@ummahlibrary/core";
import { quranRepository } from "@ummahlibrary/api";
import { NoorPageFrame } from "../../components/NoorPageFrame";
import { T } from "../../i18n/T";

export const metadata = {
  title: "Juzʾ",
  description: "The Quran in its thirty parts (ajzāʾ) — open any juzʾ to read.",
  alternates: { canonical: "/juz" },
};

/** The last surah a juzʾ touches (the next juzʾ starts at aya 1 of a new surah,
 * or mid-surah). */
function juzEndSura(n: number): number {
  if (n >= TOTAL_JUZ) return 114;
  const next = JUZ_STARTS[n]!;
  return next.aya > 1 ? next.sura : next.sura - 1;
}

export default async function JuzIndexPage() {
  const surahs = await quranRepository.listSurahs();
  const byNumber = new Map(surahs.map((s) => [s.number, s]));

  return (
    <NoorPageFrame titleKey="page.juz.title" subKey="page.juz.sub" back="/">
      <nav className="surah-grid">
        {JUZ_STARTS.map((start, i) => {
          const n = i + 1;
          const first = byNumber.get(start.sura);
          const lastSura = juzEndSura(n);
          const last = byNumber.get(lastSura);
          const span =
            lastSura === start.sura
              ? first?.transliteration
              : `${first?.transliteration} – ${last?.transliteration}`;
          return (
            <Link key={n} href={`/juz/${n}`} className="surah-card">
              <span className="surah-num">{n}</span>
              <span className="meta">
                <span className="name-en">
                  <T k="juz.word" /> {n}
                </span>
                <br />
                <span className="sub">{span}</span>
              </span>
              <span className="name-ar arabic" lang="ar" dir="rtl">
                {first?.name}
              </span>
            </Link>
          );
        })}
      </nav>
    </NoorPageFrame>
  );
}
