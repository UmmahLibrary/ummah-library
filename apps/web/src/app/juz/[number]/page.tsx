import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  JUZ_STARTS,
  TOTAL_JUZ,
  type VerseKey,
  ayahCountOf,
  isValidJuzNumber,
  pageNumberOf,
} from "@ummahlibrary/core";
import { pluginRegistry, quranRepository } from "@ummahlibrary/api";
import { ReadingAudio } from "../../../components/ReadingAudio";
import { ReadingModeToggle } from "../../../components/ReadingModeToggle";
import { EditionManager } from "../../../components/EditionManager";
import { ReadingTranslationPicker } from "../../../components/ReadingTranslationPicker";
import { AyahTranslations } from "../../../components/AyahTranslations";
import { AyahTransliteration } from "../../../components/AyahTransliteration";
import { AyahWords } from "../../../components/AyahWords";
import { AyahStar } from "../../../components/AyahStar";
import { ReadingTranslationFlow } from "../../../components/ReadingTranslationFlow";
import { ReaderShortcuts } from "../../../components/ReaderShortcuts";
import { SHARE_IMAGE, SITE_URL } from "../../../lib/site";
import { WordByWord } from "../../../components/WordByWord";
import { MemorizeBar } from "../../../components/MemorizeBar";
import { AyahActions } from "../../../components/AyahActions";
import { JuzPageTracker } from "../../../components/JuzPageTracker";
import { T } from "../../../i18n/T";

const TAFSIRS = pluginRegistry.byKind("tafsir").map((t) => ({ id: t.id, name: t.name }));

const RECITERS = pluginRegistry.byKind("reciter");

export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from({ length: TOTAL_JUZ }, (_, i) => ({ number: String(i + 1) }));
}

const toArabicDigits = (n: number): string =>
  String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]!);

/** The first and last verse of a juzʾ. */
function juzRange(n: number): { start: VerseKey; end: VerseKey } {
  const start = JUZ_STARTS[n - 1]!;
  if (n >= TOTAL_JUZ) return { start, end: { sura: 114, aya: 6 } };
  const next = JUZ_STARTS[n]!;
  const end =
    next.aya > 1
      ? { sura: next.sura, aya: next.aya - 1 }
      : { sura: next.sura - 1, aya: ayahCountOf(next.sura - 1) };
  return { start, end };
}

