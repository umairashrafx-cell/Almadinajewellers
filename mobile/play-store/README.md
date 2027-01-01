# Google Play listing — Al-Madina Jewellers

Everything to paste or upload in the Play Console. The app opens on its own
rate board, calculator and saved pieces, and shows
https://www.almadinajeweller.com for everything else — so any change to the
website still appears in the app without a new release. It is a Capacitor app — see
[`../README.md`](../README.md) for how it is built — and it replaces the
Trusted Web Activity that was on Play before it, keeping the same package name,
the same upload key, and therefore the same listing, installs and reviews.

Keep this file in step with the site. If a form gains a field or analytics is
switched on, update `/privacy-policy` **and** the Data safety answers below —
Google checks that they agree.

---

## Files to upload

| Play Console field | File                                                                                                       | Spec                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| App icon           | `play-icon-512.png`                                                                                        | 512 × 512 PNG             |
| Feature graphic    | `feature-graphic-2026-1024x500.png` (new, built on the app) or `feature-graphic-1024x500.png` (brand only) | 1024 × 500 PNG, no alpha  |
| Phone screenshots  | `screenshots-2026/phone-1…8-*.png`                                                                         | 1080 × 1920 PNG, 8 images |

**The 2026 set** (`screenshots-2026/`) is real captures of the app's own
screens, framed with a caption in English and Urdu. It replaces `screenshots/`,
which shows the website the app used to be and is kept only until the new set
is uploaded.

- `raw/` — the captures as taken, 1080 × 1920, before framing.
- `captions.json` — the caption for each screen, in listing order. Every claim
  must be one [`docs/aso/FEATURE_AUDIT.md`](../../docs/aso/FEATURE_AUDIT.md)
  marks Implemented.
- `templates/` — the frame and the feature graphic, as HTML in the brand's
  colours and type.

To rebuild them, with the app's dev server running (`bun run dev`):

```
bun run store:shots      # capture raw/, then frame them and the feature graphic
bun run store:check      # every image against Play's sizes, alpha and file-size rules
```

`store:shots -- frames` re-frames without re-capturing, and `SHOT=rate,saved`
retakes only those screens. The figures in the pictures are whatever the shop
had published when they were taken.

The current set is release 19 (2.12), and its raw captures came from the debug
APK on an Android emulator rather than from the dev server: a 1080 × 1920 app
area at 480 dpi, captured through the WebView's own debugger. It shows the
board of 26 December 2026. My Gold Portfolio is a throwaway test account's,
with three sample purchases at the rates the shop published on their dates;
the account has since been deleted. Mera hisaab is shown at its sign-in
screen. The script only reaches the portfolio's sign-in screen, so a full run
replaces that picture: use `SHOT=` for the others.

---

## App details

The listing text below is what this file has carried until now. Its
replacement — new title, short and full description, English and Urdu — is
[`docs/aso/PLAY_STORE_METADATA.md`](../../docs/aso/PLAY_STORE_METADATA.md),
checked against Play's limits by `bun run check:play-metadata` at the repo
root. Two lines below over-claim for the app and are dropped there: the
estimator under _Sell your gold_ and sharing the rate as a picture.

**App name** (30 characters max)

```
Al-Madina Jewellers
```

**Short description** (80 characters max)

```
Today's gold rate in Mandi Bahauddin, hallmarked jewellery and sell-gold quotes.
```

**Full description** (4,000 characters max)

