/**
 * Reading-plan text in the interface language. The catalogue and schedule maths
 * in `core` carry English labels; these rebuild them from the same data.
 */
import { type DayPortion, type PlanTemplate, ordinalToRef } from "@ummahlibrary/core";
import type { Intl18n } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";
import { MESSAGES } from "../i18n/messages";

type Field = "name" | "tag" | "len" | "desc";

/** A bundled plan's field; a reader's own plan keeps what was stored. */
export function planText({ t }: Intl18n, template: PlanTemplate, field: Field): string {
  const key = `plan.${template.id}.${field}`;
  return template.id !== "custom" && key in MESSAGES.en ? t(key as MessageKey) : template[field];
}

export function portionText({ tf, t, num }: Intl18n, p: DayPortion): string {
  if (p.empty) return t("plan.nothing");
  const n = (i: number) => {
    if (p.unit !== "ayah") return num(i);
    const r = ordinalToRef(i);
    return `${r.sura}:${r.aya}`;
  };
  if (p.count === 1) return tf(`unit.${p.unit}`, { n: n(p.fromUnit) });
  // A listed day (sūrahs 36, 55…) isn't a range; core's label already names each.
  if (p.toUnit - p.fromUnit + 1 !== p.count) return p.label;
  return tf(`unit.${p.unit}Range`, { range: `${n(p.fromUnit)}–${n(p.toUnit)}` });
}

export function portionTime({ tf }: Intl18n, p: DayPortion): string {
  const minutes = /\d+/.exec(p.est)?.[0];
  return minutes ? tf("plan.minutes", { n: Number(minutes) }) : p.est;
}

const ERRORS: Record<string, MessageKey> = {
  "Choose at least one portion to read.": "plan.errEmpty",
  "Read at least one unit per day.": "plan.errPace",
  "Pick a valid end date.": "plan.errDate",
  "The end date can’t be before the start date.": "plan.errBefore",
};

export function planError({ t }: Intl18n, message: string): string {
  const key = ERRORS[message];
  return key ? t(key) : message;
}
