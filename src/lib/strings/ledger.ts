import type { Lang } from "@/lib/i18n";
import {
  LEDGER_KIND_INFO,
  METAL_WORDS,
  PIN_LENGTH,
  type LedgerKind,
  type Metal,
} from "@/lib/customers";
import { dateLocale } from "@/lib/i18n";

/**
 * The customer's own ledger in Urdu script.
 *
 * The ledger screens were already written in the shop's spoken Urdu, in Latin
 * letters ("Mera hisaab", "Baqaya"), because that is how the owner and his
 * customers text each other. English mode keeps those words exactly as they
 * were; Urdu mode writes the same words in Urdu script. So each pair below is
 * Roman Urdu then Urdu, not English then Urdu.
 */

const KIND_UR: Record<LedgerKind, string> = {
  sale: "فروخت",
  purchase: "دکان نے خریدا",
  charge: "بنوائی / مرمت",
  deduction: "کاٹ",
  payment: "وصولی",
  payout: "ادائیگی",
  discount: "رعایت",
  gold_in: "سونا جمع",
  gold_out: "سونا واپس",
  silver_in: "چاندی جمع",
  silver_out: "چاندی واپس",
};

const METAL_UR: Record<Metal, string> = { gold: "سونا", silver: "چاندی" };

/** The piece categories the counter picks from, as the customer reads them. */
const PIECE_UR: Record<string, string> = {
  Bangles: "چوڑیاں",
  Ring: "انگوٹھی",
  Chain: "چین",
  Set: "سیٹ",
  Tops: "ٹاپس",
  Locket: "لاکٹ",
  Bracelet: "بریسلیٹ",
  Pathoor: "پتھور",
  Zewar: "زیور",
  Repair: "مرمت",
  Other: "دیگر",
  Chandi: "چاندی",
};

/** The sign-in and ledger failures, which the library writes in Roman Urdu. */
const PROBLEM_UR: Record<string, string> = {
  "Mobile number theek nahi lag raha.": "موبائل نمبر ٹھیک نہیں لگ رہا۔",
  "Bohat zyada koshishein. Thori dair baad dobara try karein.":
    "بہت زیادہ کوششیں۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
  "Number ya PIN theek nahi. Dukaan se tasdeeq karwa lein.":
    "نمبر یا PIN ٹھیک نہیں۔ دکان سے تصدیق کروا لیں۔",

  // My Gold Portfolio: src/lib/portfolio-account.ts
  "Number ya PIN theek nahi.": "نمبر یا PIN ٹھیک نہیں۔",
  [`PIN ${PIN_LENGTH} hindson ka hona chahiye.`]: `PIN ${PIN_LENGTH} ہندسوں کا ہونا چاہیے۔`,
  "Is number ka account pehle se hai. Sign in karein.":
    "اس نمبر کا اکاؤنٹ پہلے سے ہے۔ سائن ان کریں۔",
  "Abhi bohat log account bana rahe hain. Thori dair baad try karein.":
    "ابھی بہت لوگ اکاؤنٹ بنا رہے ہیں۔ تھوڑی دیر بعد کوشش کریں۔",
  "Account nahi ban saka. Thori dair baad dobara try karein.":
    "اکاؤنٹ نہیں بن سکا۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
  "Account ban gaya hai. Apne number aur PIN se sign in karein.":
    "اکاؤنٹ بن گیا ہے۔ اپنے نمبر اور PIN سے سائن ان کریں۔",
  "Dukaan tak nahi pohanch sake. Internet check kar ke dobara try karein.":
    "دکان تک نہیں پہنچ سکے۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔",
  "Dobara sign in kar ke phir delete karein.": "دوبارہ سائن ان کر کے پھر ختم کریں۔",
  "Delete nahi ho saka. Thori dair baad dobara try karein.":
    "ختم نہیں ہو سکا۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
  "Save nahi hua. Internet check kar ke dobara try karein.":
    "محفوظ نہیں ہوا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔",
  "Itna sona aap ke paas nahi hai.": "اتنا سونا آپ کے پاس نہیں ہے۔",
  "Aane wali tareekh ki entry nahi ho sakti.": "آنے والی تاریخ کا اندراج نہیں ہو سکتا۔",
  "Is khareed mein se sona bech chuke hain. Pehle woh bikri theek karein.":
    "اس خریداری میں سے سونا بیچ چکے ہیں۔ پہلے وہ فروخت درست کریں۔",
  "Yeh entry ab maujood nahi.": "یہ اندراج اب موجود نہیں۔",
  "Delete nahi hua. Internet check kar ke dobara try karein.":
    "ختم نہیں ہوا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔",
};

export function kindWord(kind: LedgerKind, lang: Lang): string {
  return lang === "ur" ? KIND_UR[kind] : LEDGER_KIND_INFO[kind].urdu;
}

export function metalWord(metal: Metal, lang: Lang): string {
  return lang === "ur" ? METAL_UR[metal] : METAL_WORDS[metal].urdu;
}

export function pieceWord(value: string, lang: Lang): string {
  return lang === "ur" ? (PIECE_UR[value] ?? value) : value;
}

export function ledgerProblem(message: string, lang: Lang): string {
  return lang === "ur" ? (PROBLEM_UR[message] ?? message) : message;
}

/** A weight the library wrote with "tola" and "g", with Urdu units. */
export function weightWords(text: string, lang: Lang): string {
  return lang === "ur" ? text.replace(/\btola\b/g, "تولہ").replace(/(\d) g\b/g, "$1 گرام") : text;
}

/** "YYYY-MM-DD" as a day in a customer's book, with its year, in Urdu with
 *  Western digits: the Urdu side of ledgerDay. */
export function ledgerDayUrdu(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString(dateLocale("ur"), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "YYYY-MM-DD" as a short day, in Urdu with Western digits. */
export function dayNameUrdu(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString(dateLocale("ur"), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
