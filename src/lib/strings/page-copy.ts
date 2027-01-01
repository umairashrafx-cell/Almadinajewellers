import type { Lang } from "@/lib/i18n";
import {
  CONTACT_FAQS,
  FOUNDER_LIFE,
  FOUNDER_OFFICES,
  FOUNDER_RULES,
  GENERATIONS,
  GOLD_WE_BUY,
  SELL_FAQS,
  SELL_PAYMENT,
  SELL_STEPS,
  STANDARDS,
  type Faq,
} from "@/lib/page-copy";
import { SITE } from "@/lib/site";

/**
 * page-copy.ts, in Urdu.
 *
 * The English stays where it is and stays the source: when a policy or a
 * figure changes there, change it here in the same commit — the same rule
 * roman-urdu.ts and faq.ts keep with each other. Each Urdu list has the
 * English list's length and order, so the two can be read side by side.
 */

type Titled = { title: string; body: string };
type Era = { era: string; title: string; body: string };

const GENERATIONS_UR: readonly Era[] = [
  {
    era: "پہلی نسل",
    title: "صرافہ بازار میں ایک کاؤنٹر",
    body: `${SITE.founder} نے ایک ترازو، چند ریتیوں اور ایک اصول کے ساتھ دکان کھولی، جو وہ ہر گاہک کو دہراتے تھے: جو وزن بل پر ہے، وہی وزن آپ کے ہاتھ میں ہے۔ صرافہ بازار میں کاروبار ساکھ پر چلتا تھا، اور ساکھ ترازو کی ایمانداری پر۔`,
  },
  {
    era: "دوسری نسل",
    title: "دکان کے پیچھے ورکشاپ",
    body: "ان کے بیٹوں نے کاؤنٹر سے پہلے بینچ سیکھا — سونا تپانا، تار کھینچنا، نگ جڑنا، ہاتھ سے فنشنگ۔ کام گھر میں آیا تو خاندان ہر زیور کے خالص پن کی ضمانت دے سکا، کیونکہ وہ خود بناتے تھے۔",
  },
  {
    era: "آج",
    title: "وہی ترازو، بڑا کاؤنٹر",
    body: "ان کے بیٹے دکان اور ورکشاپ دونوں ساتھ چلاتے ہیں۔ پورے پاکستان اور بیرون ملک سے خاندان واٹس ایپ اور ویڈیو کال پر آرڈر کرتے ہیں، اور آخر میں بیمہ شدہ ڈیلیوری ہوتی ہے۔ جو نہیں بدلا وہ یہ ہے کہ ہر زیور ہال مارک ہوتا ہے، گاہک کے سامنے تولا جاتا ہے، اور اس پر تاحیات واپس خرید کی ضمانت ہوتی ہے۔",
  },
];

const STANDARDS_UR: readonly Titled[] = [
  {
    title: "ہال مارک خالص پن",
    body: "سونے پر 22K کی مہر لگتی ہے، اور ہیرے والے کام پر 18K۔ چاندی پر 925۔ مہر زیور پر ہوتی ہے، صرف بل پر نہیں۔",
  },
  {
    title: "آپ کے سامنے تول",
    body: "بل بننے سے پہلے ہر زیور کاؤنٹر پر درست ترازو پر تولا جاتا ہے۔ کل وزن، خالص سونے کا وزن اور نگوں کا وزن، تینوں لکھے جاتے ہیں۔",
  },
  {
    title: "روز کے ریٹ پر قیمت",
    body: "سونے کی قیمت، بنوائی اور نگوں کی قیمت الگ الگ بتائی جاتی ہے، تاکہ آپ دیکھ سکیں کہ سونے کے کتنے دے رہے ہیں اور کام کے کتنے۔",
  },
  {
    title: "تاحیات واپس خرید",
    body: "کسی بھی وقت زیور اور اس کا بل لے آئیں، ہم اسے واپسی والے دن کے ریٹ پر خرید لیتے ہیں، خریداری والے دن کے ریٹ پر نہیں۔",
  },
];

const FOUNDER_OFFICES_UR: readonly Titled[] = [
  { title: "چیئرمین", body: "صرافہ ایسوسی ایشن، منڈی بہاءالدین" },
  { title: "ممبر", body: "آل پاکستان صرافہ ایسوسی ایشن" },
  { title: "ایگزیکٹو ممبر", body: "چیمبر آف کامرس، منڈی بہاءالدین" },
];

