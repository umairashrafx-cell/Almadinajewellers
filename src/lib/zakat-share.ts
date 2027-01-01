import type { Translate } from "@/lib/i18n";
import { formatRateDate, type RateSnapshot, type WeightUnit } from "@/lib/rates";
import type { ZakatCardInput } from "@/lib/share-card";
import { formatPKR } from "@/lib/site";
import type { ZakatKey } from "@/lib/strings/zakat";

import { GOLD_NISAB_TOLA, SILVER_NISAB_TOLA, readAmount, type ZakatResult } from "./zakat";
import { ZAKAT_AYAH } from "./zakat-ayah";

/**
 * A zakat sum said back in words, and as the figures on its picture.
 *
 * Shared by the website's page and the app's screen, so the same sum sent from
 * either reads the same.
 */

/** A weight as it was typed into the form. */
export type TypedWeight = { amount: string; unit: WeightUnit };

/**
 * Which nisab the sum was measured against, for the small print under the
 * zakat figure.
 *
 * Only the threshold, not the reasoning: the owner asked for the screen to
 * carry figures rather than explanations, and for the nisab to sit outside the
 * list of what somebody owns (25 November 2026). zakat.ts still says why each
 * nisab applies.
 */
export function nisabLabel(result: ZakatResult, t: Translate<ZakatKey>): string {
  return result.nisab.metal === "silver"
    ? t("zakat.nisabSilver", { tola: SILVER_NISAB_TOLA })
    : t("zakat.nisabGold", { tola: GOLD_NISAB_TOLA });
}

/** "7.5 tola 22K · 10 tola silver", as the weights were typed. */
export function describeMetal(
  gold: readonly (TypedWeight & { purity: string })[],
  silver: TypedWeight,
  t: Translate<ZakatKey>,
): string {
  const parts = gold
    .filter((row) => readAmount(row.amount) > 0)
    .map((row) => `${weight(readAmount(row.amount), row.unit, t)} ${row.purity}`);
  const silverAmount = readAmount(silver.amount);
  if (silverAmount > 0) {
    parts.push(`${weight(silverAmount, silver.unit, t)} ${t("zakat.msg.silverWord")}`);
  }
  return parts.length ? parts.join(" · ") : t("zakat.msg.none2");
}

function weight(amount: number, unit: WeightUnit, t: Translate<ZakatKey>): string {
  if (t.lang === "ur") {
    return `${Number(amount.toFixed(3))} ${unit === "g" ? t("zakat.gramsWord") : t("zakat.tolaWord")}`;
  }
  return `${Number(amount.toFixed(3))} ${unit === "g" ? "g" : "tola"}`;
}

/** The result in words, for WhatsApp or wherever it is going. */
export function zakatMessage(
  result: ZakatResult,
  snapshot: RateSnapshot,
  metalText: string,
  t: Translate<ZakatKey>,
  shop: string,
  /** Where it was worked out: the app, or the page on the website. */
  closing: string,
): string {
  const nisabName =
    result.nisab.metal === "silver"
      ? t("zakat.msg.nisabSilver", { tola: SILVER_NISAB_TOLA })
      : t("zakat.msg.nisabGold", { tola: GOLD_NISAB_TOLA });

  return [
    t("zakat.msg.title", { shop }),
    t("zakat.msg.metal", {
      metal: metalText,
      value: formatPKR(result.goldValue + result.silverValue),
    }),
    t("zakat.msg.money", { value: formatPKR(result.moneyValue) }),
    result.debts > 0 ? t("zakat.msg.debts", { value: formatPKR(result.debts) }) : null,
    t("zakat.msg.wealth", { value: formatPKR(result.net) }),
    t("zakat.msg.nisab", { name: nisabName, value: formatPKR(result.nisab.value) }),
    result.meetsNisab
      ? t("zakat.msg.due", { value: formatPKR(result.zakat) })
      : t("zakat.msg.none"),
    "",
    t("zakat.msg.rate", { date: formatRateDate(snapshot.date, t.lang) }),
    "",
    ZAKAT_AYAH.arabic,
    ZAKAT_AYAH.urdu,
    `(${ZAKAT_AYAH.referenceUrdu} · ${ZAKAT_AYAH.reference})`,
    "",
    closing,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

/** What renderZakatCard draws for a result. English, like every share card. */
export function zakatCard(
  result: ZakatResult,
  snapshot: RateSnapshot,
  metalText: string,
): ZakatCardInput {
  return {
    rateDate: snapshot.date,
    metalText,
    metalValue: result.goldValue + result.silverValue,
    moneyValue: result.moneyValue,
    moneyNote: result.debts > 0 ? `Less debts ${formatPKR(result.debts)}` : "No debts entered",
    zakat: result.zakat,
    label: result.meetsNisab ? "Zakat due" : "No zakat due",
    workings: result.meetsNisab
      ? `2.5% of ${formatPKR(result.net)}`
      : `Below the nisab of ${formatPKR(result.nisab.value)}`,
    note: `${result.nisab.metal === "silver" ? "Silver" : "Gold"} nisab · An estimate, a scholar has the last word`,
    ayah: ZAKAT_AYAH,
  };
}
