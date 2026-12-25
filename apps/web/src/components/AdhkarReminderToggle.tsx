"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { nextAdhkarReminder } from "@ummahlibrary/core";
import {
  ensureTodaysTimings,
  readCoords,
  remindersEnabled,
  setRemindersEnabled,
} from "../lib/adhkar-reminders";
import { WebNotifier } from "../lib/web-notifier";
import { useIntl, useT } from "../i18n/I18nProvider";

const notifier = new WebNotifier();

export function AdhkarReminderToggle() {
  const t = useT();
  const { tf } = useIntl();
  const [enabled, setEnabled] = useState(false);
  const [hasCoords, setHasCoords] = useState(true);
  // Kept as data and worded at render, so it follows the interface language.
  const [next, setNext] = useState<{ morning: boolean; at: Date } | "done" | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void Promise.all([remindersEnabled(), readCoords()]).then(([on, coords]) => {
      setEnabled(on);
      setHasCoords(coords !== null);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!enabled) {
      setNext(null);
      return;
    }
    let cancelled = false;
    void ensureTodaysTimings().then((timings) => {
      if (cancelled || !timings) return;
      const next = nextAdhkarReminder(timings, new Date());
      // Guard a polar-empty timing: an invalid next.at must not render "Invalid Date".
      setNext(
        next && !Number.isNaN(new Date(next.at).getTime())
          ? { morning: next.occasion === "morning", at: new Date(next.at) }
          : "done",
      );
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  async function toggle() {
    if (!enabled) {
      if (notifier.permission() === "default") {
        // Ask through the port; the in-app banner still works if it's declined.
        await notifier.requestPermission();
      }
      await setRemindersEnabled(true);
      setEnabled(true);
      setHasCoords((await readCoords()) !== null);
    } else {
      await setRemindersEnabled(false);
      setEnabled(false);
    }
  }

  if (!ready) return null;

  const nextLabel =
    next === null
      ? null
      : next === "done"
        ? t("adhkarRem.done")
        : tf(next.morning ? "adhkarRem.nextMorning" : "adhkarRem.nextEvening", {
            time: next.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          });

  return (
    <div className="adhkar-remind-box">
      <div className="adhkar-remind-row">
        <div>
          <strong>{t("adhkarRem.title")}</strong>
          <p className="hifz-muted adhkar-remind-note">{t("adhkarRem.note")}</p>
        </div>
        <button
          type="button"
          className={enabled ? "chip chip--active" : "chip"}
          aria-pressed={enabled}
          onClick={toggle}
        >
          {enabled ? t("adhkarRem.on") : t("adhkarRem.off")}
        </button>
      </div>
      {enabled && !hasCoords && (
        <p className="hifz-muted">
          {t("adhkarRem.setOn")} <Link href="/prayer-times">{t("adhkarRem.prayerTimes")}</Link>{" "}
          {t("adhkarRem.soKnow")}
        </p>
      )}
      {enabled && hasCoords && nextLabel && (
        <p className="hifz-muted adhkar-remind-next">{nextLabel}</p>
      )}
      {/* Same notice as plan reminders: "On" with blocked notifications only
          shows the in-app banner, which isn't what most people expect. */}
      {enabled && notifier.permission() === "denied" && (
        <p className="hifz-muted" role="status">
          {t("ui.notifBlocked")}
        </p>
      )}
    </div>
  );
}