const FOUNDER_LIFE_UR: readonly Era[] = [
  {
    era: SITE.founded,
    title: "دکان کھولی",
    body: "صرافہ بازار میں ایک کاؤنٹر، برسوں کی اس محنت کے بعد جو اس وقت کہیں پہنچتی نظر نہیں آتی تھی۔",
  },
  {
    era: "1995",
    title: "فزیوتھراپی شروع کی",
    body: "تب سے اس کے ذریعے لوگوں کی خدمت کر رہے ہیں، اور اب ایک فزیوتھراپی کلینک چلاتے ہیں۔",
  },
  {
    era: "آج",
    title: "ان کے بیٹے دکان پر ہیں",
    body: "بلال اشرف اور عمیر اشرف اسی بازار میں کاؤنٹر پر ہوتے ہیں۔ انہوں نے لوگوں سے معاملہ کرنے کا جو طریقہ بنایا، بیٹوں کو اسے بدلنے کی کوئی وجہ نہیں ملی۔",
  },
];

const FOUNDER_RULES_UR: readonly Titled[] = [
  {
    title: "گاہک کے سامنے تول",
    body: "انہوں نے ترازو کاؤنٹر پر وہاں رکھا جہاں گاہک دیکھ سکے، پیچھے نہیں۔ آج بھی اس دکان کا ہر زیور خریدنے والے کے سامنے تولا جاتا ہے، اور جو وزن بل پر ہے وہی ہاتھ میں ہے۔",
  },
  {
    title: "ہر زیور پر ہال مارک",
    body: "جب خالص پن پر مہر لگ سکتی ہے تو اسے صرف زبانی وعدے پر نہیں چھوڑا جاتا۔ وہ ایسا زیور نہیں بیچتے تھے جس کی ضمانت نہ دے سکیں، یعنی انہیں ٹھیک معلوم ہوتا تھا کہ اس میں کیا ہے۔",
  },
  {
    title: "تاحیات ضمانت",
    body: "یہاں سے خریدا زیور یہیں واپس لایا جا سکتا ہے۔ تاحیات واپس خرید کوئی بعد کا اشتہار نہیں، یہ وہی وعدہ ہے جو وہ 1980 میں کاؤنٹر پر کرتے تھے۔",
  },
];

const GOLD_WE_BUY_UR: readonly Titled[] = [
  { title: "سونے کی انگوٹھیاں", body: "پرانی، فالتو یا بے استعمال انگوٹھیاں۔" },
  { title: "سونے کی چینیں", body: "ہر وزن اور ڈیزائن کی چینیں۔" },
  { title: "سونے کی چوڑیاں", body: "پرانی اور بے استعمال چوڑیاں۔" },
  { title: "سونے کے ہار", body: "پورے سیٹ یا الگ الگ زیور۔" },
  { title: "ٹوٹا ہوا سونا", body: "ٹوٹی چینیں، خراب زیور اور ادھورے ٹکڑے۔" },
  { title: "اکیلی بالیاں", body: "اکیلی یا بے جوڑ سونے کی بالیاں۔" },
];

const SELL_STEPS_UR: readonly Titled[] = [
  {
    title: "اپنا سونا لائیں",
    body: "اپنا زیور اور شناختی کارڈ لے آئیں۔ پہلے سے وقت لینے کی ضرورت نہیں۔",
  },
  {
    title: "خالص پن کا ٹیسٹ",
    body: "ہم آپ کے سونے کا خالص پن جانچ کر اس کا قیراط معلوم کرتے ہیں۔",
  },
  { title: "سامنے تول", body: "آپ کا سونا آپ کے سامنے کاؤنٹر کے ترازو پر تولا جاتا ہے۔" },
  {
    title: "صاف قیمت",
    body: "قیمت آپ کے سونے کے وزن اور اس کے اپنے قیراط کے آج کے ریٹ سے، کاٹ نکال کر بتائی جاتی ہے۔",
  },
  { title: "فیصلہ آپ کا", body: "قیمت منظور کریں یا اپنا سونا واپس لے جائیں۔ بیچنا لازمی نہیں۔" },
];

const SELL_PAYMENT_UR: readonly Titled[] = [
  { title: "نقد", body: "قیمت طے ہونے کے بعد کاؤنٹر پر ادائیگی۔" },
  { title: "بینک ٹرانسفر", body: "اگر نقد نہیں لے جانا چاہتے تو آپ کے اکاؤنٹ میں۔" },
  { title: "تبادلہ", body: "رقم نئے زیور میں لگا دیں۔" },
];