```
Al-Madina Jewellers has sold and bought gold in Sarafa Market, Mandi Bahauddin, since 1980. This app brings the shop to your phone: the day's rates, the jewellery, and a straight answer on what your gold is worth.

TODAY'S GOLD RATE
• The rates the shop publishes each day for 24K, 23.65K and 22K gold and for silver, per tola and per gram
• The time the rates were last updated
• A notification each morning, if you want one, as soon as the board is set
• A calculator that turns a weight in grams or tola into a value
• Share the day's rates on WhatsApp, as text or as a picture

WORKS WITHOUT A SIGNAL
• The rate board, the calculator and your saved pieces open whether or not you have a connection
• Each one tells you when the figures were last taken, so you always know what you are reading
• The rest of the shop — the catalogue, the forms — needs a connection as usual

JEWELLERY
• Browse bridal sets, bangles, rings, earrings, lockets and chains, and silver
• Each piece shows its karat and weight, with the price worked out against the day's rate
• Save pieces to your wishlist and send an order request, or ask about any piece on WhatsApp

SELL YOUR GOLD
• See the shop's buying rate before you visit
• Estimate the value of your gold by purity and weight
• Learn exactly how it works: your gold is tested and weighed in front of you, and you are under no obligation to sell

CUSTOM ORDERS
• Describe the piece you want, add a photograph, or record a voice note
• The workshop gets back to you with a design and a quote

VISIT THE SHOP
• Directions, opening hours and one-tap calling
• Open Saturday to Thursday, 11:00am – 8:00pm; closed on Friday

Weighed Honestly, Made Beautifully.
```

**Category:** Shopping
**Contact phone:** +92 321 7759959
**Website:** https://www.almadinajeweller.com
**Privacy policy:** https://www.almadinajeweller.com/privacy-policy
**Email:** a contact email is required by Play; use the shop's email address.

---

## What's new (500 characters max)

For version 2.16 (versionCode 23):

```
New in Contact: the visiting cards of Bilal Ashraf and Umair Ashraf. Call from
the card, send it to someone, or save the number in your phone's contacts. Under
Our Story, a page about our founder, Haji Ashraf Siddiqui.
```

Urdu (for the Urdu listing):

```
رابطہ میں نیا: بلال اشرف اور عمیر اشرف کے وزٹنگ کارڈ۔ کارڈ سے ہی کال کریں، کسی کو
بھیجیں، یا نمبر اپنے فون میں محفوظ کر لیں۔ ہماری کہانی میں ہمارے بانی حاجی اشرف
صدیقی کا صفحہ۔
```

No Data safety answer changes for 2.16. Saving a card opens the phone's own
new-contact form, and the customer presses Save there: the app asks for no
contacts permission and never reads the address book.

For version 2.15 (versionCode 22). It says what 2.14 said as well, because a
customer may come to it straight from 2.13:

```
New in the gold calculator: Cash to gold. Type an amount in rupees and see how
much gold it buys, in grams and in tola, at any purity. Use today's rate, or type
a rate of your own. Send the answer on WhatsApp or as a picture.
```

Urdu (for the Urdu listing):

```
سونے کے کیلکولیٹر میں نیا: رقم سے سونا۔ روپے لکھیں اور دیکھیں کہ کتنا سونا آتا
ہے، گرام اور تولہ دونوں میں، کسی بھی قیراط پر۔ آج کا ریٹ رکھیں یا اپنا ریٹ لکھیں۔
جواب واٹس ایپ پر یا تصویر بنا کر بھیج دیں۔
```

No Data safety answer changes for 2.15: the rate typed stays on the phone too.

For version 2.14 (versionCode 21):

```
New in the gold calculator: Cash to gold. Type an amount in rupees and see how
much gold it buys at today's rate, in grams and in tola, at any purity. Send the
answer on WhatsApp or as a picture.
```

Urdu (for the Urdu listing):

```
سونے کے کیلکولیٹر میں نیا: رقم سے سونا۔ روپے لکھیں اور دیکھیں کہ آج کے ریٹ پر
کتنا سونا آتا ہے، گرام اور تولہ دونوں میں، کسی بھی قیراط پر۔ جواب واٹس ایپ پر یا
تصویر بنا کر بھیج دیں۔
```

No Data safety answer changes for 2.14: the amount typed stays on the phone.

For version 2.13 (versionCode 20):

```
Your cart now sits at the top of every screen, with the number of pieces in it.
Checkout is one page: fill in your details and your order opens in WhatsApp,
ready to send. Fixed: the Back button takes you back a screen instead of closing
the app. Also fixed: the empty box some older phones showed under Purity in My
Gold Portfolio.
```

