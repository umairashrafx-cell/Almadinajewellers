import type { ProductDetail } from "@/lib/catalogue";
import {
  LEDGER_KIND_INFO,
  accountHeadline,
  accountParts,
  balanceOf,
  entrySign,
  formatLedgerPKR,
  formatGramsAndTola,
  formatLedgerGrams,
  balanceOfMetal,
  METAL_WORDS,
  metalStandingOf,
  isMetalKind,
  ledgerTotals,
  standingOf,
  statementWhat,
  type LedgerEntry,
} from "@/lib/customers";
import { dayName, ledgerDay, pktDay, pktTime } from "@/lib/pkt";
import { listedWeightG } from "@/lib/pricing";
import { formatRateDate, rateFor, rateStampParts, type RateSnapshot } from "@/lib/rates";
import {
  SITE,
  STORES,
  absoluteUrl,
  formatGrams,
  formatPKR,
  openPlaceUrl,
  productUrl,
  type Person,
} from "@/lib/site";
import { ltr, type Lang } from "@/lib/i18n";
import { dayNameUrdu, kindWord, ledgerDayUrdu, metalWord, weightWords } from "@/lib/strings/ledger";
import { metalLabel } from "@/lib/strings/shared";

/**
 * WhatsApp share messages.
 *
 * Distinct from `whatsappLink` in lib/site, which addresses the shop. These
 * open WhatsApp with no recipient so the sender picks one — the customer is
 * forwarding a piece to her sister, or the shop is sending the morning rate to
 * a broadcast list.
 *
 * WhatsApp renders a small amount of markup: *bold*, _italic_ and a ```block```
 * that is set in a monospace face. That last one is the only way to make
 * columns line up, which is the difference between a rate table that looks
 * considered and one that wraps into a mess on a narrow phone.
 */