const SELL_FAQS_UR: readonly Faq[] = [
  {
    q: "کیا شناختی کارڈ ضروری ہے؟",
    a: "جی ہاں۔ آپ سے سونا خریدنے کے لیے ہمیں آپ کا شناختی کارڈ چاہیے، چاہے زیور ہمارا ہو یا کہیں اور کا۔ ساتھ ضرور لائیں — اس کے بغیر ہم خریداری مکمل نہیں کر سکتے، زیور کتنا ہی قیمتی ہو۔",
  },
  {
    q: "کیا سونا بیچنے کے لیے اصل بل ضروری ہے؟",
    a: "بیچنے کے لیے نہیں — لیکن شناختی کارڈ ہر حال میں چاہیے۔ بل سے صرف وقت بچتا ہے: اس پر وزن اور قیراط پہلے سے لکھا ہوتا ہے۔ ریٹ دونوں صورتوں میں ایک ہی ہے: سونے کے اپنے قیراط کا ریٹ، زیور ہمارا ہو یا کہیں اور کا۔",
  },
  {
    q: "آپ میرے سونے کے کتنے دیں گے؟",
    a: "آپ کے سونے کے اپنے قیراط کا ریٹ: 22K کا 22K کے ریٹ پر، 21K کا 21K کے ریٹ پر، 18K کا 18K کے ریٹ پر۔ یہ ریٹ اسی صفحے پر لکھے ہیں اور روز بازار کے ساتھ بدلتے ہیں۔ آپ کو یہی ریٹ آپ کے زیور کے وزن پر ملتا ہے، جو آپ کے سامنے تولا جاتا ہے، اور اس میں سے کاٹ نکلتی ہے۔ کاٹ اس گلائی اور بنوائی کی ہے جو سونے کو دوبارہ زیور بنانے کے لیے کرنی پڑتی ہے۔ یہ ٹیسٹ کے بعد طے ہوتی ہے اور آپ کے فیصلے سے پہلے بتا دی جاتی ہے۔",
  },
  {
    q: "کیا دوسری دکان کا زیور بیچ سکتے ہیں؟",
    a: "جی ہاں۔ کسی اور سنار کا سونا، وراثت میں ملا زیور اور پرانا زیور، سب ایک ہی طرح پرکھے جاتے ہیں۔ آپ کے سامنے خالص پن کا ٹیسٹ اور تول ہوتا ہے، پھر اس دن کے خرید ریٹ پر قیمت بتائی جاتی ہے۔ ماننا آپ پر لازم نہیں۔",
  },
  {
    q: "کیا آپ ٹوٹا یا پرانا زیور خریدتے ہیں؟",
    a: "جی ہاں۔ سونے کی قیمت اس کے خالص پن اور وزن سے لگتی ہے، اس لیے ٹوٹی چین یا اکیلی بالی کی قیمت اتنی ہی ہے جتنا اس میں سونا ہے۔ پہننے کے قابل ہونا یا پورا سیٹ ہونا ضروری نہیں۔",
  },
  {
    q: "کیا آپ چاندی یا ہیرے کے زیور خریدتے ہیں؟",
    a: "یہ سروس سونے کے لیے ہے۔ چاندی اور نگ والے زیور الگ طرح پرکھے جاتے ہیں، اس لیے آنے سے پہلے دکان پر یا واٹس ایپ پر پوچھ لیں۔",
  },
];

