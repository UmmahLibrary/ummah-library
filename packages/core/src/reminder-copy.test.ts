import { describe, expect, it } from "vitest";
import { ISLAMIC_EVENTS } from "./islamic-events";
import { OBLIGATORY_PRAYERS } from "./prayer";
import { PLAN_TEMPLATES } from "./reading-plans";
import {
  adhkarReminderText,
  islamicEventReminderText,
  planReminderText,
  prayerReminderText,
  reminderLocale,
  sunnahFastReminderText,
  type ReminderLocale,
  type ReminderText,
} from "./reminder-copy";

const TRANSLATED: ReminderLocale[] = ["ar", "ur", "bn", "id", "tr"];

/** Every reminder the app can send, in one language. */
function everyReminder(locale: ReminderLocale): ReminderText[] {
  const units = ["juz", "hizb", "page", "surah", "ayah"] as const;
  return [
    adhkarReminderText("morning", locale),
    adhkarReminderText("evening", locale),
    ...OBLIGATORY_PRAYERS.map((p) => prayerReminderText(p, locale)),
    ...(["white-day", "monday", "thursday"] as const).map((kind) =>
      sunnahFastReminderText({ kind, name: "English fast" }, locale),
    ),
    ...ISLAMIC_EVENTS.map((e) => islamicEventReminderText(e, locale)),
    ...PLAN_TEMPLATES.flatMap((t) => [
      planReminderText(t, { kind: "done" }, locale),
      ...units.map((unit) => planReminderText(t, { kind: "behind", unit, count: 3 }, locale)),
      ...units.map((unit) => planReminderText(t, { kind: "today", unit, count: 1 }, locale)),
    ]),
  ];
}

describe("reminder copy", () => {
  it("fills every placeholder in every language", () => {
    for (const locale of ["en", ...TRANSLATED] as const) {
      for (const { title, body } of everyReminder(locale)) {
        expect(`${title} ${body}`).not.toMatch(/[{}]|undefined/);
      }
    }
  });

  it("leaves no English name behind in a translated reminder", () => {
    const english = [
      ...ISLAMIC_EVENTS.map((e) => e.name),
      ...PLAN_TEMPLATES.map((t) => t.name),
      "English fast",
    ];
    for (const locale of TRANSLATED) {
      for (const { title } of everyReminder(locale)) {
        for (const name of english) expect(title).not.toContain(name);
      }
    }
  });

  it("counts in the language's own digits", () => {
    const template = PLAN_TEMPLATES[0]!;
    const state = { kind: "today", unit: "page", count: 4 } as const;
    expect(planReminderText(template, state).body).toContain("4 pages today");
    expect(planReminderText(template, state, "ar").body).toContain("٤");
  });

  it("reads an unknown or missing language as English", () => {
    expect(reminderLocale("ur")).toBe("ur");
    expect(reminderLocale("fr")).toBe("en");
    expect(reminderLocale(undefined)).toBe("en");
  });
});
