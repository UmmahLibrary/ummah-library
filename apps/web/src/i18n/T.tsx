"use client";

import { useIntl } from "./I18nProvider";
import type { FmtVars } from "./format";
import type { MessageKey } from "./messages";

/** One catalogue string, for server components, which cannot call `useT()`. */
export function T({ k, vars }: { k: MessageKey; vars?: FmtVars }) {
  const { t, tf } = useIntl();
  return <>{vars ? tf(k, vars) : t(k)}</>;
}
