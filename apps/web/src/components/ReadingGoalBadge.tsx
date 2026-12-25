"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { computeStreak, goalMet } from "@ummahlibrary/core";
import { READING_EVENT, readReadingState, today } from "../lib/reading-goals";
import { useT } from "../i18n/I18nProvider";

/** Home badge: today's streak and progress toward the daily reading goal. */
export function ReadingGoalBadge() {
  const t = useT();
  const [state, setState] = useState<{ streak: number; pages: number; goal: number } | null>(null);

  useEffect(() => {
    const update = () =>
      void readReadingState().then((s) =>
        setState({
          streak: computeStreak(s.activeDates, today()),
          pages: s.pagesToday,
          goal: s.goal,
        }),
      );
    update();
    window.addEventListener(READING_EVENT, update);
    return () => window.removeEventListener(READING_EVENT, update);
  }, []);

  if (!state) return null;
  const done = goalMet(state.pages, state.goal);

  return (
    <Link href="/goals" className="reading-badge" title={t("badge.label")}>
      <span className="reading-badge-streak">🔥 {state.streak}</span>
      <span className={done ? "reading-badge-goal reading-badge-goal--done" : "reading-badge-goal"}>
        {done ? t("badge.met") : `${state.pages}/${state.goal} pages today`}
      </span>
    </Link>
  );
}