async function loadJuz(numberParam: string) {
  const n = Number(numberParam);
  if (!isValidJuzNumber(n)) return null;
  const { start, end } = juzRange(n);

  // Fetch the bismillah and every sura in the juzʾ concurrently (independent
  // local reads), then assemble sections in sura order — same output, no
  // sequential round-trips.
  const suraNums: number[] = [];
  for (let sura = start.sura; sura <= end.sura; sura++) suraNums.push(sura);
  const [bismillah, perSura] = await Promise.all([
    quranRepository.getBismillah(),
    Promise.all(
      suraNums.map(async (sura) => {
        const [surah, allAyahs] = await Promise.all([
          quranRepository.getSurah(sura),
          quranRepository.getSurahAyahs(sura),
        ]);
        return { sura, surah, allAyahs };
      }),
    ),
  ]);

  const sections = [];
  const verses: VerseKey[] = [];
  for (const { sura, surah, allAyahs } of perSura) {
    if (!surah) continue;
    const ayaStart = sura === start.sura ? start.aya : 1;
    const ayaEnd = sura === end.sura ? end.aya : ayahCountOf(sura);
    const ayahs = allAyahs
      .filter((a) => a.aya >= ayaStart && a.aya <= ayaEnd)
      .map((a) => ({ aya: a.aya, text: a.text }));
    for (const a of ayahs) verses.push({ sura, aya: a.aya });
    sections.push({
      surah,
      ayahs,
      showBismillah: ayaStart === 1 && surah.hasBismillah && surah.number !== 1,
    });
  }
  // Translations are fetched client-side from the runtime catalogue (ADR 0011).
  return { n, sections, verses, bismillah };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ number: string }>;
}): Promise<Metadata> {
  const { number } = await params;
  const n = Number(number);
  if (!isValidJuzNumber(n)) return { title: "Not found" };
  const title = `Juzʾ ${n}`;
  const description =
    `Read Juzʾ ${n} of ${TOTAL_JUZ} — the Quran divided into thirty parts for ` +
    `daily reading. Uthmani Arabic with translations, tafsir and recitation on Ummah Library.`;
  const url = `/juz/${n}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article", images: [SHARE_IMAGE] },
    twitter: { card: "summary", title, description, images: [SHARE_IMAGE] },
  };
}

export default async function JuzReaderPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const data = await loadJuz(number);
  if (!data) notFound();
  const { n, sections, verses, bismillah } = data;

  // The āyāt that open a Mushaf page, so scrolling past one records that page.
  const pageStarts = new Map<string, number>();
  let previousPage = 0;
  for (const v of verses) {
    const page = pageNumberOf(v);
    if (page !== previousPage) pageStarts.set(`${v.sura}:${v.aya}`, page);
    previousPage = page;
  }
  const marker = (sura: number, aya: number) => {
    const page = pageStarts.get(`${sura}:${aya}`);
    return page ? <span data-page={page} /> : null;
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: `Juzʾ ${n}`,
    inLanguage: "ar",
    position: n,
    isPartOf: { "@type": "Book", name: "The Holy Quran" },
    url: `${SITE_URL}/juz/${n}`,
    license: "https://www.gnu.org/licenses/agpl-3.0.html",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ReaderShortcuts storageKey={`juz:${n}`} />
      <JuzPageTracker firstPage={pageNumberOf(verses[0]!)} lastPage={previousPage} />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 clamp(16px,4vw,36px) 48px" }}>
        <Link href="/juz" className="back-link">
          <T k="juz.allLink" />
        </Link>
        <header className="reader-head">
          <h1 className="name-en">
            <T k="juz.word" /> {n}
          </h1>
          <div className="sub">
            <T k="juz.ayahCount" vars={{ n: verses.length }} />
          </div>
        </header>

        <ReadingModeToggle />
        <MemorizeBar placement="inline" />

        <div className="mode-translation">
          <EditionManager />

          <WordByWord />

          <ReadingAudio verses={verses} reciters={RECITERS} />

          {sections.map((section) => (
            <section key={section.surah.number}>
              <header className="juz-surah-head">
                <span className="name-ar arabic" lang="ar" dir="rtl">
                  {section.surah.name}
                </span>
                <span className="sub">
                  {section.surah.transliteration} · {section.surah.englishName}
                </span>
              </header>
              {section.showBismillah && (
                <p className="basmala arabic" lang="ar" dir="rtl">
                  {bismillah}
                </p>
              )}
              {section.ayahs.map((ayah) => (
                <div key={ayah.aya} id={`${section.surah.number}:${ayah.aya}`} className="ayah">
                  {marker(section.surah.number, ayah.aya)}
                  <p className="ayah-ar arabic" lang="ar" dir="rtl">
                    <AyahWords surah={section.surah.number} aya={ayah.aya} text={ayah.text} />
                    <button
                      type="button"
                      className="ayah-marker"
                      data-play-key={`${section.surah.number}:${ayah.aya}`}
                    >
                      <span aria-hidden="true">﴿{toArabicDigits(ayah.aya)}﴾</span>
                      <span className="sr-only">
                        <T k="reader.playFrom" vars={{ aya: ayah.aya }} />
                      </span>
                    </button>
                  </p>
                  <AyahTransliteration surah={section.surah.number} aya={ayah.aya} />
                  <AyahTranslations surah={section.surah.number} aya={ayah.aya} />
                  {/* The same actions as the surah reader — Play, Save, Tafsir,
                      Related, More. The juzʾ reader only had Play, so a daily
                      juzʾ reader couldn't bookmark an āyah or open its tafsir. */}
                  <AyahActions surah={section.surah.number} aya={ayah.aya} tafsirs={TAFSIRS} />
                </div>
              ))}
            </section>
          ))}
          <div data-juz-end />
        </div>

        {/* Reading: continuous Arabic + a continuous translation per section */}
        <div className="mode-reading">
          <ReadingTranslationPicker />
          {sections.map((section) => (
            <section key={section.surah.number}>
              <header className="juz-surah-head">
                <span className="name-ar arabic" lang="ar" dir="rtl">
                  {section.surah.name}
                </span>
                <span className="sub">
                  {section.surah.transliteration} · {section.surah.englishName}
                </span>
              </header>
              {section.showBismillah && (
                <p className="basmala arabic" lang="ar" dir="rtl">
                  {bismillah}
                </p>
              )}
              <p className="mushaf arabic" lang="ar" dir="rtl">
                {section.ayahs.map((ayah) => (
                  <span key={ayah.aya}>
                    {marker(section.surah.number, ayah.aya)}
                    {ayah.text}
                    <AyahStar n={ayah.aya} />{" "}
                  </span>
                ))}
              </p>
              <div
                style={{ borderTop: "1px solid var(--noor-border-soft)", margin: "1.5rem 0" }}
                aria-hidden="true"
              />
              <ReadingTranslationFlow
                surah={section.surah.number}
                ayat={section.ayahs.map((a) => a.aya)}
              />
            </section>
          ))}
          <div data-juz-end />
        </div>

        {/* Mushaf: a bordered page with continuous Arabic only per section */}
        <div className="mode-reading-tr">
          <div className="mushaf-page">
            {sections.map((section) => (
              <section key={section.surah.number}>
                <header className="mushaf-surah-head">
                  <span className="name-ar arabic" lang="ar" dir="rtl">
                    {section.surah.name}
                  </span>
                  <span className="sub">
                    {section.surah.transliteration} · {section.surah.englishName}
                  </span>
                </header>
                {section.showBismillah && (
                  <p className="basmala arabic" lang="ar" dir="rtl">
                    {bismillah}
                  </p>
                )}
                <p className="mushaf arabic" lang="ar" dir="rtl">
                  {section.ayahs.map((ayah) => (
                    <span key={ayah.aya}>
                      {marker(section.surah.number, ayah.aya)}
                      {ayah.text}
                      <AyahStar n={ayah.aya} />{" "}
                    </span>
                  ))}
                </p>
              </section>
            ))}
          </div>
          <div data-juz-end />
        </div>

        <nav className="reader-nav">
          {n > 1 ? (
            <Link href={`/juz/${n - 1}`}>
              <T k="juz.prev" />
            </Link>
          ) : (
            <span />
          )}
          {n < TOTAL_JUZ ? (
            <Link href={`/juz/${n + 1}`}>
              <T k="juz.next" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
        <p className="foot">
          <T k="src.arabicData" />
        </p>
      </div>
    </>
  );
}
