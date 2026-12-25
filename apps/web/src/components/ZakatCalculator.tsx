"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  type NisabBasis,
  ZAKAT_ASSET_CATEGORIES,
  calculateZakat,
  parseAmount,
  sanitizeAmountInput,
} from "@ummahlibrary/core";
import { N, Khatam } from "@ummahlibrary/ui";
import { readZakat, writeZakat } from "../lib/zakat-store";
import { useIntl, useT } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/messages";

const lcard = { background: N.card, border: `1px solid ${N.border}`, borderRadius: 16 } as const;

interface State {
  currency: string;
  goldPricePerGram: string;
  silverPricePerGram: string;
  nisabBasis: NisabBasis;
  assets: Record<string, string>;
  liabilities: string;
}

const EMPTY_ASSETS = Object.fromEntries(ZAKAT_ASSET_CATEGORIES.map((c) => [c.id, ""]));

const DEFAULT_STATE: State = {
  currency: "$",
  goldPricePerGram: "",
  silverPricePerGram: "",
  nisabBasis: "silver",
  assets: { ...EMPTY_ASSETS },
  liabilities: "",
};

// Typed amounts in any interface language: "10,000", "1.000,50", "١٠٠٠٠".
const num = parseAmount;

/** Strip digits from the currency symbol field — a symbol/code ("$", "AED") never
 *  contains one, and allowing digits here let a stray one silently fuse into the
 *  displayed totals (money() concatenates currency + amount with no separator). */
function sanitizeCurrency(s: string): string {
  return s.replace(/[0-9٠-٩۰-۹]/g, "");
}

/** Digits (Western or Arabic-Indic), "." and "," while typing — no minus sign:
 *  wealth/price amounts can't be negative, and a mistyped "-" used to vanish
 *  from the totals with no explanation. `num`/`parseAmount` reads the result. */
const sanitizeAmount = sanitizeAmountInput;

const sectionLabel = {
  fontSize: 12,
  letterSpacing: 1,
  textTransform: "uppercase",
  color: N.faint,
  fontWeight: 700,
  fontFamily: N.ui,
} as const;

function Field({
  label,
  hint,
  prefix,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  prefix?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 13.5,
          color: N.muted,
          marginBottom: 6,
          gap: 8,
          fontFamily: N.ui,
        }}
      >
        <label htmlFor={id}>{label}</label>
        {hint && (
          <span id={`${id}-hint`} style={{ color: N.faint, fontSize: 12, textAlign: "right" }}>
            {hint}
          </span>
        )}
      </div>
      <div
        className="noor-field"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          ...lcard,
          padding: "0 14px",
          height: 46,
        }}
      >
        {prefix && <span style={{ color: N.faint, fontSize: 15 }}>{prefix}</span>}
        <input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          inputMode="decimal"
          placeholder={placeholder ?? "0"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            background: "none",
            border: "none",
            outline: "none",
            color: N.fg,
            fontFamily: N.ui,
            fontSize: 16,
            width: "100%",
          }}
        />
      </div>
    </div>
  );
}

function Row({
  k,
  val,
  strong,
  faint,
}: {
  k: string;
  val: string;
  strong?: boolean;
  faint?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "6px 0",
        fontSize: strong ? 16 : 14,
        color: faint ? N.faint : N.muted,
        fontFamily: N.ui,
      }}
    >
      <span>{k}</span>
      <span
        style={{ fontWeight: strong ? 800 : 600, color: strong ? N.fg : faint ? N.faint : N.fg }}
      >
        {val}
      </span>
    </div>
  );
}

