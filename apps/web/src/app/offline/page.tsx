import Link from "next/link";
import { T } from "../../i18n/T";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div style={{ textAlign: "center", padding: "5rem clamp(16px,4vw,36px)" }}>
      <h1 style={{ fontSize: "1.5rem" }}>
        <T k="off.title" />
      </h1>
      <p style={{ color: "var(--muted)" }}>
        <T k="off.text" />
      </p>
      <p style={{ marginTop: "2rem" }}>
        <Link href="/" className="back-link">
          <T k="off.back" />
        </Link>
      </p>
    </div>
  );
}