Urdu (for the Urdu listing):

```
کارٹ اب ہر اسکرین کے اوپر ہے، زیورات کی تعداد کے ساتھ۔ چیک آؤٹ ایک ہی صفحے پر:
اپنی تفصیل لکھیں، آرڈر واٹس ایپ میں تیار کھل جائے گا، بس بھیج دیں۔ درستگی: بیک
کا بٹن اب ایپ بند کرنے کے بجائے پچھلی اسکرین پر لے جاتا ہے۔ کچھ پرانے فونز پر
”میرا سونا“ میں قیراط کے نیچے آنے والا خالی خانہ بھی ختم۔
```

**2.13 changes one Data safety answer:** Personal info → **Address**. See _The
delivery address (2.13)_ under Data safety below.

For version 2.12 (versionCode 19):

```
My Gold Portfolio grows: every entry in one book you can search, edit and send
as a PDF, a chart of what your gold is worth, a weekly summary, an alert when
your gold gains, and a rate target in Settings. Your Mera hisaab number and PIN
open it too. New: a fingerprint lock for Mera hisaab and My Gold Portfolio, with
your PIN always the way in. Settings now folds into tidy sections.
```

Urdu (for the Urdu listing):

```
”میرا سونا“ میں اضافہ: تمام اندراجات ایک جگہ، تلاش، تبدیلی اور PDF کے ساتھ؛
آپ کے سونے کی قیمت کا چارٹ؛ ہفتہ وار خلاصہ؛ سونا ایک حد پار کرے تو اطلاع؛ اور
سیٹنگز میں ریٹ کا ہدف۔ میرا حساب والا نمبر اور PIN یہاں بھی چلتا ہے۔ نیا:
میرا حساب اور میرا سونا کے لیے فنگر پرنٹ لاک، اور PIN ہمیشہ متبادل۔ سیٹنگز
اب صاف حصوں میں بند ہوتی ہیں۔
```

2.12 changes no Data safety answer; see _Gold alerts and the fingerprint lock
(2.12)_ under Data safety below.

For version 2.11 (versionCode 18):

```
A brighter look: every tab wears its own gem colour, screens slide in and
the rate rolls into place. New in the menu: My Gold Portfolio. Sign up with
your mobile number, note the gold you buy and sell, and see what it is worth
at today's rate. You can delete the account from the same screen at any time.
A piece in the Shop now opens with its description and a way to order it.
```

Urdu (for the Urdu listing):

```
نیا رنگین انداز: ہر ٹیب کا اپنا رنگ، اسکرینیں سرک کر آتی ہیں اور ریٹ کے
ہندسے گھوم کر اپنی جگہ آتے ہیں۔ مینو میں نیا: ”میرا سونا“۔ اپنے موبائل نمبر
سے اکاؤنٹ بنائیں، جو سونا خریدیں یا بیچیں وہ لکھیں، اور دیکھیں کہ آج کے ریٹ
پر اس کی قیمت کیا ہے۔ اکاؤنٹ اسی اسکرین سے کبھی بھی ختم کر سکتے ہیں۔ دکان
میں ہر پیس اب اپنی تفصیل اور آرڈر کے راستے کے ساتھ کھلتا ہے۔
```

2.11 is the first version in which a customer can make an account in the app
(My Gold Portfolio). Before uploading it, update **Data safety** and the
**Data deletion** answers as _Data safety_ below says.

For version 2.10 (versionCode 17):

```
The bar at the bottom of the app is new. It floats clear of the edges, the
screen shows softly through it, and a lozenge slides across to whichever tab
you press. The same lozenge now runs along the two boards on the rate screen,
the units on the world board, and the shop's categories — which scroll as one
row instead of nine separate buttons.
```

Urdu (for the Urdu listing):