const CONTACT_FAQS_UR: readonly Faq[] = [
  {
    q: "اگر میں منڈی بہاءالدین میں نہیں ہوں تو آرڈر کیسے کروں؟",
    a: "واٹس ایپ پر وہ زیور بتائیں جو آپ چاہتے ہیں۔ ہم تصاویر اور ویڈیو بھیجتے ہیں، روز کے ریٹ پر وزن اور قیمت کی تصدیق کرتے ہیں، اور پورے پاکستان میں بیمہ شدہ ڈیلیوری بھی وہیں طے کر لیتے ہیں۔",
  },
  {
    q: "برائیڈل سیٹ کتنے دن میں بنتا ہے؟",
    a: "دس دن کے اندر۔ برائیڈل زیور آرڈر پر بنتا ہے۔ بنتے وقت تصاویر بھیجتے رہتے ہیں تاکہ آخر میں کوئی بات حیران کن نہ ہو۔ اگر شادی اس سے پہلے ہے تو تاریخ بتائیں، ہم صاف بتا دیں گے کہ کیا ممکن ہے۔",
  },
  {
    q: "قیمت کیسے نکلتی ہے؟",
    a: "سونے کی قیمت، جمع بنوائی، جمع نگوں کی قیمت۔ سونے کی قیمت خالص سونے کا وزن ضرب اس قیراط کا روز کا ریٹ ہے۔ ہر زیور کے صفحے پر تینوں حصے الگ لکھے ہوتے ہیں، اور آخری قیمت خریداری والے دن کاؤنٹر پر طے ہوتی ہے۔",
  },
  {
    q: "کیا زیور بدلوا یا واپس بیچ سکتے ہیں؟",
    a: "جی ہاں۔ زیور اور اس کا بل لے آئیں، ہم اسے واپسی والے دن کے ریٹ پر خرید لیتے ہیں، خریداری والے دن کے نہیں۔ بنوائی واپس نہیں ہوتی — یہ پورے بازار کا اصول ہے۔",
  },
  {
    q: "کیا انگوٹھی کا سائز بدل سکتا ہے؟",
    a: "جی ہاں، اور دکان پر سائز مفت ٹھیک کیا جاتا ہے۔ تحفے میں لی گئی انگوٹھی کے لیے بعد میں پہننے والے کے ساتھ آ جائیں، ہم ٹھیک سے فٹ کر دیں گے۔",
  },
];

function pick<T>(lang: Lang, en: readonly T[], ur: readonly T[]): readonly T[] {
  return lang === "ur" && ur.length === en.length ? ur : en;
}

export function pageCopy(lang: Lang) {
  return {
    generations: pick<Era>(lang, GENERATIONS, GENERATIONS_UR),
    standards: pick<Titled>(lang, STANDARDS, STANDARDS_UR),
    founderOffices: pick<Titled>(lang, FOUNDER_OFFICES, FOUNDER_OFFICES_UR),
    founderLife: pick<Era>(lang, FOUNDER_LIFE, FOUNDER_LIFE_UR),
    founderRules: pick<Titled>(lang, FOUNDER_RULES, FOUNDER_RULES_UR),
    goldWeBuy: pick<Titled>(lang, GOLD_WE_BUY, GOLD_WE_BUY_UR),
    sellSteps: pick<Titled>(lang, SELL_STEPS, SELL_STEPS_UR),
    sellPayment: pick<Titled>(lang, SELL_PAYMENT, SELL_PAYMENT_UR),
    sellFaqs: pick<Faq>(lang, SELL_FAQS, SELL_FAQS_UR),
    contactFaqs: pick<Faq>(lang, CONTACT_FAQS, CONTACT_FAQS_UR),
  };
}

/**
 * Words the shop's data and forms carry in English, as a customer reads them
 * in Urdu.
 *
 * Collection names and form choices are stored in English and must stay that
 * way — they are what the database, the admin panel and the owner's WhatsApp
 * see. Only the label shown is translated; anything unlisted shows as stored.
 */
const LABELS_UR: Record<string, string> = {
  // Collections
  "Bridal Sets": "برائیڈل سیٹ",
  "Gold Bangles": "سونے کی چوڑیاں",
  Bangles: "چوڑیاں",
  Rings: "انگوٹھیاں",
  Earrings: "بالیاں",
  "Lockets & Chains": "لاکٹ اور چینیں",
  "Silver Essentials": "چاندی",
  Necklaces: "ہار",
  Bracelets: "بریسلیٹ",
  "Nose Pins": "نتھ اور لونگ",
  Pendants: "لاکٹ",
  Chains: "چینیں",
  Sets: "سیٹ",
  // Contact subjects
  "A piece I saw on the website": "ویب سائٹ پر دیکھا ہوا زیور",
  "Bridal jewellery": "برائیڈل زیورات",
  "Custom order": "آرڈر پر بنوانا",
  "Gold rate and pricing": "سونے کا ریٹ اور قیمت",
  "Buy-back or exchange": "واپس خرید یا تبادلہ",
  Delivery: "ڈیلیوری",
  "Something else": "کچھ اور",
  // Appointment reasons and slots
  "Seeing a piece": "زیور دیکھنا",
  "Selling gold": "سونا بیچنا",
  "Morning (11am – 1pm)": "صبح (11 سے 1 بجے)",
  "Afternoon (1pm – 5pm)": "دوپہر (1 سے 5 بجے)",
  "Evening (5pm – 8pm)": "شام (5 سے 8 بجے)",
  // Budgets and call times
  "Under Rs. 500,000": "Rs. 500,000 سے کم",
  "Above Rs. 4,000,000": "Rs. 4,000,000 سے زیادہ",
  "Not sure yet": "ابھی طے نہیں",
  "Weekday morning": "ہفتے کے دن، صبح",
  "Weekday afternoon": "ہفتے کے دن، دوپہر",
  "Weekday evening": "ہفتے کے دن، شام",
  Weekend: "ہفتہ وار چھٹی",
  "Any time": "کسی بھی وقت",
  // Sizes
  Size: "سائز",
  "Bangle size": "چوڑی کا سائز",
  "Ring size": "انگوٹھی کا سائز",
};

