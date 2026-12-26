/**
 * The privacy policy — a single, framework-free source of truth so the web page
 * (`apps/web/src/app/privacy`) and the mobile screen render identical text and
 * can't drift. Pure data, no I/O. `**bold**` marks emphasis; a plain email
 * address in a paragraph is rendered as a mailto link by each platform.
 */

export const PRIVACY_UPDATED = "26 December 2026";
export const PRIVACY_CONTACT_EMAIL = "ummahlibrary@outlook.com";

export interface PrivacySection {
  heading: string;
  /** Paragraphs of body text (rendered before the list). */
  body: string[];
  /** Optional bullet list rendered after the paragraphs. */
  list?: string[];
}

export const PRIVACY_INTRO =
  "Ummah Library is **local-first**. We don’t ask you to create an account, and we don’t keep a " +
  "copy of your data on our servers. Almost everything happens on your own device. This policy " +
  "explains the few times information leaves it, and why.";

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    heading: "Your data stays on your device",
    body: [
      "Bookmarks, reading goals, Hifz (memorization) progress, the tasbih counter, your prayer " +
        "log, reading plans, and app settings are all stored locally on your device using your " +
        "browser’s storage (on the web) or on-device app storage (on mobile). We have no account " +
        "system and no database of users — by default, that data is never sent to us and we " +
        "cannot see it (see **Cross-device sync** below for the one opt-in exception). " +
        "You can export or erase it at any time from **Settings → Data**.",
    ],
  },
  {
    heading: "Cross-device sync (optional)",
    body: [
      "If you turn on **Sync across devices** in Settings, some of your data does reach our " +
        "servers — but only as ciphertext we can't read. Turning sync on generates a recovery " +
        "phrase on your device, which derives an anonymous account identifier and an encryption " +
        "key that never leaves the device. Your data is encrypted on your device before it's " +
        "sent, and our server stores only that ciphertext under the anonymous identifier — it " +
        "can't read your data, and it can't even tell which app features you use.",
    ],
    list: [
      "**What can sync:** bookmarks, reading and reciter preferences, your last-read position, " +
        "prayer-calculation settings (including saved coordinates), notes on verses, and your " +
        "worship logs — including the prayer, fasting make-up (qaḍāʾ), and menstrual cycle " +
        "(ḥayḍ) logs if you keep them — and Hifz (memorization) progress.",
      "**Recovery is on you:** there's no password reset. If you lose your recovery phrase, " +
        "that encrypted data can't be recovered — by us or by you.",
      "**Turning sync off** stops your device from syncing further changes; it does not " +
        "currently delete data already stored on the server for that account.",
    ],
  },
  {
    heading: "Location",
    body: [
      "Location is used only for **Prayer Times**, **Qibla** and **Nearby Mosques**, and only with " +
        "your permission. The app never reads your location in the background. Your coordinates are " +
        "saved on your device so these screens can reuse them.",
    ],
    list: [
      "**Prayer Times:** your coordinates are sent to our prayer-times endpoint to calculate the " +
        "day’s ṣalāh times for your location, including the times shown on the home and Ramaḍān screens and used for reminders. They are used for that calculation only and are not " +
        "linked to any account, shared or sold. Our hosting provider, Vercel, records each request, " +
        "including the coordinates, in short-term server logs, and may keep the reply in its cache " +
        "for up to a day.",
      "**Qibla:** the direction to the Kaaba is computed entirely on your device. This calculation " +
        "sends your coordinates nowhere.",
      "**Nearby Mosques:** your coordinates and search radius are sent to our server, which sends " +
        "them on to OpenStreetMap’s Overpass service to find mosques around you. We don’t save them " +
        "in a database or link them to any account. The same Vercel server logs and day-long cache " +
        "as for Prayer Times apply.",
    ],
  },
  {
    heading: "Content we fetch",
    body: [
      "To show you the Qur’ān, translations, tafsīr, and recitation audio, the app requests that " +
        "content from our servers and from third-party content providers and CDNs (including " +
        "quran.com, everyayah.com, and jsDelivr). Like any web request, these carry standard " +
        "technical information such as your IP address. We don’t use this to build a profile of you.",
    ],
  },
  {
    heading: "No tracking, no ads",
    body: [
      "We don’t use analytics or tracking SDKs, we don’t set advertising cookies, and we don’t " +
        "show ads. The app is free and ad-free.",
    ],
  },
  {
    heading: "Children",
    body: [
      "Ummah Library is suitable for all ages and does not knowingly collect personal information " +
        "from anyone, including children.",
    ],
  },
  {
    heading: "Open source",
    body: [
      "Ummah Library is free and open source, licensed under AGPL-3.0. You can review exactly how " +
        "it handles data in the source code.",
    ],
  },
  {
    heading: "Changes & contact",
    body: [
      "If this policy changes, we’ll update the date below. Questions about privacy can be sent to " +
        `${PRIVACY_CONTACT_EMAIL}.`,
    ],
  },
];