```
ایپ کے نیچے والی پٹی نئی ہے۔ یہ کناروں سے ہٹ کر رہتی ہے، اسکرین اس کے پیچھے
سے ہلکی نظر آتی ہے، اور آپ جس ٹیب کو دبائیں وہاں ایک گولی سرک کر پہنچ جاتی
ہے۔ یہی گولی اب ریٹ اسکرین کے دونوں بورڈوں، عالمی بورڈ کی اکائیوں اور دکان
کی قسموں میں بھی چلتی ہے، جو اب نو الگ بٹنوں کے بجائے ایک ہی قطار میں
سرکتی ہیں۔
```

For version 2.9 (versionCode 16):

```
A clearer Mera hisaab. Your balance is now three equal parts: rupees, gold
and silver, each on its own. When you owe nothing and the shop holds your
gold, the gold comes first. Every entry has a picture for what it was, and
the book shows weights in grams with the full date, year included. The
statement you send matches.
```

Urdu (for the Urdu listing):

```
”میرا حساب“ اب زیادہ صاف: آپ کا حساب تین برابر حصوں میں، روپے، سونا اور
چاندی، ہر ایک الگ۔ جب روپے برابر ہوں اور دکان کے پاس آپ کا سونا ہو تو سونا
سب سے پہلے۔ ہر اندراج کے ساتھ اس کی تصویر، وزن گراموں میں اور تاریخ سال کے
ساتھ۔ جو اسٹیٹمنٹ آپ بھیجیں وہ بھی ویسی ہی۔
```

For version 2.8 (versionCode 15):

```
The app now speaks Urdu: choose اردو in Settings and every screen turns to
Urdu script, right to left. A fresh look throughout, with today's rate the
biggest thing on Home and buttons that answer your tap. In Mera hisaab your
account now shows silver as well as gold, and each entry says plainly what
you took and what you gave.
```

Urdu (for the Urdu listing):

```
اب ایپ اردو میں بھی ہے: سیٹنگز میں ”اردو“ چنیں اور ہر اسکرین اردو رسم الخط میں،
دائیں سے بائیں، دکھائی دے گی۔ پوری ایپ کا نیا انداز، ہوم پر آج کا ریٹ سب سے
نمایاں، اور ہر بٹن چھونے پر جواب دیتا ہے۔ ”میرا حساب“ میں اب سونے کے ساتھ چاندی
بھی، اور ہر اندراج میں صاف لکھا ہے کہ آپ نے کیا لیا اور کیا دیا۔
```

For version 2.7 (versionCode 14):

```
You can now see your account in the app. Sign in with the mobile number the
shop has for you and the six-digit PIN given to you at the counter, and Mera
hisaab shows what you owe or have in credit, with every purchase and payment
listed and dated. Send the statement to yourself, or on WhatsApp, in one tap.
Ask at the shop for your PIN.
```

Urdu (for the Urdu listing):

```
اب آپ اپنا حساب ایپ میں دیکھ سکتے ہیں۔ دکان کے پاس موجود اپنے موبائل نمبر اور
کاؤنٹر سے ملنے والے چھ ہندسوں کے پِن سے سائن اِن کریں، اور ”میرا حساب“ میں دیکھیں
کہ کتنا باقی ہے یا کتنا جمع ہے، ہر خریداری اور ہر وصولی تاریخ کے ساتھ۔ گوشوارہ ایک
ہی بار دبانے پر خود کو بھیجیں یا واٹس ایپ پر شیئر کریں۔ اپنا پِن دکان سے لے لیں۔
```

For version 2.6 (versionCode 13):

```
Home now opens on a verse of the Quran each day, in Arabic with its Urdu
translation, followed by today's gold rate. The Zakat calculator shows
Al-Baqarah 2:110 and is quicker to read. In the gold calculator the rate chart
can now be shared as a picture, and the pictures you share carry the shop's
logo and photographs again.
```

Urdu (for the Urdu listing):