/** Opens WhatsApp with the message ready and the recipient still to choose. */
export function shareOnWhatsApp(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** Right-pads a label so monospace columns start at the same place. */
function pad(value: string, width: number): string {
  return value.length >= width ? value : value + " ".repeat(width - value.length);
}

/**
 * Left-pads figures to a common width so their right edges line up.
 *
 * Numbers read as a column when their units align; left-aligned currency in a
 * monospace block leaves a ragged edge that undoes the point of using one.
 */
function alignRight(values: string[]): string[] {
  const width = Math.max(...values.map((v) => v.length));
  return values.map((v) => " ".repeat(width - v.length) + v);
}

/**
 * A single piece, formatted for forwarding.
 *
 * Leads with the name and the price because that is what the recipient is being
 * asked about. The three-part breakdown follows when the piece has one — it is
 * the shop's whole argument, and it travels better in a message than a link the
 * recipient may never open.
 */
export function productShareMessage(product: ProductDetail, listedPkr: number): string {
  const lines: string[] = [
    `*${product.name}*`,
    `${SITE.name} · ${SITE.address.split(",")[1]?.trim() ?? "Mandi Bahauddin"}`,
    "",
    `${product.karat} ${product.metal} · ${formatGrams(listedWeightG(product))}`,
  ];

  if (product.stones) lines.push(product.stones);

  lines.push("", `*${formatPKR(listedPkr)}*`);

  if (product.salePricePkr && product.salePricePkr < product.pricePkr) {
    lines.push(`~${formatPKR(product.pricePkr)}~  ·  Sale price`);
  }

  const b = product.breakdown;
  if (b) {
    const labels = ["Gold value", "Making", "Stones"];
    const amounts = alignRight(
      [b.metalValuePkr, b.makingChargesPkr, b.stoneValuePkr].map(formatPKR),
    );
    lines.push(
      "",
      "```",
      ...labels.map((label, i) => `${pad(label, 13)}${amounts[i]}`),
      "```",
      `_Priced against today's ${product.karat} rate of Rs. ${b.rateBasisPkrPerG.toLocaleString("en-US")}/g._`,
    );
  }

  lines.push(
    "",
    "Hallmarked, and weighed in front of you before it is billed.",
    "",
    productUrl(product.slug),
  );

  return lines.join("\n");
}

/**
 * The day's rates as a message: the one text behind both the Copy button and
 * the WhatsApp share on the rate page, so the two can never say different
 * things.
 *
 * Every figure is the board's headline rate per tola, written with an arrow
 * from its name, with the unit stated once underneath rather than beside each
 * line. The figures, the date and the time all come from the published
 * snapshot; none is typed here. A metal the shop has not published today is
 * left out rather than shown as a placeholder, and so is the time on the rare
 * snapshot that carries only a date.
 *
 * The figures are bold in WhatsApp's own markup, a single asterisk either
 * side. Doubled asterisks are not WhatsApp formatting: they arrive as visible
 * stars around a number that is not bold.
 */
export function rateShareMessage(snapshot: RateSnapshot, lang: Lang = "en"): string {
  const bold = (karat: string) => {
    const rate = rateFor(snapshot, karat);
    return rate ? `*${rate.perTola.toLocaleString("en-US")}*` : undefined;
  };

  const stamp = snapshot.publishedAt ? rateStampParts(snapshot.publishedAt) : undefined;
  const date = stamp?.date ?? formatRateDate(snapshot.date);

  const rows: [string, string | undefined][] = [
    ["24K", bold("24K")],
    ["23.65K", bold("23.65K")],
    ["22K", bold("22K")],
    ["Silver", bold("999")],
  ];

  if (lang === "ur") {
    const urStamp = snapshot.publishedAt ? rateStampParts(snapshot.publishedAt, "ur") : undefined;
    const urDate = urStamp?.date ?? formatRateDate(snapshot.date, "ur");
    const urRows: [string, string | undefined][] = [
      [metalLabel("24K", "24K", "ur"), bold("24K")],
      [metalLabel("23.65K", "23.65K", "ur"), bold("23.65K")],
      [metalLabel("22K", "22K", "ur"), bold("22K")],
      [metalLabel("999", "Silver", "ur"), bold("999")],
    ];
    return [
      `📅 سونے اور چاندی کے ریٹ — ${urDate}`,
      ...(urStamp ? [`🕐 تازہ ترین: ${ltr(`${urStamp.time.toUpperCase()} PKT`)}`] : []),
      "",
      ...urRows.flatMap(([label, value]) => (value ? [`${label} ← ${value}`] : [])),
      "",
      "فی تولہ | PKR",
    ].join("\n");
  }

  return [
    `📅 Gold & Silver Rates — ${date}`,
    // "10:38 PM" in the message, as the shop writes it; the page keeps its own stamp.
    ...(stamp ? [`🕐 Updated: ${stamp.time.toUpperCase()} PKT`] : []),
    "",
    ...rows.flatMap(([label, value]) => (value ? [`${label} → ${value}`] : [])),
    "",
    "Per Tola | PKR",
  ].join("\n");
}

/**
 * How many entries a shared statement carries.
 *
 * Not the whole book, for two reasons. A message is read on a phone and thirty
 * lines of it is no longer read at all; and the website hands this to WhatsApp
 * as a URL, where a customer with three years of entries would build one long
 * enough to be truncated or refused by something between here and the chat.
 * Fifteen is roughly a screen, and the line underneath says what was left out
 * so nobody mistakes a shortened statement for a complete one.
 */
export const STATEMENT_ENTRIES = 15;

/**
 * What a saved statement is called.
 *
 * It wants to read well in a downloads folder months later, so it carries the
 * shop, the customer and the day - and not the mobile number, for the same
 * reason the statement itself does not. A name written in Urdu script slugs
 * away to nothing, which is why the name is optional in the middle rather
 * than load-bearing.
 */
export function statementFileName(
  name: string,
  at: Date,
  extension: "jpg" | "pdf" = "jpg",
): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `al-madina-hisaab${slug ? `-${slug}` : ""}-${pktDay(at)}.${extension}`;
}

/** The portfolio statement's file name. No phone number in it, for the reason
 *  there is none on the card. */
export function portfolioFileName(at: Date, extension: "jpg" | "pdf" = "jpg"): string {
  return `al-madina-mera-sona-${pktDay(at)}.${extension}`;
}

/**
 * A customer's own statement, for forwarding.
 *
 * Built from the same functions the screens use - balanceOf, ledgerTotals,
 * standingOf, formatLedgerPKR - so a statement cannot say one figure while the
 * page it was shared from shows another. That is the whole reason this is one
 * function in src/lib rather than a template on each screen.
 *
 * The customer's name is on it and their mobile number is not. The name is what
 * tells them whose statement this is; the number adds nothing to a message they
 * are reading about themselves, and a statement forwarded into the wrong chat
 * should be some figures rather than figures attached to a reachable person.
 *
 * `entries` arrives newest-first, as fetchMyLedger returns it and as both
 * screens hold it, and is read in that order.
 */