export function ZakatCalculator() {
  const t = useT();
  const { tf } = useIntl();
  const [state, setState] = useState<State>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const saved = readZakat() as Partial<State> | null;
    if (saved) {
      setState({
        ...DEFAULT_STATE,
        ...saved,
        // Self-heal a currency value saved before sanitizeCurrency existed — a
        // stray digit in it used to silently fuse into the displayed totals.
        currency:
          sanitizeCurrency(saved.currency ?? DEFAULT_STATE.currency) || DEFAULT_STATE.currency,
        assets: { ...EMPTY_ASSETS, ...(saved.assets ?? {}) },
      });
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    writeZakat(state);
  }, [state, loaded]);

  const result = useMemo(
    () =>
      calculateZakat({
        assets: Object.fromEntries(
          ZAKAT_ASSET_CATEGORIES.map((c) => [c.id, num(state.assets[c.id] ?? "")]),
        ),
        liabilities: num(state.liabilities),
        nisabBasis: state.nisabBasis,
        goldPricePerGram: num(state.goldPricePerGram),
        silverPricePerGram: num(state.silverPricePerGram),
      }),
    [state],
  );

  const money = (n: number) => {
    const symbol = sanitizeCurrency(state.currency) || DEFAULT_STATE.currency;
    return `${symbol}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const havePrices = num(state.goldPricePerGram) > 0 && num(state.silverPricePerGram) > 0;

  function setAsset(id: string, value: string) {
    setState((s) => ({ ...s, assets: { ...s.assets, [id]: sanitizeAmount(value) } }));
  }
  // "Reset amounts" clears what it says — the entered wealth figures — and
  // leaves currency, gold/silver prices, and the niṣāb basis alone; a user
  // recalculating for a new scenario shouldn't lose prices they looked up.
  function reset() {
    setState((s) => ({ ...s, assets: { ...EMPTY_ASSETS }, liabilities: "" }));
  }

  return (
    <div>
      {/* Educational disclaimer */}
      <div
        style={{
          ...lcard,
          borderLeft: `3px solid ${N.gold}`,
          padding: "16px 18px",
          marginBottom: 24,
          fontSize: 13.5,
          lineHeight: 1.65,
          color: N.muted,
          fontFamily: N.ui,
        }}
      >
        <strong style={{ color: N.fg }}>{t("zakat.notFatwa")}</strong> {t("zakat.intro1")}{" "}
        <em>{t("zakat.monetary")}</em> {t("zakat.intro2")} <em>{t("zakat.not")}</em>{" "}
        {t("zakat.intro3")}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px,1fr))",
          gap: 24,
          alignItems: "start",
        }}
      >
        {/* Inputs */}
        <div>
          <div style={{ ...sectionLabel, marginBottom: 14 }}>{t("zakat.nisab")}</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(120px,1fr))",
              gap: 10,
            }}
          >
            <Field
              label={t("zakat.currency")}
              value={state.currency}
              onChange={(v) =>
                setState((s) => ({ ...s, currency: sanitizeCurrency(v).slice(0, 4) }))
              }
              placeholder="$"
            />
            <Field
              label={t("zakat.goldGram")}
              placeholder={tf("ui.example", { value: "75" })}
              value={state.goldPricePerGram}
              onChange={(v) => setState((s) => ({ ...s, goldPricePerGram: sanitizeAmount(v) }))}
            />
            <Field
              label={t("zakat.silverGram")}
              placeholder={tf("ui.example", { value: "0.85" })}
              value={state.silverPricePerGram}
              onChange={(v) => setState((s) => ({ ...s, silverPricePerGram: sanitizeAmount(v) }))}
            />
          </div>
          <div style={{ fontSize: 13.5, color: N.muted, margin: "2px 0 8px", fontFamily: N.ui }}>
            {t("zakat.basis")}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            {(["silver", "gold"] as NisabBasis[]).map((b) => {
              const active = b === state.nisabBasis;
              return (
                <button
                  key={b}
                  onClick={() => setState((s) => ({ ...s, nisabBasis: b }))}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 999,
                    border: `1px solid ${active ? N.gold : N.border}`,
                    background: active ? N.goldSoft : "transparent",
                    color: active ? N.gold : N.muted,
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: N.ui,
                  }}
                >
                  {b === "silver" ? t("zakat.silverLower") : t("zakat.goldHigher")}
                </button>
              );
            })}
          </div>
          <p
            style={{
              fontSize: 12.5,
              color: N.faint,
              lineHeight: 1.6,
              margin: "0 0 20px",
              fontFamily: N.ui,
            }}
          >
            {t("zakat.charities")} <strong>{t("zakat.silverWord")}</strong>{" "}
            {t("zakat.charitiesWhy")}
          </p>

          <div style={{ ...sectionLabel, margin: "0 0 14px" }}>{t("zakat.assets")}</div>
          {ZAKAT_ASSET_CATEGORIES.map((c) => (
            <Field
              key={c.id}
              label={t(`zakatf.${c.id}.label` as MessageKey)}
              hint={t(`zakatf.${c.id}.hint` as MessageKey)}
              prefix={state.currency}
              value={state.assets[c.id] ?? ""}
              onChange={(v) => setAsset(c.id, v)}
            />
          ))}

          <div style={{ ...sectionLabel, margin: "20px 0 14px" }}>{t("zakat.deductions")}</div>
          <Field
            label={t("zakat.liabilities")}
            hint={t("zakat.debts")}
            prefix={state.currency}
            value={state.liabilities}
            onChange={(v) => setState((s) => ({ ...s, liabilities: sanitizeAmount(v) }))}
          />
        </div>

        {/* Sticky summary */}
        <div style={{ position: "sticky", top: 0 }}>
          <div
            className="noor-clip"
            style={{
              ...lcard,
              padding: 26,
              background: `linear-gradient(135deg, ${N.cardHi}, ${N.card})`,
              position: "relative",
            }}
          >
            <div style={{ position: "absolute", right: -34, bottom: -40, pointerEvents: "none" }}>
              <Khatam size={150} color={N.gold} opacity={0.08} sw={1.1} />
            </div>
            <div style={{ ...sectionLabel }}>{t("zakat.due")}</div>
            <div
              style={{
                fontSize: 46,
                fontWeight: 800,
                color: N.gold,
                letterSpacing: -1.5,
                margin: "8px 0 4px",
                fontFamily: N.ui,
              }}
            >
              {havePrices ? money(result.zakatDue) : "—"}
            </div>
            <div
              style={{
                fontSize: 13.5,
                color: result.meetsNisab ? N.muted : N.faint,
                fontFamily: N.ui,
                lineHeight: 1.5,
              }}
            >
              {!havePrices
                ? t("zakat.enterPrices")
                : result.meetsNisab
                  ? t("zakat.payable")
                  : tf("zakat.below", {
                      basis: t(
                        state.nisabBasis === "gold" ? "zakat.basisGold" : "zakat.basisSilver",
                      ),
                    })}
            </div>
            <div style={{ height: 1, background: N.borderSoft, margin: "20px 0" }} />
            <Row k={t("zakat.totalAssets")} val={money(result.totalAssets)} />
            <Row k={t("zakat.lessLiab")} val={`– ${money(num(state.liabilities))}`} />
            <Row k={t("zakat.netZakatable")} val={money(result.netWealth)} strong />
            <Row
              k={`${t("zakat.nisab")} (${t(state.nisabBasis === "gold" ? "zakat.basisGold" : "zakat.basisSilver")})`}
              val={havePrices ? money(result.nisab) : "—"}
              faint
            />
            <button
              onClick={reset}
              style={{
                marginTop: 18,
                width: "100%",
                padding: "10px 14px",
                borderRadius: 11,
                background: N.bg,
                border: `1px solid ${N.borderSoft}`,
                color: N.muted,
                fontSize: 13.5,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: N.ui,
              }}
            >
              {t("zakat.reset")}
            </button>
            <p
              style={{
                fontSize: 12,
                color: N.faint,
                lineHeight: 1.5,
                margin: "14px 0 0",
                fontFamily: N.ui,
              }}
            >
              {t("zakat.local")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