```
اب ہوم اسکرین ہر روز قرآن کی ایک آیت سے کھلتی ہے، عربی متن اور اردو ترجمے کے
ساتھ، اور اس کے بعد آج کا سونے کا ریٹ۔ زکوٰۃ کیلکولیٹر میں سورۃ البقرہ ۲:۱۱۰
شامل ہے اور اسے پڑھنا آسان ہو گیا ہے۔ گولڈ کیلکولیٹر کا ریٹ چارٹ اب تصویر کی
شکل میں شیئر ہو سکتا ہے، اور شیئر کی گئی تصویروں میں دکان کا لوگو اور تصاویر
دوبارہ نظر آتی ہیں۔
```

For version 2.3 (versionCode 8):

```
New on the International tab: the US interest rate with the market's odds for
the next Fed meeting, and an economic calendar of the US releases that move
gold, in Pakistan time, showing each actual figure and whether it is usually
good or bad for gold. You can now choose in Settings whether the app opens on
Home, the local gold rate or the international rates.
```

For version 2.2 (versionCode 7):

```
The International tab is redrawn in the shop's emerald and gold. Gold, silver
and the dollar index now tick up and down live as prices move, with a large
TradingView gold chart, and the screen stays on while you watch it. Every piece
now shows the weight charged in tola as well as grams.
```

For version 2.1.1 (versionCode 6):

```
Small improvements. If the app has been useful to you, it may ask you once
whether you would like to rate it on Google Play — one question, asked a single
time, and you can simply close it. Everything else works as it did.
```

Pasted into the release notes for version 2.0:

```
The app is rebuilt. The gold rate board, the value calculator and your saved
pieces now open without a connection, and each tells you when its figures were
taken. Turn on rate alerts and the shop tells you every morning, as soon as the
day's board is set — one notification a day, nothing else. Everything else, the
catalogue and the forms, works as it always has.
```

---

## App content answers

**Privacy policy:** https://www.almadinajeweller.com/privacy-policy

**Ads:** No, the app does not contain ads.

**App access:** All functionality is available without special access.
The `/admin` area is a staff tool behind a sign-in and is not part of the
customer experience; if Play asks, explain that it is for shop staff only.

**Content rating:** answer the questionnaire as a shopping / reference app:
no violence, no sexual content, no profanity, no controlled substances, no
gambling, no user-to-user communication. Reviews are moderated by the shop
before they are published.

**Target audience:** 18 and over. Not designed for children.

**News app:** No. **Government app:** No. **Health app:** No.

**Financial features:** None. The app does not take payments; gold rates are
information and prices are settled in store.

---

## Data safety

The full audit — every SDK and flow, each data type collected or shared and
why, and a comparison with what is filed — is
[`docs/aso/DATA_SAFETY_AUDIT.md`](../../docs/aso/DATA_SAFETY_AUDIT.md). Where
this section and that one disagree, that one was checked against the code
later.

**Does the app collect or share user data?** Yes, both. It collects what
customers send and, through the website pages it shows, analytics; it shares
the analytics with Meta (see _Analytics_ below).

**Is data encrypted in transit?** Yes (HTTPS only).

**Can users request that data is deleted?** Yes — by phone, WhatsApp or the
contact page, as the privacy policy explains.

**Accounts (from 2.11).** A customer can make a My Gold Portfolio account in
the app with their mobile number and a PIN, and delete it from the same screen
(_Delete my account_). So, under App content → **Data deletion**: the app lets
users create an account — **Yes**; method: username and password; the web link
for deleting it is
https://www.almadinajeweller.com/privacy-policy#delete-account (the section
that says how, in the app and on WhatsApp). The shop's own account customers
(Mera hisaab) do not make their accounts: the shop issues them.

**Data collected** — for every type below: _collected_, _not shared_,
_optional_ (the user chooses to send it), purpose **App functionality** (Play has no customer-support purpose):