export function statementShareMessage(
  {
    name,
    entries,
    at = new Date(),
  }: {
    name: string;
    entries: ReadonlyArray<LedgerEntry>;
    at?: Date;
  },
  lang: Lang = "en",
): string {
  if (lang === "ur") return statementShareMessageUrdu({ name, entries, at });
  const balance = balanceOf(entries);
  const standing = standingOf(balance);
  const totals = ledgerTotals(entries);
  const metals = (["gold", "silver"] as const).map((metal) => {
    const grams = balanceOfMetal(entries, metal);
    return { metal, grams, standing: metalStandingOf(grams, metal) };
  });

  const lines: string[] = [
    `*${SITE.name}*`,
    `Hisaab \u2014 ${name}`,
    `${dayName(pktDay(at))} \u00b7 ${pktTime(at)}`,
  ];

  /*
   * The three things a customer's account holds - rupees, sona, chandi - in
   * the order the account screen puts them, which is what accountParts
   * decides: money leads unless the rupees are square and metal is held.
   *
   * Each gets its own block because each is its own debt in its own unit,
   * and adding sona to rupees is the one thing a statement must never look
   * like it is doing. All three are here even where one is nothing: the
   * customer reads this beside the same three figures in the app, and a line
   * that is simply missing is a line they have to go and check.
   */
  for (const part of accountParts(accountHeadline(balance, metals))) {
    if (part === "money") {
      lines.push(
        "",
        `${standing === "credit" ? "Jama" : "Baqaya"}: *${formatLedgerPKR(balance)}*`,
        /*
         * What the balance means, in the same words the screens print. An
         * unreadable total says so rather than standing alone as an em dash -
         * this is the one case where the customer needs to be told to come in.
         */
        standing === "owes"
          ? "Aap ke zimme"
          : standing === "credit"
            ? "Dukaan ke paas"
            : standing === "clear"
              ? "Hisaab barabar"
              : "Hisaab nahi parha ja saka \u2014 dukaan se raabta karein",
      );
      continue;
    }

    const metal = metals.find((m) => m.metal === part);
    const word = METAL_WORDS[part].urdu;

    lines.push(
      "",
      `${word}: *${formatGramsAndTola(metal?.grams ?? 0)}*`,
      metal?.standing === "held"
        ? "Dukaan ke paas"
        : metal?.standing === "over"
          ? "Zyada nikla"
          : metal?.standing === "none"
            ? "Dukaan ke paas kuch nahi"
            : `${word} nahi parha ja saka — dukaan se raabta karein`,
    );
  }

  if (entries.length === 0) {
    lines.push("", "Abhi koi entry nahi.", "", SITE.whatsappDisplay);
    return lines.join("\n");
  }

  /*
   * Both blocks are built as a fixed prefix plus right-aligned digits, not by
   * right-aligning the whole string. Aligning "+ 4,500" against "+ 125,000" as
   * one piece lines up the right edges but leaves the signs ragged, and in a
   * column of money the sign is the one character a reader most needs to find
   * in the same place on every line.
   */
  const figure = (amount: number) => formatLedgerPKR(amount).replace(/^Rs\.\s*/, "");

  const totalFigures = alignRight([totals.owedAdded, totals.owedCleared].map(figure));
  lines.push(
    "",
    "```",
    `${pad("Liya", 11)}Rs. ${totalFigures[0]}`,
    `${pad("Diya", 11)}Rs. ${totalFigures[1]}`,
    "```",
  );

  const shown = entries.slice(0, STATEMENT_ENTRIES);

  /*
   * The detail block is kept inside about thirty characters, and this is why:
   * WhatsApp does not wrap a monospace block, it scrolls it sideways. One line
   * wider than the screen takes the column of figures off the edge with it, and
   * those figures are the reason for the block. So the weekday is dropped from
   * each date (the year stays: a book runs across years), a long
   * description is cut to twelve, and "Rs." is said once underneath
   * instead of on every line.
   */
  const days = shown.map((entry) => ledgerDay(entry.happened_on));
  const dayWidth = Math.max(...days.map((day) => day.length)) + 1;
  /*
   * One column, two units. A metal entry carries no money - the database holds
   * zero rupees on it - so a "0" there would be worse than useless; its figure
   * is the weight in grams, marked with a "g" and named in the footnote under the
   * block. Both units are right-aligned together so the column has one edge.
   *
   * Which metal a weight is stays readable from the row’s own description,
   * which says "Sona jama" or "Chandi jama": putting it in the figure as well
   * would cost three characters of a block that cannot afford one.
   */
  const anyMetal = shown.some((entry) => isMetalKind(entry.kind));
  const digits = alignRight(
    shown.map((entry) =>
      isMetalKind(entry.kind)
        ? `${Math.abs(Number(entry.weight_g ?? 0)).toFixed(3)}g`
        : figure(Number(entry.amount_pkr)),
    ),
  );

  lines.push(
    "",
    "*Tafseel*",
    "```",
    ...shown.map((entry, i) => {
      const what = statementWhat(entry, LEDGER_KIND_INFO[entry.kind].urdu);
      const short = what.length > 12 ? `${what.slice(0, 11)}\u2026` : what;
      /*
       * The sign is the direction the database generates, not a guess from the
       * amount: a payment is a minus because `payment` subtracts, which is the
       * same rule the balance above was worked out by - and on a metal row it
       * is read from the metal's side instead. entrySign knows both.
       */
      const sign = entrySign(entry);
      return `${pad(days[i] ?? "", dayWidth)}${pad(short, 13)}${sign} ${digits[i]}`;
    }),
    "```",
    anyMetal ? "PKR \u00b7 g = gram" : "PKR",
  );

  const rest = entries.length - shown.length;
  if (rest > 0) lines.push(`_\u2026 aur ${rest} purani ${rest === 1 ? "entry" : "entries"}._`);

  lines.push("", `Poora hisaab app aur website par. ${SITE.whatsappDisplay}`);

  return lines.join("\n");
}

