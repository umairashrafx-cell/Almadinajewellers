import { defineStrings, makeUseT } from "@/lib/i18n";

/**
 * The zakat calculator's words, on the website's page and the app's screen.
 *
 * Apart from SHARED because only one page of each needs them: in SHARED they
 * would be downloaded with every page of the website.
 */
export const ZAKAT = defineStrings({
  "zakat.title": ["Zakat calculator", "زکوٰۃ کیلکولیٹر"],
  "zakat.gold": ["Gold", "سونا"],
  "zakat.goldN": ["Gold {n}", "سونا {n}"],
  "zakat.weight": ["Weight", "وزن"],
  "zakat.purity": ["Purity", "قیراط"],
  "zakat.removeGold": ["Remove gold {n}", "سونا {n} ہٹائیں"],
  "zakat.addGold": ["Add gold of another purity", "دوسرے قیراط کا سونا شامل کریں"],
  "zakat.unpriced": [
    "One of these purities has no rate today, so it is not counted.",
    "ان میں سے ایک قیراط کا آج ریٹ نہیں، اس لیے وہ شامل نہیں کیا گیا۔",
  ],
  "zakat.silver": ["Silver", "چاندی"],
  "zakat.money": ["Money", "رقم"],
  "zakat.cash": ["Cash in hand", "ہاتھ میں نقد"],
  "zakat.savings": ["Savings", "بچت"],
  "zakat.savingsNote": [
    "In the bank, a committee or a savings scheme.",
    "بینک، کمیٹی یا کسی بچت سکیم میں۔",
  ],
  "zakat.stock": ["Business stock", "کاروبار کا مال"],
  "zakat.stockNote": ["At what it would sell for today.", "آج جتنے میں بکے، اس قیمت پر۔"],
  "zakat.owed": ["Owed to you", "آپ کا قرض جو دوسروں پر ہے"],
  "zakat.owedNote": [
    "Money lent that you expect to get back.",
    "دیا ہوا قرض جس کے واپس ملنے کی امید ہے۔",
  ],
  "zakat.liabilities": ["Liabilities", "واجبات"],
  "zakat.debts": ["Debts due now", "ابھی ادا کرنے والے قرض"],
  "zakat.debtsNote": [
    "Loans, bills and instalments you have to pay now — not the whole of a long loan.",
    "قرض، بل اور قسطیں جو ابھی ادا کرنی ہیں — لمبے قرض کی پوری رقم نہیں۔",
  ],
  "zakat.yours": ["Your zakat", "آپ کی زکوٰۃ"],
  "zakat.cashSavings": ["Cash, savings & business", "نقد، بچت اور کاروبار"],
  "zakat.lessDebts": ["Less debts", "منہا قرض"],
  "zakat.wealth": ["Wealth for zakat", "قابلِ زکوٰۃ مال"],
  "zakat.due": ["Zakat due", "واجب زکوٰۃ"],
  "zakat.noneDue": ["No zakat due", "زکوٰۃ واجب نہیں"],
  "zakat.enter": ["Enter what you own", "اپنا مال لکھیں"],
  "zakat.percent": ["2.5% of {amount}", "{amount} کا 2.5%"],
  "zakat.nisabSilver": ["Nisab {tola} tola silver", "نصاب {tola} تولہ چاندی"],
  "zakat.nisabGold": ["Nisab {tola} tola gold", "نصاب {tola} تولہ سونا"],
  "zakat.rateOf": ["Gold rate of {date}.", "{date} کا سونے کا ریٹ۔"],
  "zakat.share": ["Share this calculation", "یہ حساب بھیجیں"],
  "zakat.making": ["Making…", "بن رہی ہے…"],
  "zakat.asPicture": ["As picture", "تصویر"],
  "zakat.asText": ["As text", "تحریر"],
  "zakat.shareFailed": ["That could not be shared.", "بھیجا نہیں جا سکا۔"],
  "zakat.shareTitle": ["Zakat calculation", "زکوٰۃ کا حساب"],
  "zakat.unit": ["Unit", "اکائی"],
  "zakat.tola": ["Tola", "تولہ"],
  "zakat.grams": ["Grams", "گرام"],
  "zakat.tolaWord": ["tola", "تولہ"],
  "zakat.gramsWord": ["grams", "گرام"],
  "zakat.msg.title": ["*Zakat calculation · {shop}*", "*زکوٰۃ کا حساب · {shop}*"],
  "zakat.msg.metal": ["Gold & silver ({metal}): {value}", "سونا اور چاندی ({metal}): {value}"],
  "zakat.msg.money": ["Cash, savings & business: {value}", "نقد، بچت اور کاروبار: {value}"],
  "zakat.msg.debts": ["Less debts: {value}", "منہا قرض: {value}"],
  "zakat.msg.wealth": ["Wealth for zakat: {value}", "قابلِ زکوٰۃ مال: {value}"],
  "zakat.msg.nisab": ["Nisab ({name}): {value}", "نصاب ({name}): {value}"],
  "zakat.msg.nisabSilver": ["silver, {tola} tola", "چاندی، {tola} تولہ"],
  "zakat.msg.nisabGold": ["gold, {tola} tola", "سونا، {tola} تولہ"],
  "zakat.msg.due": ["*Zakat due: {value}* (2.5%)", "*واجب زکوٰۃ: {value}* (2.5%)"],
  "zakat.msg.none": ["*No zakat due* — below the nisab", "*زکوٰۃ واجب نہیں* — نصاب سے کم"],
  "zakat.msg.rate": [
    "At the gold rate of {date}. An estimate; a scholar has the last word.",
    "{date} کے سونے کے ریٹ پر۔ یہ اندازہ ہے؛ آخری بات کسی عالم کی ہے۔",
  ],
  "zakat.msg.silverWord": ["silver", "چاندی"],
  "zakat.msg.none2": ["none", "کچھ نہیں"],
});

export const useZakatT = makeUseT(ZAKAT);
export type ZakatKey = keyof typeof ZAKAT;
