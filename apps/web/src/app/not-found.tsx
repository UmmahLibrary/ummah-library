import type { Metadata } from "next";
import Link from "next/link";
import { T } from "../i18n/T";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <header className="reader-head" style={{ marginTop: "2rem" }}>
        <div className="name-ar arabic" lang="ar" dir="rtl" style={{ fontSize: "3rem" }}>
          ٤٠٤
        </div>
        <h1 className="name-en">
          <T k="nf.title" />
        </h1>
        <div className="sub">
          <T k="nf.text" />
        </div>
      </header>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
        <Link href="/" className="audio-play" style={{ textDecoration: "none" }}>
          <T k="nf.home" />
        </Link>
        <Link href="/search" className="chip">
          <T k="nf.search" />
        </Link>
      </div>
    </>
  );
}