/**
 * The same statement in Urdu script, for a customer who reads the app in Urdu.
 *
 * Not the monospace block the Roman version sends: WhatsApp's monospace face
 * has no Urdu glyphs, so the fallback face draws them at their own widths and
 * the columns the block exists for come apart. So each entry is one plain line
 * instead, its figure held left-to-right with ltr() so the sign stays in front
 * of the number inside the right-to-left line.
 */
function statementShareMessageUrdu({
  name,
  entries,
  at,
}: {
  name: string;
  entries: ReadonlyArray<LedgerEntry>;
  at: Date;
}): string {
  const balance = balanceOf(entries);
  const standing = standingOf(balance);
  const totals = ledgerTotals(entries);

  const metals = (["gold", "silver"] as const).map((metal) => {
    const grams = balanceOfMetal(entries, metal);
    return { metal, grams, standing: metalStandingOf(grams, metal) };
  });

  const lines: string[] = [
    `*${SITE.name}*`,
    `حساب — ${name}`,
    `${dayNameUrdu(pktDay(at))} · ${ltr(pktTime(at))}`,
  ];

  /* The same three, in the same order, as the Roman statement above. */
  for (const part of accountParts(accountHeadline(balance, metals))) {
    if (part === "money") {
      lines.push(
        "",
        `${standing === "credit" ? "جمع" : "بقایا"}: *${ltr(formatLedgerPKR(balance))}*`,
        standing === "owes"
          ? "آپ کے ذمے"
          : standing === "credit"
            ? "دکان کے پاس"
            : standing === "clear"
              ? "حساب برابر"
              : "حساب پڑھا نہیں جا سکا — دکان سے رابطہ کریں",
      );
      continue;
    }

    const metal = metals.find((m) => m.metal === part);
    const word = metalWord(part, "ur");

    lines.push(
      "",
      `${word}: *${ltr(weightWords(formatGramsAndTola(metal?.grams ?? 0), "ur"))}*`,
      metal?.standing === "held"
        ? "دکان کے پاس"
        : metal?.standing === "over"
          ? "زیادہ نکلا"
          : metal?.standing === "none"
            ? "دکان کے پاس کچھ نہیں"
            : `${word} پڑھا نہیں جا سکا — دکان سے رابطہ کریں`,
    );
  }

  if (entries.length === 0) {
    lines.push("", "ابھی کوئی اندراج نہیں۔", "", ltr(SITE.whatsappDisplay));
    return lines.join("\n");
  }

  lines.push(
    "",
    `کل لیا: ${ltr(formatLedgerPKR(totals.owedAdded))}`,
    `کل دیا: ${ltr(formatLedgerPKR(totals.owedCleared))}`,
  );

  const shown = entries.slice(0, STATEMENT_ENTRIES);
  lines.push(
    "",
    "*تفصیل*",
    ...shown.map((entry) => {
      const day = ledgerDayUrdu(entry.happened_on);
      const what = statementWhat(entry, kindWord(entry.kind, "ur"));
      const figure = isMetalKind(entry.kind)
        ? weightWords(formatLedgerGrams(Math.abs(Number(entry.weight_g ?? 0))), "ur")
        : formatLedgerPKR(Number(entry.amount_pkr));
      return `${day} · ${what} · ${ltr(`${entrySign(entry)} ${figure}`)}`;
    }),
  );

  const rest = entries.length - shown.length;
  if (rest > 0) lines.push(`_… اور ${rest} پرانے اندراج۔_`);

  lines.push("", `پورا حساب ایپ اور ویب سائٹ پر۔ ${ltr(SITE.whatsappDisplay)}`);

  return lines.join("\n");
}

/**
 * The words that go with a visiting card.
 *
 * The card's link before the map's: WhatsApp previews the first link it finds,
 * and that has to be the card.
 */
export function cardMessage(person: Person): string {
  const shop = STORES[0];
  return [
    `*${person.name}*`,
    `${SITE.name}, Sarafa Market, Mandi Bahauddin`,
    person.phone,
    "",
    absoluteUrl(`/card/${person.slug}`),
    ...(shop ? ["", "Google Maps:", openPlaceUrl(shop.mapEmbedQuery, shop.placeId)] : []),
  ].join("\n");
}
