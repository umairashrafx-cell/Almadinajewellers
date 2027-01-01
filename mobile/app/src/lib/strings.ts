import { defineStrings, makeUseT } from "@/lib/i18n";
import { ZAKAT } from "@/lib/strings/zakat";

/**
 * The app's own words, English and Urdu.
 *
 * Only what the app's screens say. The rate board and the calculator are the
 * website's components and keep their words in src/lib/strings/shared.ts; the
 * zakat calculator is on both and keeps its words in src/lib/strings/zakat.ts;
 * the website's pages keep theirs in src/lib/strings/site.ts, which this bundle
 * never imports.
 *
 * The Urdu is the counter's Urdu: ریٹ, تولہ, حساب, جمع, ادائیگی, رعایت,
 * بنوائی, نگ. Where the English already borrowed a Roman Urdu word ("Mera
 * hisaab", "Aaj ki ayat") the Urdu is simply that word in its own script.
 */
export const APP = defineStrings({
  ...ZAKAT,

  // Shell
  "tab.home": ["Home", "ہوم"],
  "tab.rate": ["Rates", "ریٹ"],
  "tab.pieces": ["Shop", "زیورات"],
  "tab.saved": ["Saved", "پسندیدہ"],
  "tab.custom": ["Custom", "آرڈر"],
  "shell.openMenu": ["Open the menu", "مینو کھولیں"],
  "shell.closeMenu": ["Close the menu", "مینو بند کریں"],
  "shell.cart": ["Your cart", "آپ کی کارٹ"],
  "shell.cartCount": ["Your cart, {n} pieces", "آپ کی کارٹ، {n} زیور"],
  "shell.cartCountOne": ["Your cart, {n} piece", "آپ کی کارٹ، {n} زیور"],
  "shell.sections": ["Sections", "حصے"],
  "shell.menu": ["Menu", "مینو"],
  "shell.more": ["More", "مزید"],
  "brand.top": ["Al-Madina", "المدینہ"],
  "brand.bottom": ["Jewellers", "جیولرز"],

  // Drawer
  "drawer.account": ["Mera hisaab", "میرا حساب"],
  "drawer.portfolio": ["My Gold Portfolio", "میرا سونا"],
  "drawer.appointment": ["Book an appointment", "ملاقات کا وقت لیں"],
  "drawer.calculator": ["Gold calculator", "سونے کا کیلکولیٹر"],
  "drawer.zakat": ["Zakat calculator", "زکوٰۃ کیلکولیٹر"],
  "drawer.store": ["Our store", "ہماری دکان"],
  "drawer.story": ["Our story", "ہماری کہانی"],
  "drawer.contact": ["Contact", "رابطہ"],
  "drawer.settings": ["Settings", "سیٹنگز"],
  "drawer.website": ["Our Website", "ہماری ویب سائٹ"],
  "drawer.opensWebsite": ["Opens the website", "ویب سائٹ کھلے گی"],
  "drawer.whatsapp": ["WhatsApp the shop", "دکان کو واٹس ایپ کریں"],

  // WhatsApp openers the customer sends
  "wa.question": [
    "Assalam-o-Alaikum, I have a question about your jewellery.",
    "السلام علیکم، مجھے آپ کے زیورات کے بارے میں کچھ پوچھنا ہے۔",
  ],
  "wa.rate": [
    "Assalam-o-Alaikum, please tell me today's gold rate.",
    "السلام علیکم، برائے مہربانی آج کا سونے کا ریٹ بتا دیں۔",
  ],

  // Kept on this phone
  "kept.checking": ["Checking for today’s figures", "آج کے ریٹ دیکھے جا رہے ہیں"],
  "kept.connect": [
    "Connect to check for today’s figures.",
    "آج کے ریٹ دیکھنے کے لیے انٹرنیٹ سے جڑیں۔",
  ],
  "kept.checkAgain": ["Check again", "دوبارہ دیکھیں"],
  "kept.note": ["Kept on this phone.", "فون میں محفوظ۔"],
  "kept.noteFrom": ["Kept on this phone, from {ago}.", "فون میں محفوظ، {ago} کا۔"],
  "ago.now": ["just now", "ابھی"],
  "ago.minute": ["1 minute ago", "1 منٹ پہلے"],
  "ago.minutes": ["{n} minutes ago", "{n} منٹ پہلے"],
  "ago.hour": ["1 hour ago", "1 گھنٹہ پہلے"],
  "ago.hours": ["{n} hours ago", "{n} گھنٹے پہلے"],
  "ago.yesterday": ["yesterday", "کل"],
  "ago.days": ["{n} days ago", "{n} دن پہلے"],

  // Daily ayat
  "ayat.title": ["Aaj ki ayat", "آج کی آیت"],

  // Home
  "home.since": ["Since {year} · Mandi Bahauddin", "{year} سے · منڈی بہاءالدین"],
  "home.heroTop": ["Timeless gold,", "سدا بہار سونا،"],
  "home.heroBottom": ["weighed honestly", "ایمانداری سے تولا ہوا"],
  "home.explore": ["Explore the collection", "زیورات دیکھیں"],
  "home.todaysRate": ["Today’s gold rate", "آج کا سونے کا ریٹ"],
  "home.kept": ["Kept", "آف لائن"],
  "home.live": ["Live", "لائیو"],
  "home.perTola": ["22K Jewellery, per tola", "22K زیور، فی تولہ"],
  "home.published": ["Published {when}", "جاری ہوا: {when}"],
  "home.notYet": [
    "The board has not reached this phone yet.",
    "ریٹ کا بورڈ ابھی اس فون تک نہیں پہنچا۔",
  ],
  "home.fullBoard": ["See the full board", "پورا بورڈ دیکھیں"],
  "home.collections": ["Collections", "کلیکشن"],
  "home.seeAll": ["See all", "سب دیکھیں"],
  "home.piece": ["{n} piece", "{n} زیور"],
  "home.pieces": ["{n} pieces", "{n} زیورات"],

  // Rates screen
  "rates.which": ["Which rates", "کون سے ریٹ"],
  "rates.local": ["Local", "مقامی"],
  "rates.international": ["Live International", "عالمی لائیو"],
  "rates.footnote": [
    "Rates move through the day. Your price is confirmed against the rate at the time of purchase, and every piece is weighed in front of you before it is billed.",
    "ریٹ دن بھر بدلتے رہتے ہیں۔ آپ کی قیمت خریداری کے وقت کے ریٹ پر طے ہوتی ہے، اور ہر زیور بل بننے سے پہلے آپ کے سامنے تولا جاتا ہے۔",
  ],
  "rates.reading": ["Reading the board", "بورڈ پڑھا جا رہا ہے"],
  "rates.noneTitle": [
    "Today’s rate has not reached this phone",
    "آج کا ریٹ ابھی اس فون تک نہیں پہنچا",
  ],
  "rates.noneBody": [
    "The board needs a connection the first time. Once it has been seen, it stays on the phone and opens without one.",
    "پہلی بار بورڈ کے لیے انٹرنیٹ چاہیے۔ ایک بار دیکھ لیا تو فون میں رہتا ہے اور بغیر انٹرنیٹ کے بھی کھل جاتا ہے۔",
  ],
  "rates.trying": ["Trying", "کوشش جاری ہے"],
  "rates.tryAgain": ["Try again", "دوبارہ کوشش کریں"],
  "rates.call": ["Call {phone}", "{phone} پر کال کریں"],
  "rates.askWhatsApp": ["Ask on WhatsApp", "واٹس ایپ پر پوچھیں"],

  // Calculator screen
  "calc.needsRates": [
    "The calculator works from the day’s rates. Open the rate screen once with a connection and it will work without one from then on.",
    "کیلکولیٹر روز کے ریٹ سے چلتا ہے۔ ایک بار انٹرنیٹ کے ساتھ ریٹ والی سکرین کھول لیں، پھر بغیر انٹرنیٹ کے بھی چلے گا۔",
  ],
  "calc.title": ["What is my gold worth?", "میرے سونے کی قیمت کیا ہے؟"],
  "calc.perTolaStamp": ["Per tola · {stamp}", "فی تولہ · {stamp}"],
  "calc.share": ["Share", "بھیجیں"],
  "calc.making": ["Making…", "بن رہی ہے…"],
  "calc.shareTitle": ["Today's Gold Rate", "آج کا سونے کا ریٹ"],
  "calc.pictureFailed": ["The picture could not be made.", "تصویر نہیں بن سکی۔"],
  "calc.zakat": ["Work out your zakat", "اپنی زکوٰۃ کا حساب لگائیں"],
  "calc.zakatDetail": [
    "Gold, silver and savings, against today’s nisab",
    "سونا، چاندی اور بچت — آج کے نصاب کے حساب سے",
  ],

  // Saved
  "saved.title": ["Saved pieces", "پسندیدہ زیورات"],
  "saved.fetching": ["Fetching your pieces", "آپ کے زیورات لائے جا رہے ہیں"],
  "saved.footnote": [
    "Prices are worked out against the day’s rate and the piece’s weight. Tap a heart to take a piece off the list.",
    "قیمتیں روز کے ریٹ اور زیور کے وزن سے نکالی جاتی ہیں۔ فہرست سے ہٹانے کے لیے دل کو دبائیں۔",
  ],
  "saved.emptyTitle": ["Nothing saved yet", "ابھی کچھ پسند نہیں کیا"],
  "saved.emptyBody": [
    "Tap the heart on a piece — on the Pieces screen or in the shop — and it will be here, with its price at the day’s rate, whether or not you have a signal.",
    "کسی زیور پر دل دبائیں — زیورات والی سکرین پر یا ویب سائٹ پر — وہ یہاں آ جائے گا، روز کے ریٹ والی قیمت کے ساتھ، سگنل ہو یا نہ ہو۔",
  ],
  "saved.seePieces": ["See the pieces", "زیورات دیکھیں"],
  "saved.browseShop": ["Browse the whole shop", "پوری ویب سائٹ دیکھیں"],
  "saved.remove": ["Remove {name} from saved pieces", "{name} کو پسندیدہ سے ہٹائیں"],

  // Pieces
  "pieces.title": ["The pieces", "زیورات"],
  "pieces.fetching": ["Fetching the pieces", "زیورات لائے جا رہے ہیں"],
  "pieces.count": [
    "{shown} of {all} pieces. Every price is worked out against the day’s rate and the piece’s weight, so it moves with the board.",
    "{all} میں سے {shown} زیورات۔ ہر قیمت روز کے ریٹ اور زیور کے وزن سے نکلتی ہے، اس لیے بورڈ کے ساتھ بدلتی ہے۔",
  ],
  "pieces.search": ["Search a piece, a SKU, a karat", "زیور، کوڈ یا قیراط تلاش کریں"],
  "pieces.searchLabel": ["Search the pieces", "زیورات میں تلاش کریں"],
  "pieces.all": ["All", "سب"],
  "pieces.new": ["New", "نیا"],
  "pieces.save": ["Save {name}", "{name} پسند کریں"],
  "pieces.close": ["Close", "بند کریں"],
  "pieces.karat": ["Karat", "قیراط"],
  "pieces.weight": ["Weight charged", "وزن جس کی قیمت لگی"],
  "pieces.stones": ["Stones", "نگ"],
  "pieces.priceNote": [
    "The price follows the day’s rate. Ask on WhatsApp and the shop will confirm it, the making and anything the photograph does not say.",
    "قیمت روز کے ریٹ کے ساتھ چلتی ہے۔ واٹس ایپ پر پوچھیں، دکان قیمت، بنوائی اور جو تصویر میں نظر نہ آئے سب بتا دے گی۔",
  ],
  "pieces.ask": ["Ask about this piece", "اس زیور کے بارے میں پوچھیں"],
  // "the shop" read as the shop in Sarafa Market, which is not where this
  // button goes. The Urdu has said "on the website" all along.
  "pieces.inShop": ["See it on the website", "ویب سائٹ پر دیکھیں"],
  "pieces.description": ["Description", "تفصیل"],
  "pieces.share": ["Share", "بھیجیں"],
  "pieces.photo": ["Photograph {n} of {total}", "تصویر {n} از {total}"],
  "pieces.noMatchIn": [
    "Nothing in {category} matches {query}.",
    "{category} میں {query} سے کچھ نہیں ملا۔",
  ],
  "pieces.noMatch": ["Nothing here matches {query}.", "{query} سے کچھ نہیں ملا۔"],
  "pieces.noneIn": [
    "Nothing in {category} is on this phone yet.",
    "{category} میں ابھی کچھ اس فون پر نہیں۔",
  ],
  "pieces.wider": [
    "The whole catalogue is in the shop, and the search there looks wider.",
    "پورے زیورات ویب سائٹ پر ہیں، اور وہاں تلاش زیادہ وسیع ہے۔",
  ],
  "pieces.clearBoth": ["Clear search and filter", "تلاش اور فلٹر ہٹائیں"],
  "pieces.clearSearch": ["Clear the search", "تلاش ہٹائیں"],
  "pieces.showAll": ["Show all", "سب دکھائیں"],
  "pieces.emptyTitle": ["No pieces on this phone yet", "ابھی اس فون پر کوئی زیور نہیں"],
  "pieces.emptyBody": [
    "They arrive the first time the app has a connection, and stay afterwards.",
    "پہلی بار انٹرنیٹ ملنے پر آ جاتے ہیں، اور پھر فون میں رہتے ہیں۔",
  ],

  // Store
  "store.title": ["The shop", "دکان"],
  "store.serving": [
    "{proprietor}, serving Mandi Bahauddin since {year}.",
    "{proprietor}، {year} سے منڈی بہاءالدین کی خدمت میں۔",
  ],
  "store.address": ["Address", "پتہ"],
  "store.hours": ["Hours", "اوقات"],
  "store.directions": ["Directions", "راستہ دیکھیں"],
  "store.reviews": ["Reviews and photographs", "ریویو اور تصاویر"],

  // Story
  "story.heroAlt": [
    "Goldsmith working at the bench in the Al-Madina workshop",
    "المدینہ کی ورکشاپ میں سنار بینچ پر کام کرتے ہوئے",
  ],
  "story.since": ["Since {year} · Sarafa Market", "{year} سے · صرافہ بازار"],
  "story.heroTop": ["Two generations.", "دو نسلیں۔"],
  "story.heroBottom": ["One standard.", "ایک معیار۔"],
  "story.heroBody": [
    "A family jewellery house in Mandi Bahauddin, founded by {founder}.",
    "منڈی بہاءالدین کا ایک خاندانی جیولری گھرانہ، جس کی بنیاد {founder} نے رکھی۔",
  ],
  "story.built": ["How the shop was built", "دکان کیسے بنی"],
  "story.benchAlt": [
    "Hand-finished gold karay on the workbench",
    "ورک بینچ پر ہاتھ سے تیار سونے کے کڑے",
  ],
  "story.workshop": ["The workshop", "ورکشاپ"],
  "story.workshopTitle": ["Made by hand, a few pieces at a time", "ہاتھ سے بنے، تھوڑے تھوڑے کر کے"],
  "story.workshop1": [
    "Work starts with the metal being weighed and alloyed to the karat the customer has asked for. From there it is drawn, formed, soldered and filed at the bench — the slow part, and the part that decides whether a piece still looks right in twenty years.",
    "کام سونے کو تولنے اور گاہک کے مانگے ہوئے قیراط پر ملاوٹ سے شروع ہوتا ہے۔ پھر بینچ پر تار کھینچی جاتی ہے، شکل دی جاتی ہے، ٹانکا لگتا ہے اور ریتی چلتی ہے — یہی آہستہ کام ہے، اور یہی طے کرتا ہے کہ زیور بیس سال بعد بھی ویسا ہی لگے گا یا نہیں۔",
  ],
  "story.workshop2": [
    "Stones are set last, by hand, under a loupe. Every piece is polished, checked for sharp edges and weak clasps, then hallmarked before it goes into the tray.",
    "نگ آخر میں، ہاتھ سے، عدسے کے نیچے جڑے جاتے ہیں۔ ہر زیور پالش ہوتا ہے، تیز کناروں اور کمزور کنڈوں کے لیے دیکھا جاتا ہے، پھر ٹرے میں جانے سے پہلے ہال مارک لگتا ہے۔",
  ],
  "story.workshop3": [
    "Bridal work is made to order and is ready within ten days. We send photographs through the making so nothing is a surprise at the end.",
    "برائیڈل زیور آرڈر پر بنتا ہے اور دس دن میں تیار ہو جاتا ہے۔ بنتے وقت تصاویر بھیجتے رہتے ہیں تاکہ آخر میں کوئی بات حیران کن نہ ہو۔",
  ],
  "story.standards": ["What we stand behind", "ہماری ضمانت"],
  "story.standardsBody": [
    "Four things a customer can hold us to, on every piece, every time.",
    "چار باتیں جن پر گاہک ہر زیور پر، ہر بار ہمیں پرکھ سکتا ہے۔",
  ],
  "story.visit": ["Come and see the work", "آئیں اور کام خود دیکھیں"],
  "story.visitBody": [
    "The full range is on the tray at the counter, and the scale is on the table. We are open Saturday to Thursday, 11:00am to 8:00pm, and closed on Friday.",
    "سارا مال کاؤنٹر پر ٹرے میں ہے، اور ترازو میز پر۔ ہم ہفتہ سے جمعرات صبح 11 سے رات 8 بجے تک کھلے ہیں، جمعہ کو چھٹی ہوتی ہے۔",
  ],
  "story.find": ["Find the shop", "دکان کا پتہ"],

  // The founder
  "founder.name": ["Haji Ashraf Siddiqui", "حاجی اشرف صدیقی"],
  "founder.role": ["Founder", "بانی"],
  "founder.lead": [
    "Founder of Al-Madina Jewellers. He opened it in {year}, in Sarafa Market, Mandi Bahauddin.",
    "المدینہ جیولرز کے بانی۔ انہوں نے {year} میں صرافہ بازار، منڈی بہاءالدین میں دکان کھولی۔",
  ],
  "founder.offices": ["Offices he holds", "ان کے عہدے"],
  "founder.life": ["A shop, and then a clinic", "پہلے دکان، پھر کلینک"],
  "founder.quote": [
    "“The weight on the bill is the weight in your hand.”",
    "”جو وزن بل پر ہے، وہی وزن آپ کے ہاتھ میں ہے۔“",
  ],
  "founder.quoteBy": [
    "The rule he repeated to every customer",
    "وہ اصول جو وہ ہر گاہک کو دہراتے تھے",
  ],
  "founder.rules": ["Three rules, still running the counter", "تین اصول، آج بھی کاؤنٹر پر"],

  // Visiting cards
  "card.call": ["Call", "کال"],
  "card.callName": ["Call {name}", "{name} کو کال کریں"],
  "card.share": ["Share", "شیئر"],
  "card.shareName": ["Share {name}'s card", "{name} کا کارڈ شیئر کریں"],
  "card.save": ["Save contact", "محفوظ کریں"],
  "card.saveName": ["Save {name} in your contacts", "{name} کا نمبر محفوظ کریں"],
  "card.sendFailed": ["The card could not be shared.", "کارڈ شیئر نہیں ہو سکا۔"],
  "card.saveFailed": ["Your Contacts app did not open.", "فون کی کانٹیکٹس ایپ نہیں کھلی۔"],

  // Contact
  "contact.eyebrow": ["Contact", "رابطہ"],
  "contact.title": ["Talk to the shop", "دکان سے بات کریں"],
  "contact.lead": [
    "WhatsApp is the fastest way to reach us. Or send the form below and we will call you back.",
    "ہم تک پہنچنے کا سب سے تیز طریقہ واٹس ایپ ہے۔ یا نیچے فارم بھیج دیں، ہم آپ کو کال کر لیں گے۔",
  ],
  "contact.addressHours": ["Address, hours and directions", "پتہ، اوقات اور راستہ"],
  "contact.whatsapp": ["WhatsApp {number}", "واٹس ایپ {number}"],
  "contact.failed": [
    "That did not send. Please try again, or message us on WhatsApp.",
    "پیغام نہیں گیا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر پیغام بھیجیں۔",
  ],
  "contact.sentTitle": ["We have it", "ہمیں مل گیا"],
  "contact.sentBody": [
    "Somebody from the shop will call you back. If it is urgent, WhatsApp is faster.",
    "دکان سے کوئی آپ کو کال کرے گا۔ جلدی ہو تو واٹس ایپ زیادہ تیز ہے۔",
  ],
  "contact.formTitle": ["Ask us to call you", "ہم آپ کو کال کریں"],
  "contact.name": ["Your name", "آپ کا نام"],
  "contact.phone": ["Phone", "فون"],
  "contact.email": ["Email (optional)", "ای میل (اختیاری)"],
  "contact.emailNote": [
    "Only if you would rather be written to than called.",
    "صرف اگر آپ کال کی بجائے لکھ کر جواب چاہتے ہیں۔",
  ],
  "contact.subject": ["What about?", "کس بارے میں؟"],
  "contact.notSure": ["Not sure", "معلوم نہیں"],
  "contact.message": ["Message", "پیغام"],
  "contact.sending": ["Sending…", "بھیجا جا رہا ہے…"],
  "contact.send": ["Send it to the shop", "دکان کو بھیجیں"],
  "contact.nothingCharged": [
    "Nothing is charged and nothing is committed. We will call to talk it through.",
    "کوئی پیسہ نہیں لگتا، کوئی پابندی نہیں۔ ہم کال کر کے بات کر لیں گے۔",
  ],
  "contact.faqs": ["Asked often", "اکثر پوچھے جانے والے سوال"],

  // Settings
  "settings.title": ["Settings", "سیٹنگز"],
  "settings.language": ["Language", "زبان"],
  "settings.languageLabel": ["Show the app in", "ایپ کی زبان"],
  "settings.english": ["English", "English"],
  "settings.urdu": ["اردو", "اردو"],
  "settings.languageNote": [
    "Figures stay in English digits in both, the way they are on the shop's bills and its rate board.",
    "دونوں زبانوں میں ہندسے انگریزی میں رہتے ہیں، جیسے دکان کے بل اور ریٹ بورڈ پر ہوتے ہیں۔",
  ],
  "settings.notifications": ["Notifications", "اطلاعات"],
  "settings.checking": ["Checking this phone…", "فون دیکھا جا رہا ہے…"],
  "settings.unsupported": [
    "Notifications are not available here. They need the app as installed from Google Play, on a phone with Google Play services.",
    "یہاں اطلاعات دستیاب نہیں۔ اس کے لیے ایپ Google Play سے انسٹال ہونی چاہیے، اور فون میں Google Play services ہونی چاہئیں۔",
  ],
  "settings.blocked": [
    "Notifications are turned off for this app on your phone.",
    "آپ کے فون پر اس ایپ کی اطلاعات بند ہیں۔",
  ],
  "settings.blockedHow": [
    "Open the phone’s Settings → Apps → Al-Madina Jewellers → Notifications and allow them, then come back here.",
    "فون کی Settings ← Apps ← Al-Madina Jewellers ← Notifications کھول کر اجازت دیں، پھر یہاں واپس آئیں۔",
  ],
  "settings.allowed": ["I have allowed them", "میں نے اجازت دے دی"],
  "settings.goldRate": ["Gold rate", "سونے کا ریٹ"],
  "settings.every": ["Every change", "ہر تبدیلی پر"],
  "settings.everyDetail": [
    "The morning's rates, and again whenever the shop changes a gold rate during the day.",
    "صبح کے ریٹ، اور دن میں جب بھی دکان سونے کا ریٹ بدلے۔",
  ],
  "settings.daily": ["Once a day", "دن میں ایک بار"],
  "settings.dailyDetail": [
    "One notification the morning the shop sets the board, with the 24K and 22K rates.",
    "جس صبح دکان بورڈ لگائے، 24K اور 22K ریٹ کے ساتھ ایک اطلاع۔",
  ],
  "settings.off": ["Off", "بند"],
  "settings.offDetail": ["No rate notifications.", "ریٹ کی کوئی اطلاع نہیں۔"],
  "settings.newPieces": ["New pieces", "نئے زیورات"],
  "settings.newPiecesDetail": [
    "When the shop adds new pieces to its cases. Never more than once a day.",
    "جب دکان نئے زیورات رکھے۔ دن میں ایک بار سے زیادہ نہیں۔",
  ],
  "settings.target": ["Rate target", "ریٹ کا ہدف"],
  "settings.targetToday": ["Today: Rs. {amount} per tola", "آج: Rs. {amount} فی تولہ"],
  "settings.targetNoBoard": [
    "Today's rate is not on this phone yet.",
    "آج کا ریٹ ابھی اس فون پر نہیں آیا۔",
  ],
  "settings.targetAmount": ["Your rate, per tola", "آپ کا ریٹ، فی تولہ"],
  "settings.targetSet": ["Set", "لگائیں"],
  "settings.targetFalls": [
    "Told when {karat} falls to this.",
    "جب {karat} اس تک گرے، اطلاع ملے گی۔",
  ],
  "settings.targetRises": [
    "Told when {karat} rises to this.",
    "جب {karat} اس تک چڑھے، اطلاع ملے گی۔",
  ],
  "settings.targetSame": ["That is today's rate.", "یہ آج کا ریٹ ہے۔"],
  "settings.targetInvalid": ["Not a rate per tola.", "یہ فی تولہ ریٹ نہیں۔"],
  "settings.targetBelow": ["{karat} at Rs. {amount} or less", "{karat} Rs. {amount} یا اس سے کم"],
  "settings.targetAbove": [
    "{karat} at Rs. {amount} or more",
    "{karat} Rs. {amount} یا اس سے زیادہ",
  ],
  "settings.targetEach": [
    "Told each time the rate crosses it.",
    "ہر بار جب ریٹ اسے پار کرے، اطلاع ملے گی۔",
  ],
  "settings.targetRemove": ["Remove", "ہٹائیں"],
  "settings.saveFailed": [
    "That could not be saved just now, so nothing has changed. Check the connection and try again.",
    "ابھی محفوظ نہیں ہو سکا، اس لیے کچھ نہیں بدلا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔",
  ],
  "settings.telling": ["Telling the shop…", "دکان کو بتایا جا رہا ہے…"],
  "settings.yourGold": ["Your gold", "آپ کا سونا"],
  "settings.weekly": ["Weekly summary", "ہفتہ وار خلاصہ"],
  "settings.weeklyDetail": [
    "With the first rate of each week: how your gold moved, in percent.",
    "ہر ہفتے کے پہلے ریٹ کے ساتھ: آپ کا سونا کتنا بدلا، فیصد میں۔",
  ],
  "settings.gainMark": ["Tell me when my gold passes", "بتائیں جب میرا سونا یہ حد پار کرے"],
  "settings.gainOff": ["Off", "بند"],
  "settings.gainCost": ["What I paid", "میری لاگت"],
  "settings.gainOver": ["{pct}% over what I paid", "لاگت سے \u2066{pct}%\u2069 اوپر"],
  "settings.gainEach": [
    "Told each time it crosses, up or down.",
    "ہر بار جب یہ پار ہو، اوپر یا نیچے، اطلاع ملے گی۔",
  ],
  "settings.tied": [
    "This phone is tied to your gold record until you sign out. Percentages only, never amounts.",
    "سائن آؤٹ تک یہ فون آپ کے سونے کے ریکارڈ سے جڑا ہے۔ صرف فیصد، کبھی رقم نہیں۔",
  ],
  "settings.nothingElse": [
    "Nothing else is ever sent — no offers. The shop keeps this phone’s notification address and nothing about you.",
    "اس کے علاوہ کبھی کچھ نہیں بھیجا جاتا — کوئی آفر نہیں۔ دکان کے پاس صرف اس فون کا اطلاع والا پتہ ہوتا ہے، آپ کی کوئی معلومات نہیں۔",
  ],
  "settings.security": ["Security", "حفاظت"],
  "settings.lock": ["Fingerprint lock", "فنگر پرنٹ لاک"],
  "settings.lockDetail": [
    "Mera hisaab and My Gold Portfolio open only with your fingerprint or your PIN.",
    "میرا حساب اور میرا سونا صرف آپ کے فنگر پرنٹ یا PIN سے کھلیں گے۔",
  ],
  "settings.lockOn": ["On", "لگا ہوا ہے"],
  "settings.lockOff": ["Off", "بند ہے"],
  "settings.lockOffPrompt": ["Turn the fingerprint lock off", "فنگر پرنٹ لاک بند کریں"],
  "settings.lockKept": [
    "Fingerprint not confirmed, so the lock stays on.",
    "فنگر پرنٹ کی تصدیق نہیں ہوئی، اس لیے لاک لگا رہے گا۔",
  ],
  "settings.start": ["Start screen", "پہلی سکرین"],
  "settings.startLabel": ["When the app opens, show", "ایپ کھلنے پر دکھائیں"],
  "settings.startHome": ["Home", "ہوم"],
  "settings.startHomeDetail": [
    "The front page: today's rate, the collections and the shop.",
    "پہلا صفحہ: آج کا ریٹ، کلیکشن اور دکان۔",
  ],
  "settings.startLocal": ["Gold rate · Local", "سونے کا ریٹ · مقامی"],
  "settings.startLocalDetail": [
    "The shop's own board, straight away.",
    "دکان کا اپنا بورڈ، سیدھا۔",
  ],
  "settings.startIntl": ["Gold rate · Live International", "سونے کا ریٹ · عالمی لائیو"],
  "settings.startIntlDetail": [
    "World gold and silver, the economic calendar and the US interest rate.",
    "عالمی سونا اور چاندی، معاشی کیلنڈر اور امریکی شرح سود۔",
  ],
  "settings.startNote": [
    "Takes effect the next time you open the app.",
    "اگلی بار ایپ کھولنے پر لاگو ہوگا۔",
  ],
  "settings.appearance": ["Appearance", "شکل و صورت"],
  "settings.theme": ["Theme", "تھیم"],
  "settings.light": ["Light", "روشن"],
  "settings.dark": ["Dark", "گہرا"],
  "settings.phone": ["Same as the phone", "فون کے مطابق"],
  "settings.phoneDetail": [
    "Follows the phone’s own light or dark.",
    "فون کی اپنی روشن یا گہری سیٹنگ کے مطابق۔",
  ],
  "settings.themeNote": [
    "This is for the app’s own screens. Pages of the website, opened from the menu, keep the website’s own light appearance.",
    "یہ صرف ایپ کی اپنی سکرینوں کے لیے ہے۔ مینو سے کھلنے والے ویب سائٹ کے صفحے اپنی روشن شکل میں رہتے ہیں۔",
  ],
  "settings.currency": ["Currency", "کرنسی"],
  "settings.showIn": ["Show prices in", "قیمتیں دکھائیں"],
  "settings.pkrOnly": ["Pakistani rupees only", "صرف پاکستانی روپے"],
  "settings.pkrDetail": [
    "What the shop prices and bills in.",
    "دکان اسی میں قیمت اور بل بناتی ہے۔",
  ],
  "settings.with": ["Rupees, with {name} · {code}", "روپے، ساتھ {name} · {code}"],
  "cur.USD": ["US dollar", "امریکی ڈالر"],
  "cur.SAR": ["Saudi riyal", "سعودی ریال"],
  "cur.AED": ["UAE dirham", "اماراتی درہم"],
  "cur.QAR": ["Qatari riyal", "قطری ریال"],
  "cur.KWD": ["Kuwaiti dinar", "کویتی دینار"],
  "cur.OMR": ["Omani rial", "عمانی ریال"],
  "cur.GBP": ["British pound", "برطانوی پاؤنڈ"],
  "cur.EUR": ["Euro", "یورو"],
  "cur.CAD": ["Canadian dollar", "کینیڈین ڈالر"],
  "cur.AUD": ["Australian dollar", "آسٹریلین ڈالر"],
  "settings.usdNote": [
    "Converted at {rate} to the dollar — the interbank rate, taken {taken}.",
    "ڈالر {rate} کے حساب سے — انٹربینک ریٹ، {taken} کا۔",
  ],
  "settings.crossNote": [
    "Converted at {rate} — the interbank dollar (Rs. {dollar}, taken {taken}) crossed at the reference rate for {day}.",
    "{rate} کے حساب سے — انٹربینک ڈالر (Rs. {dollar}، {taken} کا) کو {day} کے ریفرنس ریٹ سے ملا کر۔",
  ],
  "settings.crossRate": ["Rs. {rate} to 1 {code}", "1 {code} = Rs. {rate}"],
  "settings.guide": [
    "A money changer’s rate differs, and the shop bills in rupees: the second figure is a guide, not a quotation.",
    "منی چینجر کا ریٹ مختلف ہوتا ہے، اور دکان روپے میں بل بناتی ہے: دوسری رقم صرف اندازہ ہے، قیمت نہیں۔",
  ],
  "settings.noRate": [
    "No recent rate for {code} has reached this phone, so prices are in rupees only for now. It needs a connection, and then it keeps.",
    "{code} کا تازہ ریٹ ابھی اس فون تک نہیں پہنچا، اس لیے فی الحال قیمتیں صرف روپے میں ہیں۔ ایک بار انٹرنیٹ ملے تو ریٹ محفوظ رہتا ہے۔",
  ],
  "settings.theDay": ["the day", "اس دن"],

  // Zakat
  "zakat.needsRates": [
    "Zakat on gold is worked from the day’s rates. Open the rate screen once with a connection and this will work without one from then on.",
    "سونے کی زکوٰۃ روز کے ریٹ سے نکلتی ہے۔ ایک بار انٹرنیٹ کے ساتھ ریٹ والی سکرین کھول لیں، پھر بغیر انٹرنیٹ کے بھی چلے گا۔",
  ],
  "zakat.msg.app": [
    "Worked out in the {shop} app: {link}",
    "{shop} ایپ میں حساب لگایا گیا: {link}",
  ],

  // Appointment
  "appt.eyebrow": ["Appointment", "ملاقات کا وقت"],
  "appt.title": ["Tell us when you are coming", "بتائیں آپ کب آ رہے ہیں"],
  "appt.lead": [
    "We will call to confirm. Nothing is held until we have spoken — this tells us when to expect you and what to have ready on the tray.",
    "ہم کال کر کے تصدیق کریں گے۔ بات ہونے تک کچھ روکا نہیں جاتا — اس سے ہمیں پتہ چلتا ہے کہ آپ کب آئیں گے اور کون سے زیور تیار رکھیں۔",
  ],
  "appt.hours": [
    "Open Saturday to Thursday, 11:00am to 8:00pm.",
    "ہفتہ سے جمعرات، صبح 11 سے رات 8 بجے تک کھلی ہے۔",
  ],
  "appt.closed": ["Closed on Friday.", "جمعہ کو بند۔"],
  "appt.failed": [
    "That did not send. Please try again, or message us on WhatsApp.",
    "نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں، یا واٹس ایپ پر پیغام بھیج دیں۔",
  ],
  "appt.askedFor": ["Asked for", "آپ نے یہ وقت مانگا"],
  "appt.notConfirmed": [
    "This is not confirmed yet. Somebody from the shop will call to agree the time with you.",
    "ابھی تصدیق نہیں ہوئی۔ دکان سے کوئی کال کر کے آپ کے ساتھ وقت طے کرے گا۔",
  ],
  "appt.waMessage": [
    "Assalam o Alaikum, I have asked for an appointment on {when}.",
    "السلام علیکم، میں نے {when} کے لیے ملاقات کا وقت مانگا ہے۔",
  ],
  "appt.confirmWa": ["Confirm it on WhatsApp", "واٹس ایپ پر تصدیق کریں"],
  "appt.when": ["When suits you", "آپ کے لیے کب ٹھیک ہے"],
  "appt.day": ["Day", "دن"],
  "appt.time": ["Time", "وقت"],
  "appt.reach": ["Where to reach you", "رابطے کی تفصیل"],
  "appt.reason": ["What about?", "کس لیے؟"],
  "appt.reasonNote": [
    "So the right pieces are on the tray when you arrive.",
    "تاکہ آپ کے آنے پر صحیح زیور تیار ہوں۔",
  ],
  "appt.notSure": ["Not sure", "معلوم نہیں"],
  "appt.more": ["Anything else (optional)", "کچھ اور (اختیاری)"],
  "appt.sending": ["Sending…", "بھیجا جا رہا ہے…"],
  "appt.ask": ["Ask for this time", "یہ وقت مانگیں"],
  "appt.nothingHeld": [
    "Nothing is charged and nothing is held. We will call to agree the time.",
    "نہ کوئی پیسے لیے جاتے ہیں نہ کچھ روکا جاتا ہے۔ ہم کال کر کے وقت طے کریں گے۔",
  ],

  // Custom order
  "co.waInstead": [
    "Assalam-o-Alaikum, I would like something made to order. May I send you a picture?",
    "السلام علیکم، مجھے آرڈر پر کچھ بنوانا ہے۔ کیا میں تصویر بھیج سکتا/سکتی ہوں؟",
  ],
  "co.waVoice": [
    "Assalam-o-Alaikum, I would like something made to order. I am sending a voice note.",
    "السلام علیکم، مجھے آرڈر پر کچھ بنوانا ہے۔ وائس نوٹ بھیج رہا/رہی ہوں۔",
  ],
  "co.notPicture": [
    "That file is not a picture. JPEG, PNG, WebP or HEIC, please.",
    "یہ فائل تصویر نہیں۔ JPEG، PNG، WebP یا HEIC بھیجیں۔",
  ],
  "co.needSomething": [
    "Add a picture, a description or a voice note so we know what to make.",
    "تصویر، تفصیل یا وائس نوٹ شامل کریں تاکہ ہمیں پتہ ہو کیا بنانا ہے۔",
  ],
  "co.couldNotSend": ["Could not send that just now.", "ابھی نہیں بھیجا جا سکا۔"],
  "co.title": ["Have it made", "آرڈر پر بنوائیں"],
  "co.lead": [
    "Show us a picture, write it down, or both. Our workshop has been making pieces to order since 1980 — most of what leaves this shop was somebody’s idea first.",
    "ہمیں تصویر دکھائیں، لکھ کر بتائیں، یا دونوں۔ ہماری ورکشاپ 1980 سے آرڈر پر زیور بنا رہی ہے — اس دکان سے نکلنے والا زیادہ تر زیور پہلے کسی کا خیال تھا۔",
  ],
  "co.what": ["What would you like made?", "آپ کیا بنوانا چاہتے ہیں؟"],
  "co.either": [
    "Either one is enough. Most people send a picture and a sentence.",
    "کوئی ایک بھی کافی ہے۔ زیادہ تر لوگ ایک تصویر اور ایک جملہ بھیجتے ہیں۔",
  ],
  "co.removePicture": ["Remove this picture", "یہ تصویر ہٹائیں"],
  "co.addPicture": ["Add a picture", "تصویر شامل کریں"],
  "co.addPictureNote": [
    "Something you saw, something you own, or something you found online",
    "کوئی دیکھا ہوا، اپنا، یا آن لائن ملا ہوا زیور",
  ],
  "co.describe": ["Describe it", "تفصیل لکھیں"],
  "co.describePlaceholder": [
    "A 22K set like my mother's — heavy chokar, with pearls. For a wedding in December.",
    "امی جیسا 22 قیراط کا سیٹ — بھاری چوکر، موتیوں کے ساتھ۔ دسمبر کی شادی کے لیے۔",
  ],
  "co.piece": ["The piece", "زیور"],
  "co.kind": ["What kind of piece?", "کس قسم کا زیور؟"],
  "co.notSureYet": ["Not sure yet", "ابھی طے نہیں"],
  "co.sizeNote": [
    "Not sure? Leave it — we size in the shop at no charge.",
    "معلوم نہیں؟ چھوڑ دیں — دکان پر مفت ناپ لیتے ہیں۔",
  ],
  "co.sizePlaceholder": [
    "16, or 2.4 inches — whatever you know",
    "16، یا 2.4 انچ — جو بھی معلوم ہو",
  ],
  "co.city": ["City (optional)", "شہر (اختیاری)"],
  "co.nothingCommitted": [
    "Nothing is charged and nothing is committed. We will call to talk it through, and quote against the gold rate on the day the work is agreed.",
    "نہ کوئی پیسے لیے جاتے ہیں نہ کوئی پابندی۔ ہم کال کر کے بات کریں گے، اور قیمت اس دن کے سونے کے ریٹ پر بتائیں گے جس دن کام طے ہو۔",
  ],
  "co.sendWa": ["Send it on WhatsApp instead", "اس کے بجائے واٹس ایپ پر بھیجیں"],
  "co.sentTitle": ["We have it", "ہمیں مل گیا"],
  "co.reference": ["Your reference is {reference}", "آپ کا حوالہ نمبر {reference} ہے"],
  "co.sentBody": [
    "We will look at what you sent and call you to talk it through — the weight, the stones and what it will come to. Nothing is committed until you say so.",
    "ہم آپ کا بھیجا ہوا دیکھ کر کال کریں گے — وزن، نگینے اور کل قیمت پر بات ہوگی۔ آپ کے کہے بغیر کچھ طے نہیں ہوگا۔",
  ],
  "co.waSent": [
    "Assalam-o-Alaikum, I sent a custom order — {reference}.",
    "السلام علیکم، میں نے آرڈر بھیجا ہے — {reference}۔",
  ],
  "co.addWa": ["Add to it on WhatsApp", "واٹس ایپ پر مزید بتائیں"],
  "co.browse": ["Browse the collections", "کلیکشن دیکھیں"],
  "co.sayIt": ["Easier to say it out loud?", "بول کر بتانا آسان ہے؟"],
  "co.cannotRecordHere": [
    "This phone cannot record here — send a voice note on WhatsApp",
    "یہ فون یہاں ریکارڈ نہیں کر سکتا — واٹس ایپ پر وائس نوٹ بھیجیں",
  ],
  "co.cannotRecord": [
    "This phone cannot record audio. Please write it, or send it on WhatsApp.",
    "یہ فون آواز ریکارڈ نہیں کر سکتا۔ لکھ دیں، یا واٹس ایپ پر بھیج دیں۔",
  ],
  "co.noMic": [
    "We could not reach the microphone. Allow it in Settings, or write it instead.",
    "مائیکروفون تک رسائی نہیں ہو سکی۔ سیٹنگز میں اجازت دیں، یا لکھ دیں۔",
  ],
  "co.yourVoice": ["Your voice note", "آپ کا وائس نوٹ"],
  "co.recordAgain": ["Record again", "دوبارہ ریکارڈ کریں"],
  "co.stop": ["Stop recording", "ریکارڈنگ بند کریں"],
  "co.record": ["Or record a voice note", "یا وائس نوٹ ریکارڈ کریں"],

  // Account — the ledger. The "English" side here is the shop's Roman Urdu,
  // which the screen has always used; see src/lib/strings/ledger.ts.
  "acct.checking": ["Checking…", "دیکھ رہے ہیں…"],
  "acct.signInFailed": ["Sign in nahi ho saka.", "سائن ان نہیں ہو سکا۔"],
  "acct.title": ["Mera hisaab", "میرا حساب"],
  "acct.lead": ["Liya, diya aur balance.", "لیا، دیا اور بقایا۔"],
  "acct.mobile": ["Mobile number", "موبائل نمبر"],
  "acct.signingIn": ["Dekh rahe hain…", "دیکھ رہے ہیں…"],
  "acct.signIn": ["Sign in", "سائن ان"],
  "acct.opensAtShop": [
    "Account dukaan se khulta hai. PIN bhool gaye to dukaan par raabta karein —",
    "اکاؤنٹ دکان سے کھلتا ہے۔ PIN بھول گئے تو دکان سے رابطہ کریں —",
  ],
  "acct.noLedger": [
    "Is sign-in ke saath koi customer account nahi hai.",
    "اس سائن ان کے ساتھ کوئی کسٹمر اکاؤنٹ نہیں ہے۔",
  ],
  "acct.signOut": ["Sign out", "سائن آؤٹ"],
  "acct.ledgerFailed": ["Hisaab nahi aaya.", "حساب نہیں آیا۔"],
  "acct.loading": ["Hisaab aa raha hai…", "حساب آ رہا ہے…"],
  "acct.yourCredit": ["Aap ka jama", "آپ کا جمع"],
  "acct.balance": ["Baqaya", "بقایا"],
  "acct.owes": ["Aap ke zimme", "آپ کے ذمے"],
  "acct.credit": ["Dukaan ke paas", "دکان کے پاس"],
  "acct.clear": ["Hisaab barabar", "حساب برابر"],
  "acct.ask": ["Dukaan se raabta karein", "دکان سے رابطہ کریں"],
  "acct.totalTaken": ["Kul liya", "کل لیا"],
  "acct.totalGiven": ["Kul diya", "کل دیا"],
  "acct.metalHeld": ["{metal} dukaan ke paas", "{metal} دکان کے پاس"],
  "acct.metalOver": ["{metal} zyada nikla", "{metal} زیادہ نکلا"],
  "acct.hisaab": ["Hisaab", "حساب"],
  "acct.empty": ["Abhi koi entry nahi.", "ابھی کوئی اندراج نہیں۔"],
  "acct.sendFailed": ["Bheja nahi ja saka.", "بھیجا نہیں جا سکا۔"],
  "acct.sending": ["Bhej rahe hain…", "بھیج رہے ہیں…"],
  "acct.sendStatement": ["Statement bhejein", "اسٹیٹمنٹ بھیجیں"],
  "acct.making": ["Ban raha hai…", "بن رہا ہے…"],
  "acct.picture": ["Tasveer", "تصویر"],
  "acct.changePin": ["PIN badlein", "PIN بدلیں"],
  "acct.pinLength": ["PIN {n} hindson ka hona chahiye.", "PIN {n} ہندسوں کا ہونا چاہیے۔"],
  "acct.pinMismatch": ["Dono PIN aik jaise nahi hain.", "دونوں PIN ایک جیسے نہیں ہیں۔"],
  "acct.pinFailed": ["PIN tabdeel nahi hua.", "PIN تبدیل نہیں ہوا۔"],
  "acct.pinChanged": ["PIN tabdeel ho gaya.", "PIN تبدیل ہو گیا۔"],
  "acct.newPin": ["Naya PIN", "نیا PIN"],
  "acct.again": ["Dobara", "دوبارہ"],
  "acct.save": ["Save", "محفوظ کریں"],
  "acct.close": ["Band", "بند"],

  // The fingerprint lock (lib/fingerprint-lock.ts), in the ledger's Roman Urdu.
  "lock.switch": ["Fingerprint lock", "فنگر پرنٹ لاک"],
  "lock.switchDetail": [
    "Mera hisaab aur My Gold Portfolio sirf aap ki fingerprint ya PIN se khulenge.",
    "میرا حساب اور میرا سونا صرف آپ کے فنگر پرنٹ یا PIN سے کھلیں گے۔",
  ],
  "lock.title": ["Mera hisaab lock hai", "میرا حساب لاک ہے"],
  "lock.prompt": ["Mera hisaab kholein", "میرا حساب کھولیں"],
  "lock.usePin": ["PIN se kholein", "PIN سے کھولیں"],
  "lock.fingerprint": ["Fingerprint se kholein", "فنگر پرنٹ سے کھولیں"],
  "lock.orPin": ["Ya apna PIN likhein", "یا اپنا PIN لکھیں"],
  "lock.open": ["Kholein", "کھولیں"],
  "lock.opening": ["Khol rahe hain…", "کھول رہے ہیں…"],
  "lock.notRecognised": ["Fingerprint nahi pehchani gayi.", "فنگر پرنٹ نہیں پہچانا گیا۔"],
  "lock.lockedOut": ["Bohat zyada koshishein. PIN se kholein.", "بہت زیادہ کوششیں۔ PIN سے کھولیں۔"],
  "lock.unavailable": [
    "Is phone par fingerprint set nahi. PIN se kholein.",
    "اس فون پر فنگر پرنٹ سیٹ نہیں۔ PIN سے کھولیں۔",
  ],
  "lock.wrongPin": ["PIN theek nahi.", "PIN ٹھیک نہیں۔"],
  "lock.tooMany": [
    "Bohat zyada koshishein. Thori dair baad dobara try karein.",
    "بہت زیادہ کوششیں۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
  ],

  // My Gold Portfolio. Plain English, like the calculators: it is for anybody,
  // not only the shop's customers. The library's own failures arrive in the
  // ledger's Roman Urdu and are put into Urdu script by ledgerProblem.
  //
  // Two words the Urdu keeps away from, because Mera hisaab is two screens
  // off and means something else by them. وصول is money owed and collected,
  // so a realised or unrealised gain is a فرق, from cost or on a sale. حساب is
  // the shop's book, so the portfolio is the customer's ریکارڈ of their gold.
  "pf.title": ["My Gold Portfolio", "میرا سونا"],
  // Its fingerprint lock (components/Locked.tsx): the same lock as Mera
  // hisaab's, in this screen's plain English.
  "pfl.title": ["My Gold Portfolio is locked", "میرا سونا لاک ہے"],
  "pfl.prompt": ["Open My Gold Portfolio", "میرا سونا کھولیں"],
  "pfl.usePin": ["Use PIN", "PIN استعمال کریں"],
  "pfl.fingerprint": ["Open with fingerprint", "فنگر پرنٹ سے کھولیں"],
  "pfl.orPin": ["Or type your PIN", "یا اپنا PIN لکھیں"],
  "pfl.open": ["Open", "کھولیں"],
  "pfl.opening": ["Opening…", "کھول رہے ہیں…"],
  "pfl.notRecognised": ["Fingerprint not recognised.", "فنگر پرنٹ نہیں پہچانا گیا۔"],
  "pfl.lockedOut": ["Too many tries. Use your PIN.", "بہت زیادہ کوششیں۔ PIN سے کھولیں۔"],
  "pfl.unavailable": [
    "No fingerprint is set on this phone. Use your PIN.",
    "اس فون پر فنگر پرنٹ سیٹ نہیں۔ PIN سے کھولیں۔",
  ],
  "pfl.wrongPin": ["Wrong PIN.", "PIN ٹھیک نہیں۔"],
  "pfl.tooMany": [
    "Too many tries. Try again a little later.",
    "بہت زیادہ کوششیں۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
  ],
  "pfl.failed": ["Could not check. Try again.", "تصدیق نہیں ہو سکی۔ دوبارہ کوشش کریں۔"],
  "pf.lead": ["Your gold, at today’s board.", "آپ کا سونا، آج کے ریٹ پر۔"],
  "pf.signUp": ["Create an account", "اکاؤنٹ بنائیں"],
  "pf.creating": ["Creating…", "بن رہا ہے…"],
  "pf.toSignUp": ["New here? Create an account", "نئے ہیں؟ اکاؤنٹ بنائیں"],
  "pf.toSignIn": ["Have an account? Sign in", "اکاؤنٹ ہے؟ سائن ان کریں"],
  "pf.ledgerWorks": [
    "Your Mera hisaab number and PIN work here too.",
    "میرا حساب والا نمبر اور PIN یہاں بھی چلتا ہے۔",
  ],
  "pf.ledgerUsed": [
    "Signed in with your Mera hisaab account. No new account was made.",
    "آپ کے میرا حساب والے اکاؤنٹ سے سائن ان ہو گیا۔ نیا اکاؤنٹ نہیں بنا۔",
  ],
  "pf.shopPin": [
    "Have a PIN from the shop? Sign in with it.",
    "دکان کا PIN ہے؟ اسی سے سائن ان کریں۔",
  ],
  "pf.choosePin": ["Choose a {n}-digit PIN", "{n} ہندسوں کا PIN چنیں"],
  "pf.pinAgain": ["The same PIN again", "وہی PIN دوبارہ"],
  "pf.loading": ["Loading…", "آ رہا ہے…"],
  "pf.unreachable": ["Could not reach the shop.", "دکان سے رابطہ نہیں ہو سکا۔"],
  "pf.lastBoard": ["Last board seen: {date}", "آخری ریٹ: {date}"],
  "pf.value": ["Value today", "آج کی مالیت"],
  "pf.estimate": ["Estimate", "اندازہ"],
  "pf.noBoard": ["No board to value it at.", "مالیت کے لیے ریٹ نہیں ملا۔"],
  "pf.unpriced": ["No board rate for {list}.", "{list} کا ریٹ بورڈ پر نہیں۔"],
  "pf.inconsistent": [
    "These entries do not add up. Please ask the shop.",
    "یہ اندراجات آپس میں نہیں ملتے۔ دکان سے پوچھیں۔",
  ],
  "pf.unrealised": ["Unrealised", "لاگت سے فرق"],
  "pf.valuedAt": ["Board of {stamp}", "{stamp} کا ریٹ"],
  "pf.holdings": ["Holdings", "موجود سونا"],
  "pf.cost": ["Total cost", "کل لاگت"],
  "pf.realised": ["Realised", "فروخت پر فرق"],
  "pf.byPurity": ["By purity", "قیراط وار"],
  "pf.costPerTola": ["Cost {amount} / tola", "لاگت {amount} فی تولہ"],
  "pf.recent": ["Recent entries", "حالیہ اندراجات"],
  "pf.bought": ["Bought", "خریدا"],
  "pf.sold": ["Sold", "بیچا"],
  "pf.adjusted": ["Adjustment", "درستی"],
  "pf.empty": ["No entries yet.", "ابھی کوئی اندراج نہیں۔"],
  "pf.delete": ["Delete my account", "میرا اکاؤنٹ ختم کریں"],
  "pf.deleteWarning": [
    "Your portfolio and every entry in it will be deleted for good.",
    "آپ کے سونے کا ریکارڈ اور اس کے سارے اندراجات ہمیشہ کے لیے مٹ جائیں گے۔",
  ],
  "pf.deleteKeepsLedger": [
    "Your account with the shop stays as it is.",
    "دکان کا حساب ویسے ہی رہے گا۔",
  ],
  "pf.deleteYes": ["Delete for good", "ہمیشہ کے لیے ختم کریں"],
  "pf.deleting": ["Deleting…", "ختم ہو رہا ہے…"],
  "pf.cancel": ["Cancel", "منسوخ"],
  "pf.deletedAccount": ["Your account has been deleted.", "آپ کا اکاؤنٹ ختم کر دیا گیا۔"],
  "pf.deletedPortfolio": [
    "Your portfolio has been deleted.",
    "آپ کے سونے کا ریکارڈ ختم کر دیا گیا۔",
  ],
  "pf.addPurchase": ["Add purchase", "خریداری درج کریں"],
  "pf.recordSale": ["Record sale", "فروخت درج کریں"],
  "pf.savedPurchase": ["Purchase saved.", "خریداری محفوظ ہو گئی۔"],
  "pf.savedSale": ["Sale saved.", "فروخت محفوظ ہو گئی۔"],
  "pf.savedEdit": ["Changes saved.", "تبدیلی محفوظ ہو گئی۔"],
  "pf.deletedEntry": [
    "Entry deleted. It is kept in Changes.",
    "اندراج ختم ہو گیا۔ یہ تبدیلیوں میں محفوظ ہے۔",
  ],
  "pf.allEntries": ["All entries", "تمام اندراجات"],

  "pfb.count": ["{n} entries", "{n} اندراجات"],
  "pfb.countOf": ["{n} of {total} entries", "{total} میں سے {n} اندراجات"],
  "pfb.search": ["Search", "تلاش"],
  "pfb.searchHint": ["Name or note", "نام یا نوٹ"],
  "pfb.dates": ["Dates", "تاریخیں"],
  "pfb.none": ["No entries match.", "کوئی اندراج نہیں ملا۔"],
  "pfb.clear": ["Show all", "سب دکھائیں"],
  "pfb.changes": ["Changes", "تبدیلیاں"],
  "pfb.picture": ["Picture", "تصویر"],
  "pfb.pdf": ["PDF", "PDF"],
  "pfb.making": ["Making…", "بن رہا ہے…"],
  "pfb.statement": ["Gold statement", "سونے کی اسٹیٹمنٹ"],
  "pfb.sendFailed": ["Could not make the statement.", "اسٹیٹمنٹ نہیں بن سکی۔"],

  "pfd.purchase": ["Purchase", "خریداری"],
  "pfd.sale": ["Sale", "فروخت"],
  "pfd.amount": ["Amount", "رقم"],
  "pfd.edit": ["Edit", "تبدیل کریں"],
  "pfd.delete": ["Delete", "ختم کریں"],
  "pfd.deleteTitle": ["Delete this entry?", "یہ اندراج ختم کریں؟"],
  "pfd.deleteBody": ["{what}. It stays in Changes.", "{what}۔ یہ تبدیلیوں میں رہے گا۔"],
  "pfd.soldFromIt": [
    "Gold from this purchase has been sold. Correct that sale first.",
    "اس خریداری میں سے سونا بیچا جا چکا ہے۔ پہلے وہ فروخت درست کریں۔",
  ],
  "pfd.missing": ["This entry is no longer in your book.", "یہ اندراج اب آپ کے ریکارڈ میں نہیں۔"],

  "pfc.title": ["Changes", "تبدیلیاں"],
  "pfc.insert": ["Added", "درج کیا"],
  "pfc.update": ["Edited", "تبدیل کیا"],
  "pfc.delete": ["Deleted", "ختم کیا"],
  "pfc.none": ["No changes yet.", "ابھی کوئی تبدیلی نہیں۔"],
  "pfc.latest": ["The latest {n} changes.", "آخری {n} تبدیلیاں۔"],
  "pfc.with": ["With", "کس کے ساتھ"],

  // The analytics screen: the value chart and the trading totals.
  "pf.analytics": ["Analytics", "تجزیہ"],
  "pfa.value": ["Value", "مالیت"],
  "pfa.cost": ["Cost", "لاگت"],
  "pfa.gap": ["Difference", "فرق"],
  "pfa.window": ["Period", "مدت"],
  "pfa.days": ["{n} days", "{n} دن"],
  "pfa.all": ["All", "سب"],
  "pfa.lakh": ["lakh", "لاکھ"],
  "pfa.crore": ["cr", "کروڑ"],
  "pfa.chartAlt": [
    "Value and cost of your gold, {from} to {to}",
    "آپ کے سونے کی مالیت اور لاگت، {from} سے {to} تک",
  ],
  "pfa.since": ["Board record from {date}", "بورڈ کا ریکارڈ {date} سے"],
  "pfa.estimated": ["≈ Some days are estimates.", "≈ کچھ دن اندازہ ہیں۔"],
  "pfa.missing": [
    "Days with no rate for {list} are left out.",
    "{list} کے ریٹ کے بغیر دن شامل نہیں۔",
  ],
  "pfa.thin": ["The chart starts on the second board day.", "چارٹ دوسرے بورڈ والے دن سے بنے گا۔"],
  "pfa.none": [
    "No board day since your first entry yet.",
    "پہلے اندراج کے بعد ابھی کوئی بورڈ نہیں آیا۔",
  ],
  "pfa.now": ["Now", "اب"],
  "pfa.trading": ["Bought and sold", "خرید و فروخت"],
  "pfa.charges": ["Making and other charges", "بنوائی اور دیگر اخراجات"],
  "pfa.held": ["Held", "موجود"],
  "pfa.avgRate": ["Average rate paid", "اوسط ادا شدہ ریٹ"],
  "pfa.boardRate": ["Today’s board", "آج کا بورڈ"],
  "pfa.perTola": ["{amount} / tola", "{amount} فی تولہ"],

  // The add-purchase / record-sale form.
  "pfe.back": ["Back", "واپس"],
  "pfe.titlePurchase": ["Add purchase", "خریداری درج کریں"],
  "pfe.titleSale": ["Record sale", "فروخت درج کریں"],
  "pfe.date": ["Date", "تاریخ"],
  "pfe.weight": ["Weight", "وزن"],
  "pfe.weightUnit": ["Weight unit", "وزن کی اکائی"],
  "pfe.gram": ["Gram", "گرام"],
  "pfe.tola": ["Tola", "تولہ"],
  "pfe.held": ["You hold {weight}", "آپ کے پاس {weight}"],
  "pfe.purity": ["Purity", "قیراط"],
  "pfe.rate": ["Rate", "ریٹ"],
  "pfe.rateUnit": ["Rate per", "ریٹ فی"],
  "pfe.perGram": ["per gram", "فی گرام"],
  "pfe.perTola": ["per tola", "فی تولہ"],
  "pfe.board": ["Board {rate} {unit}", "بورڈ {rate} {unit}"],
  "pfe.boardEstimate": ["Worked out {rate} {unit}", "حساب سے {rate} {unit}"],
  "pfe.useBoard": ["Use board rate", "بورڈ ریٹ لگائیں"],
  "pfe.amountPaid": ["Amount paid for the gold", "سونے کی قیمت"],
  "pfe.amountReceived": ["Amount received", "ملی ہوئی رقم"],
  "pfe.worth": ["Gold at this rate: {amount}", "اس ریٹ پر سونا: {amount}"],
  "pfe.difference": ["Difference {amount}", "فرق {amount}"],
  "pfe.making": ["Making charges", "بنوائی"],
  "pfe.other": ["Other charges", "دیگر اخراجات"],
  "pfe.from": ["Bought from", "کس سے خریدا"],
  "pfe.to": ["Sold to", "کس کو بیچا"],
  "pfe.notes": ["Notes", "نوٹ"],
  "pfe.total": ["Total cost {amount}", "کل لاگت {amount}"],
  "pfe.savePurchase": ["Save purchase", "خریداری محفوظ کریں"],
  "pfe.saveSale": ["Save sale", "فروخت محفوظ کریں"],
  "pfe.titleEditPurchase": ["Edit purchase", "خریداری تبدیل کریں"],
  "pfe.titleEditSale": ["Edit sale", "فروخت تبدیل کریں"],
  "pfe.saveChanges": ["Save changes", "تبدیلی محفوظ کریں"],
  "pfe.noHoldings": ["Nothing held to sell yet.", "ابھی بیچنے کو کچھ نہیں۔"],

  "pfe.problem.date": ["Pick a date from 1990 onwards.", "1990 کے بعد کی تاریخ چنیں۔"],
  "pfe.problem.future": ["The date cannot be after today.", "تاریخ آج کے بعد کی نہیں ہو سکتی۔"],
  "pfe.problem.weight": ["Enter the weight.", "وزن لکھیں۔"],
  "pfe.problem.oversell": ["You hold only {weight}.", "آپ کے پاس صرف {weight} ہے۔"],
  "pfe.problem.purity": ["Pick the purity.", "قیراط چنیں۔"],
  "pfe.problem.rate": ["Enter the rate.", "ریٹ لکھیں۔"],
  "pfe.problem.amount": ["Enter the amount.", "رقم لکھیں۔"],
  "pfe.problem.charges": ["Enter a figure, or leave it empty.", "رقم لکھیں یا خالی چھوڑ دیں۔"],
  "pfe.problem.counterparty": ["Keep it to 80 letters.", "80 حروف تک رکھیں۔"],
  "pfe.problem.notes": ["Keep it to 300 letters.", "300 حروف تک رکھیں۔"],
});

export const useT = makeUseT(APP);
export type AppKey = keyof typeof APP;