| Category            | Data type                    | Where it comes from                                                                                                         |
| ------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Personal info       | Name                         | Contact, bridal, custom order, order request and review forms                                                               |
| Personal info       | Phone number                 | The same forms                                                                                                              |
| Personal info       | Email address                | Contact form and checkout (optional field); newsletter sign-up on the home page — also purpose **Developer communications** |
| Personal info       | Address                      | Checkout: the full address, when the customer chooses home delivery                                                         |
| Personal info       | Other info                   | City, wedding date, budget range, piece size, order reference                                                               |
| Photos and videos   | Photos                       | Custom order form (optional attachment)                                                                                     |
| Audio               | Voice or sound recordings    | Custom order form (optional voice note)                                                                                     |
| App activity        | Other user-generated content | Messages, piece descriptions, product reviews                                                                               |
| Device or other IDs | Device or other IDs          | The notification token, if the customer turns on rate alerts (see below)                                                    |
| Personal info       | Phone number                 | Also My Gold Portfolio sign-up and sign-in — add the purpose **Account management**                                         |
| Financial info      | Purchase history             | My Gold Portfolio (2.11): the gold a customer records buying and selling — date, weight, purity, rate, amount               |
| App activity        | Other user-generated content | Also My Gold Portfolio's notes on an entry                                                                                  |

**Not collected:** precise location, payment info, contacts,
calendar, health, files, web browsing history, search history.

**Approximate location _is_ collected**, and this file used to say otherwise.
The app asks for no location permission, but Google Analytics and the Meta
Pixel infer a coarse location from the IP address, and Play says location
"inferred, such as via IP address" must be declared. Declare **Location →
Approximate location**: collected, shared (Meta), required, purposes
**Analytics** and **Advertising or marketing**. Never _Precise_.

**Notifications.** The app asks for the notification permission only when
somebody taps to turn rate alerts on, and sends one message a day: the morning
the shop publishes its board. The token it registers is declared above under
**Device or other IDs** — collected, **not shared**, optional, purpose **App
functionality** — and it is deleted when the alerts are turned off. The privacy
policy describes it under "Rate alerts in the app"; the two must agree.

**Gold alerts and the fingerprint lock (2.12).** No answer on the form
changes. With My Gold Portfolio's weekly summary or gain alert on, the same
notification token is tied to the customer's account, so the message can be
about their own gold; the tie goes when both are off or they sign out. That is
still **Device or other IDs**, collected, not shared, optional, **App
functionality**, which is already declared; Play's form has no "linked to the
user" question. The privacy policy says so under "Gold alerts in My Gold
Portfolio". The fingerprint lock is checked by Android on the phone and only
yes or no reaches the app, so there is nothing to declare.

**The delivery address (2.13).** The checkout page asks for a full address when
the customer chooses home delivery, and it opens inside the app, so it counts as
the app's. The form has to gain **Personal info → Address**: collected, **not
shared**, optional, purpose **App functionality**. The page has been live since
30 December 2026, so this is due now and does not wait for the upload. The
privacy policy already says it, under "Orders from your cart".

**Analytics: both are ON.** Google Analytics and the Meta Pixel run on the
website the app displays, so Data safety must declare, under **App activity →
App interactions**, **Device or other IDs** and **Location → Approximate
location**: collected, **shared** (Meta builds ad audiences from it, so it is a
third party; Google, used only for the shop's analytics, is a service
provider), not ephemeral, collection required, purposes **Analytics** and — for
the Pixel — **Advertising or marketing**. The privacy policy names
both and says how to block them. If the IDs are ever removed from the Vercel
environment, reverse all of that.

---

## Signing fingerprints

Both are public certificate hashes, and both are listed in
`public/.well-known/assetlinks.json` on the website.

| Key                             | SHA-256                                                                                           | Signs                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| App signing key (Google)        | `32:AC:93:C3:9C:79:45:0D:FC:AA:67:33:FC:1C:CB:CB:80:06:1D:F7:E3:A6:A0:4E:0B:D8:69:A2:4F:08:56:57` | Every copy installed from Google Play            |
| Upload key (`android.keystore`) | `2B:4B:2D:70:7B:1A:A8:7E:FF:B3:5A:0B:92:8D:BF:1B:BD:59:65:F6:C1:4D:39:06:D9:2D:FD:52:54:C6:FA:EB` | What you sign a release with before uploading it |

