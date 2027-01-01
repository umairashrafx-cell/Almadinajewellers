import { defineStrings, makeUseT, type Lang } from "@/lib/i18n";

/**
 * The words both the website and the app render: the rate board, the gold
 * calculator, the share and copy buttons, and the shop's own name for things.
 *
 * Urdu as the counter says it, not as a dictionary would: ریٹ rather than نرخ,
 * تولہ, بنوائی for making charges, نگ for stones. Figures stay Western digits
 * and "22K" stays "22K" — that is how karats are written on every bill and
 * board in the bazaar, Urdu or not.
 */
export const SHARED = defineStrings({
  // The shop
  "shop.name": ["Al-Madina Jewellers", "المدینہ جیولرز"],
  "shop.tagline": ["Weighed Honestly, Made Beautifully", "ایمانداری سے تولا، خوبصورتی سے بنایا"],
  "shop.address": [
    "Sarafa Market, Mandi Bahauddin, Punjab, Pakistan",
    "صرافہ بازار، منڈی بہاءالدین، پنجاب، پاکستان",
  ],
  "shop.market": ["Sarafa Market, Mandi Bahauddin", "صرافہ بازار، منڈی بہاءالدین"],
  "shop.marketName": ["Sarafa Market", "صرافہ بازار"],
  "shop.town": ["Mandi Bahauddin", "منڈی بہاءالدین"],
  "shop.since": ["Since {year}", "{year} سے"],
  "shop.hours": [
    "Saturday to Thursday, 11:00am – 8:00pm",
    "ہفتہ تا جمعرات، صبح 11 سے رات 8 بجے تک",
  ],
  "shop.friday": ["Closed on Fridays", "جمعہ کو چھٹی"],

  // Metals on the board
  "metal.24K": ["Gold Piece", "سونا (پیس)"],
  "metal.23.65K": ["Gold Pathor", "سونا (پتھور)"],
  "metal.22K": ["Gold Jewellery", "سونا (زیور)"],
  "metal.999": ["Silver", "چاندی"],
  "metal.gold": ["Gold", "سونا"],
  "metal.silver": ["Silver", "چاندی"],

  // Rate stamps
  "rate.at": ["{date} at {time} PKT", "{date}، {time} (پاکستانی وقت)"],
  "rate.setYesterday": [
    "Set yesterday. Today's rate is not up yet — please confirm before ordering.",
    "یہ ریٹ کل کا ہے۔ آج کا ریٹ ابھی نہیں لگا — آرڈر سے پہلے تصدیق کر لیں۔",
  ],
  "rate.setDaysAgo": [
    "Set {days} days ago. Today's rate is not up yet — please confirm before ordering.",
    "یہ ریٹ {days} دن پرانا ہے۔ آج کا ریٹ ابھی نہیں لگا — آرڈر سے پہلے تصدیق کر لیں۔",
  ],

  // The board
  "board.title.before": ["Today’s ", "آج کا "],
  "board.title.gold": ["Gold", "سونے"],
  "board.title.after": [" Rate", " کا ریٹ"],
  "board.trust": ["Trust", "اعتماد"],
  "board.purity": ["Purity", "خالص پن"],
  "board.beauty": ["Timeless Beauty", "سدا بہار خوبصورتی"],
  "board.indicative": [
    "Rates are indicative · Per tola, in Pakistani rupees",
    "ریٹ اندازاً ہیں · فی تولہ، پاکستانی روپے میں",
  ],
  "board.hallmarked": ["Hallmarked gold", "ہال مارک سونا"],
  "board.buyback": ["Lifetime buy-back", "تاحیات واپس خرید"],
  "board.perGram": ["{amount} per gram", "{amount} فی گرام"],
  "board.aTola": ["{amount} a tola", "{amount} فی تولہ"],

  // Rate alerts
  "alerts.askTitle": ["Know the rate before you ask", "پوچھنے سے پہلے ریٹ جانیے"],
  "alerts.everyTitle": [
    "You will be told when the rate changes",
    "ریٹ بدلتے ہی آپ کو بتایا جائے گا",
  ],
  "alerts.dailyTitle": ["You will be told each morning", "آپ کو ہر صبح بتایا جائے گا"],
  "alerts.everyBody": [
    "We send a notification the morning the board is set, and again whenever the shop changes a gold rate during the day. Nothing else — no offers. You can go back to once a day in the app's Settings.",
    "جس صبح بورڈ لگتا ہے اس دن ایک اطلاع آتی ہے، اور دن میں جب بھی دکان سونے کا ریٹ بدلے تو دوبارہ۔ اس کے علاوہ کچھ نہیں — کوئی آفر نہیں۔ ایپ کی سیٹنگز میں دن میں ایک بار پر واپس جا سکتے ہیں۔",
  ],
  "alerts.dailyBody": [
    "We send one notification the morning the board is set, with the day's 24K and 22K rates on it. Nothing else — no offers, and never more than once a day.",
    "جس صبح بورڈ لگتا ہے، اس دن کے 24K اور 22K ریٹ کے ساتھ ایک اطلاع آتی ہے۔ اس کے علاوہ کچھ نہیں — نہ کوئی آفر، نہ دن میں ایک سے زیادہ بار۔",
  ],
  "alerts.blockedBody": [
    "Notifications are turned off for this app on your phone. Open Settings → Apps → Al-Madina Jewellers → Notifications to allow them, and then come back here.",
    "آپ کے فون پر اس ایپ کی اطلاعات بند ہیں۔ فون کی Settings ← Apps ← Al-Madina Jewellers ← Notifications میں جا کر اجازت دیں، پھر یہاں واپس آئیں۔",
  ],
  "alerts.offerBody": [
    "We will send you one notification the morning the shop sets the board, with the day's 24K and 22K rates on it. Nothing else — no offers, and never more than once a day. You can turn it off here whenever you like.",
    "جس صبح دکان بورڈ لگائے گی، اس دن کے 24K اور 22K ریٹ کے ساتھ آپ کو ایک اطلاع بھیجیں گے۔ اس کے علاوہ کچھ نہیں — نہ کوئی آفر، نہ دن میں ایک سے زیادہ بار۔ جب چاہیں یہیں سے بند کر سکتے ہیں۔",
  ],
  "alerts.moment": ["Just a moment", "ذرا رکیے"],
  "alerts.turnOff": ["Turn off rate alerts", "ریٹ کی اطلاعات بند کریں"],
  "alerts.turnOn": ["Tell me the day's rate", "مجھے روز کا ریٹ بتائیں"],

  // Info note
  "info.about": ["About this data", "اس معلومات کے بارے میں"],

  // Share and copy
  "share.asPicture": ["Share as picture", "تصویر بنا کر بھیجیں"],
  "share.making": ["Making…", "بن رہی ہے…"],
  "share.makingNoun": ["Making the {noun}…", "{noun} بن رہی ہے…"],
  "share.saved": ["Saved", "محفوظ ہو گئی"],
  "share.savedDevice": ["Saved to your device", "آپ کے فون میں محفوظ ہو گئی"],
  "share.failed": ["The {noun} could not be made.", "{noun} نہیں بن سکی۔"],
  "share.picture": ["picture", "تصویر"],
  "copy.copied": ["Copied", "کاپی ہو گیا"],
  "copy.failed": ["Copy failed", "کاپی نہیں ہوا"],
  "copy.couldNot": ["Could not copy", "کاپی نہیں ہو سکا"],
  "copy.ratesCopied": ["Rates copied to the clipboard", "ریٹ کاپی ہو گئے"],

  // Gold value calculator
  "calc.aria": ["Gold value calculator", "سونے کی قیمت کا کیلکولیٹر"],
  "calc.purity": ["Purity", "خالص پن"],
  "calc.custom": ["Custom", "اپنی مرضی"],
  "calc.customLabel": ["Custom purity in karats", "اپنی مرضی کا قیراط"],
  "calc.customPlaceholder": ["Karat, e.g. 19.5", "قیراط، مثلاً 19.5"],
  "calc.customInvalid": ["Enter a purity from 0.1K to 24K.", "0.1K سے 24K تک قیراط لکھیں۔"],
  "calc.customHelp": [
    "Need a different hallmark? Choose Custom and enter any purity from 0.1K to 24K. Its estimate is worked from today’s Pathor rate.",
    "کوئی اور ہال مارک ہے؟ «اپنی مرضی» چن کر 0.1K سے 24K تک کوئی بھی قیراط لکھیں۔ اس کا اندازہ آج کے پتھور ریٹ سے لگایا جاتا ہے۔",
  ],
  "calc.sellShort": [
    "Each purity is bought at its own rate. Kaat is settled at the counter.",
    "ہر قیراط اپنے ریٹ پر خریدا جاتا ہے۔ کاٹ کاؤنٹر پر طے ہوتی ہے۔",
  ],
  "calc.buyShort": [
    "Metal value only — making charges and stones are extra.",
    "صرف سونے کی قیمت — بنوائی اور نگ الگ ہیں۔",
  ],
  "calc.sellLong": [
    "Each purity is valued at its own rate — 22K at the 22K rate, 21K at the 21K rate. Kaat is settled at the counter after testing and is not taken off here. Not sure of the purity? Testing at the counter establishes it.",
    "ہر قیراط کی قیمت اسی کے ریٹ پر لگتی ہے — 22K کی 22K کے ریٹ پر، 21K کی 21K کے ریٹ پر۔ کاٹ ٹیسٹ کے بعد کاؤنٹر پر طے ہوتی ہے اور یہاں نہیں نکالی گئی۔ قیراط کا یقین نہیں؟ کاؤنٹر پر ٹیسٹ سے پتا چل جاتا ہے۔",
  ],
  "calc.buyLong": [
    "24K, 23.65K and 22K are the shop's own rates for today. 21K, 20K and 18K are worked from the pathor rate in proportion to their gold content. This is the metal value only — making charges and any stones are additional.",
    "24K، 23.65K اور 22K دکان کے آج کے ریٹ ہیں۔ 21K، 20K اور 18K پتھور ریٹ سے، ان میں سونے کی مقدار کے حساب سے نکالے جاتے ہیں۔ یہ صرف سونے کی قیمت ہے — بنوائی اور نگ الگ ہیں۔",
  ],
  "calc.mode": ["What to work out", "کیا معلوم کرنا ہے"],
  "calc.goldToCash": ["Gold to cash", "سونے سے رقم"],
  "calc.cashToGold": ["Cash to gold", "رقم سے سونا"],
  "calc.cash": ["Amount", "رقم"],
  "calc.rate": ["Rate per tola", "ریٹ فی تولہ"],
  "calc.weight": ["Weight", "وزن"],
  "calc.unit": ["Unit", "اکائی"],
  "calc.grams": ["Grams", "گرام"],
  "calc.tola": ["Tola", "تولہ"],
  "calc.gramsWord": ["grams", "گرام"],
  "calc.gramWord": ["gram", "گرام"],
  "calc.tolaWord": ["tola", "تولہ"],
  "calc.g": ["g", "گرام"],
  "calc.buyingRate": ["Today’s applicable buying rate", "آج کا لاگو خرید ریٹ"],
  "calc.todaysRate": ["Today’s rate", "آج کا ریٹ"],
  "calc.enteredRate": ["Entered rate", "لکھا ہوا ریٹ"],
  "calc.perGramRs": ["Rs. {amount}", "Rs. {amount}"],
  "calc.perGram": ["per gram", "فی گرام"],
  "calc.perTola": ["Rs. {amount} per tola", "Rs. {amount} فی تولہ"],
  "calc.estimated": ["Estimated gold value", "سونے کی اندازاً قیمت"],
  "calc.enterWeight": ["Enter a weight", "وزن لکھیں"],
  "calc.goldForCash": ["Gold for this amount", "اس رقم کا سونا"],
  "calc.enterCash": ["Enter an amount", "رقم لکھیں"],
  "calc.enterRate": ["Enter a rate", "ریٹ لکھیں"],
  "calc.cashWorkings": ["Rs. {cash} ÷ Rs. {rate} per {per}", "Rs. {cash} ÷ Rs. {rate} فی {per}"],
  "calc.workings": [
    "{weight} {unit} × Rs. {rate} per {per}",
    "{weight} {unit} × Rs. {rate} فی {per}",
  ],
  "calc.enterCustom": [
    "Enter a custom purity from 0.1K to 24K and we will work out today’s rate.",
    "0.1K سے 24K تک قیراط لکھیں، ہم آج کا ریٹ نکال دیں گے۔",
  ],
  "calc.noBuyingRate": [
    "Today’s buying rate has not been published yet. Ask us on WhatsApp and we will send you the figure.",
    "آج کا خرید ریٹ ابھی نہیں لگا۔ واٹس ایپ پر پوچھ لیں، ہم ریٹ بھیج دیں گے۔",
  ],
  "calc.noRate": [
    "Today’s rate has not been published yet. Ask us on WhatsApp and we will send you the figure.",
    "آج کا ریٹ ابھی نہیں لگا۔ واٹس ایپ پر پوچھ لیں، ہم ریٹ بھیج دیں گے۔",
  ],
  "calc.quote": ["Get My Quote on WhatsApp", "واٹس ایپ پر قیمت معلوم کریں"],
  "calc.price": ["Get a Price on WhatsApp", "واٹس ایپ پر قیمت معلوم کریں"],
  "calc.shareThis": ["Share this estimate", "یہ اندازہ بھیجیں"],
  "calc.asText": ["As text", "تحریر"],
  "calc.asPicture": ["As picture", "تصویر"],
  "calc.copyLink": ["Copy link", "لنک کاپی"],
  "calc.linkCopied": ["Calculator link copied to the clipboard", "کیلکولیٹر کا لنک کاپی ہو گیا"],
  "calc.estimateTitle": ["Gold value estimate", "سونے کی قیمت کا اندازہ"],
  "calc.msg.sell": [
    "Assalam-o-Alaikum {shop}. I would like to ask about selling my gold.",
    "السلام علیکم {shop}۔ مجھے اپنا سونا بیچنے کے بارے میں پوچھنا ہے۔",
  ],
  "calc.msg.buy": [
    "Assalam-o-Alaikum {shop}. I would like to ask about buying gold.",
    "السلام علیکم {shop}۔ مجھے سونا خریدنے کے بارے میں پوچھنا ہے۔",
  ],
  "calc.msg.purity": ["Purity: {purity}", "قیراط: {purity}"],
  "calc.msg.weight": ["Weight: {weight}", "وزن: {weight}"],
  "calc.msg.cash": ["Amount: {cash}", "رقم: {cash}"],
  "calc.msg.rate": ["Rate I entered: {rate} per tola", "میرا لکھا ہوا ریٹ: {rate} فی تولہ"],
  "calc.msg.gold": ["Gold for it: {weight}", "اس کا سونا: {weight}"],
  "calc.msg.value": ["Estimated value: {value}", "اندازاً قیمت: {value}"],
  "calc.msg.sellEnd": [
    "I understand the final value is confirmed after testing and weighing. Please guide me about the final valuation.",
    "مجھے معلوم ہے کہ اصل قیمت ٹیسٹ اور تول کے بعد طے ہوتی ہے۔ برائے مہربانی اصل قیمت کے بارے میں رہنمائی کریں۔",
  ],
  "calc.msg.buyEnd": [
    "I understand making charges and any stones are additional. Please confirm today's price.",
    "مجھے معلوم ہے کہ بنوائی اور نگ الگ ہیں۔ برائے مہربانی آج کی قیمت بتا دیں۔",
  ],
  "calc.share.title": ["*Gold value estimate · {shop}*", "*سونے کی قیمت کا اندازہ · {shop}*"],
  "calc.share.cashTitle": ["*Cash to gold · {shop}*", "*رقم سے سونا · {shop}*"],
  "calc.share.atBuying": [
    "*{value}* at the buying rate of {date}",
    "*{value}* — {date} کے خرید ریٹ پر",
  ],
  "calc.share.at": ["*{value}* at the rate of {date}", "*{value}* — {date} کے ریٹ پر"],
  "calc.share.atEntered": [
    "*{value}* at an entered rate of {rate} per tola, not the shop's rate",
    "*{value}* — لکھے ہوئے ریٹ {rate} فی تولہ پر، دکان کے ریٹ پر نہیں",
  ],
  "calc.share.only": [
    "Metal value only, confirmed at the shop.",
    "صرف سونے کی قیمت، دکان پر تصدیق ہوگی۔",
  ],
  "calc.share.text": ["{shop} · gold value estimate", "{shop} · سونے کی قیمت کا اندازہ"],
  "calc.share.cashText": ["{shop} · cash to gold", "{shop} · رقم سے سونا"],

  // The order, on the website's product page and on the app's piece sheet
  "order.add": ["Add to cart", "کارٹ میں شامل کریں"],
  "order.in": ["Checkout ({n})", "چیک آؤٹ ({n})"],
});

export const useSharedT = makeUseT(SHARED);

const METAL_KEYS = {
  "24K": "metal.24K",
  "23.65K": "metal.23.65K",
  "22K": "metal.22K",
  "999": "metal.999",
} as const;

/** What the counter calls a row of the board, in either language. */
export function metalLabel(karat: string, fallback: string, lang: Lang): string {
  const key = METAL_KEYS[karat as keyof typeof METAL_KEYS];
  return key ? SHARED[key][lang === "ur" ? 1 : 0] : fallback;
}