/** A stored English word, shown in the reader's language. */
export function label(value: string, lang: Lang): string {
  return lang === "ur" ? (LABELS_UR[value] ?? value) : value;
}

/** A collection's name as the reader sees it. */
export function categoryLabel(name: string, lang: Lang): string {
  return label(name, lang);
}

/**
 * The forms' own messages — validation and failures, written in English in
 * the schemas the database calls share — in Urdu.
 */
const PROBLEMS_UR: Record<string, string> = {
  "Please enter your name.": "اپنا نام لکھیں۔",
  "That name is too long.": "نام بہت لمبا ہے۔",
  "Please enter a phone number we can reach you on.":
    "وہ فون نمبر لکھیں جس پر ہم آپ سے رابطہ کر سکیں۔",
  "That number is too long.": "نمبر بہت لمبا ہے۔",
  "Please check the phone number.": "فون نمبر دوبارہ دیکھ لیں۔",
  "That city name is too long.": "شہر کا نام بہت لمبا ہے۔",
  "Please keep notes under 1000 characters.": "تفصیل 1000 حروف سے کم رکھیں۔",
  "Please keep it under 1000 characters.": "1000 حروف سے کم رکھیں۔",
  "Please keep it under 2000 characters.": "2000 حروف سے کم رکھیں۔",
  "That email address is too long.": "ای میل بہت لمبی ہے۔",
  "Please check the email address.": "ای میل دوبارہ دیکھ لیں۔",
  "Please tell us how we can help.": "بتائیں ہم کیسے مدد کر سکتے ہیں۔",
  "Please check the details and try again.": "تفصیلات دیکھ کر دوبارہ کوشش کریں۔",
  "We could not save that just now. Please try again, or send us a message on WhatsApp.":
    "ابھی محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر پیغام بھیج دیں۔",
  "We could not send that just now. Please try again, or reach us on WhatsApp.":
    "ابھی نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر رابطہ کریں۔",
  "Please choose a day.": "دن چنیں۔",
  "Please choose today or a day after it.": "آج یا اس کے بعد کا دن چنیں۔",
  "Please choose a day in the next six months.": "اگلے چھ مہینوں میں سے کوئی دن چنیں۔",
  "The shop is closed on Friday.": "جمعہ کو دکان بند ہوتی ہے۔",
  "Please choose a time.": "وقت چنیں۔",
  "That size is too long.": "سائز بہت لمبا ہے۔",
  "That file is too large. Please keep attachments under 12 MB.":
    "فائل بہت بڑی ہے۔ 12 MB سے چھوٹی فائل بھیجیں۔",
  "Attachments are not set up yet. Please send it to us on WhatsApp instead.":
    "فائل بھیجنے کی سہولت ابھی نہیں۔ واٹس ایپ پر بھیج دیں۔",
  "Add a picture, a description or a voice note so we know what to make.":
    "تصویر، تفصیل یا وائس نوٹ شامل کریں تاکہ ہمیں پتہ ہو کیا بنانا ہے۔",
  "We could not send that just now. Please try again, or send it to us on WhatsApp.":
    "ابھی نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر بھیج دیں۔",
  "Your enquiry was not confirmed. Please try again, or send it on WhatsApp.":
    "آپ کی درخواست کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں، یا واٹس ایپ پر بھیج دیں۔",
  "That did not send. Please try again, or message us on WhatsApp.":
    "نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر پیغام بھیج دیں۔",
  "That file could not be uploaded. Please try again, or send it on WhatsApp.":
    "فائل اپ لوڈ نہیں ہو سکی۔ دوبارہ کوشش کریں، یا واٹس ایپ پر بھیج دیں۔",
};

/** A form's message in the reader's language, or as written if it is new. */
export function problem(message: string, lang: Lang): string {
  return lang === "ur" ? (PROBLEMS_UR[message] ?? message) : message;
}