The upload key is the one that matters for every release from now on: Play takes
an update to this listing only from the key the first one was signed with. If
Google ever rotates the app signing key, copy the new snippet from _Protected
with Play → App signing → Digital Asset Links JSON_.

`assetlinks.json` itself is no longer what makes the app open without an address
bar — a Capacitor app has no address bar to hide. It stays because the Trusted
Web Activity is still installed on phones that have not updated yet, and because
it is what Play's link verification reads.

## Release checklist

1. Website PR merged and live. The app reads the live site, so anything the
   release depends on has to be there first.
2. Read the live **versionCode** off the Play Console and raise the one in
   `mobile/android/app/build.gradle` above it. Release 22 (2.15) went live
   on 1 January 2027, so the repository is set to **23 (2.16)**. _App bundle
   explorer_ lists every code
   uploaded, test tracks included, and is the quickest place to check.
3. `cd mobile && bun run release`, with `android/keystore.properties` pointing
   at the upload keystore (see [`../README.md`](../README.md)). That script
   dies at its last step, `gradlew.bat`, after the sync has already landed, so
   finish it by hand: `cd mobile/android && ./gradlew.bat clean bundleRelease`.
   Check the bundle's timestamp, so you know it is not one left over from the
   last release.
4. Upload `mobile/android/app/build/outputs/bundle/release/app-release.aab` to
   **Internal testing**, with Play App Signing on. Install it from the test
   track on a real phone and check it against the list below before promoting
   it. Nothing else needs uploading: R8's `mapping.txt` travels inside the
   bundle, and Play shows it under the version's _App bundle explorer_ →
   _Downloads_ → _ReTrace mapping file_. Check it is there; versions 5 and 6
   both have it, so crash reports come back readable.
5. Complete App content and Data safety from this file; paste the release
   notes; upload the listing assets.

   **Screenshots:** upload `screenshots-2026/` (eight, of the app's own
   screens) in place of `screenshots/` (six, of the website it used to be).
   Run `bun run store:check` first.

   Play has two open recommendations against the current build, both about
   edge-to-edge display. The Capacitor build targets SDK 36 and lets Capacitor
   inset the WebView, which is what they ask for; check they clear once it is
   live.

6. Personal developer account: closed test with 12+ testers for 14 days, then
   apply for production. Organisation account: promote to production.

## What to check on the phone before promoting

- The app opens on its own rate board, with the tab bar at the foot, and no
  address bar anywhere.
- The Shop button opens the catalogue in the app, and the back button comes
  home to the board rather than leaving the app.
- In aeroplane mode the board, the calculator and the saved pieces still open,
  each saying the figures were kept on the phone.
- A piece saved on the website appears on the Saved screen, priced at the
  day's rate.
- The header and footer show **no** admin link and **no** "get the app"
  buttons — that is the user-agent handshake in `src/routes/__root.tsx`.
- The back button walks back through the site and then leaves the app, rather
  than landing on a blank screen.
- WhatsApp, Instagram, Play and the map links open outside the app.
- With no connection at all on a fresh install, the rate screen offers the
  shop's phone numbers rather than a browser error page.
- Nothing is hidden behind the status bar at the top of the screen.
- On the gold rate page, the rate alerts card is there (it is invisible in a
  browser). Turning it on asks Android for permission once; turning it off does
  not ask again.
- Publishing a rate from the admin panel reaches the phone as one notification,
  not four, and tapping it opens the rate page.
- The Play review card appears on the third separate visit to the rate
  screen, each an hour or more after the last, once the board has been on
  screen for a few seconds. On an internal-testing install the card shows but
  its Submit button is greyed out, which is Play's own behaviour. A copy that
  was side-loaded rather than installed from Play never shows it. To see it
  again, clear the app's storage.
