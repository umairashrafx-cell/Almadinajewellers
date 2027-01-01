import rateCardBackground from "@/assets/hero-bridal.webp";
import brandLockup from "@/assets/brand/logo-stacked-on-light.svg";
import cashIcon from "@/assets/ledger-icons/cash.png";
import goldBarsIcon from "@/assets/ledger-icons/gold-bars.png";
import jewelleryIcon from "@/assets/rate-icons/jewellery.png";
import pathorIcon from "@/assets/rate-icons/pathor.png";
import pieceIcon from "@/assets/rate-icons/piece.png";
import silverIcon from "@/assets/rate-icons/silver.png";
import type { ProductDetail } from "@/lib/catalogue";
import {
  LEDGER_KIND_INFO,
  METAL_WORDS,
  accountHeadline,
  accountParts,
  balanceOf,
  balanceOfMetal,
  entrySign,
  formatLedgerPKR,
  formatLedgerGrams,
  formatTola,
  isGoldKind,
  isMetalKind,
  ledgerTotals,
  metalStandingOf,
  standingOf,
  statementWhat,
  type BalanceStanding,
  type LedgerEntry,
  type Metal,
} from "@/lib/customers";
import { pdfFromJpeg } from "@/lib/pdf";
import { holdings, sortEntries, summarise, type PortfolioEntry } from "@/lib/portfolio";
import { dayName, ledgerDay, pktDay, pktTime } from "@/lib/pkt";
import { RATE_BOARD, formatRateDate, formatRateStamp, type RateSnapshot } from "@/lib/rates";
import { getLang, loadUrduFont } from "@/lib/i18n";
import { listedWeightG } from "@/lib/pricing";
import { STATEMENT_ENTRIES } from "@/lib/share";
import { SITE, formatGrams, formatPKR } from "@/lib/site";

/**
 * Shareable pictures of the rate and of a piece.
 *
 * The WhatsApp text in lib/share is still the better thing to send one person:
 * it is searchable, it copies, and it costs nothing to load. But a rate that
 * goes to a broadcast list or a status is looked at rather than read, and a
 * monospace block set in WhatsApp's own font is not the shop's face. These draw
 * the same information as a picture the shop would be happy to have forwarded.
 *
 * Drawn on a canvas rather than rendered on a server. Every figure is data the
 * page already holds and the fonts are already loaded, so a server route would
 * only add a second place where the rate is formatted and a second thing to
 * keep in step with the board.
 */

/** The house palette, taken from the hex noted beside each token in styles.css. */
const COLOUR = {
  deep: "#04180F",
  green: "#0B3D2E",
  gold: "#C9A24B",
  champagne: "#E8D9B5",
  ivory: "#FAF7F2",
} as const;

/*
 * "AMJ Urdu" sits behind the Latin faces, so it is reached only for a glyph
 * they do not have: an Urdu-script name the shop typed into the ledger, say.
 * Without it such a name falls to whatever the phone picks, or to boxes.
 */
const DISPLAY = '"Cormorant Garamond", "AMJ Urdu", Georgia, serif';
const SANS = '"Inter", "AMJ Urdu", ui-sans-serif, system-ui, sans-serif';

/** Instagram's feed portrait, which is also the shape that survives a forward. */
export const CARD_W = 1080;
export const CARD_H = 1350;

/*
 * Drawn at twice the nominal size and left to be shrunk.
 *
 * Everything below works in 1080x1350 coordinates; the canvas is 2160x2700 and
 * scaled once, so no measurement has to change. It matters because the picture
 * is almost never seen at its own size: WhatsApp re-encodes what it is given,
 * and a phone displays it on a screen with two or three device pixels to each
 * of ours. Handing that pipeline a 1x image is what makes the small type go
 * soft — the loss happens before the picture ever reaches the recipient.
 */
const SCALE = 2;

/**
 * Canvas falls back to a default face for a font the document has not finished
 * loading, which is how a card ends up set in Times. Asking for each face by
 * name first makes the wait explicit.
 */
async function ensureFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;

  await Promise.all([
    document.fonts.load('300 74px "Cormorant Garamond"'),
    document.fonts.load('400 46px "Cormorant Garamond"'),
    document.fonts.load('400 22px "Inter"'),
    document.fonts.load('600 46px "Inter"'),
    // The Urdu face is fetched only for a reader who has chosen Urdu; canvas
    // will not wait for it on its own the way a paragraph would.
    getLang() === "ur" ? loadUrduFont() : undefined,
  ]);

  await document.fonts.ready;
}

/**
 * Is this URL somewhere else? Anything relative, or on our own origin, is not.
 *
 * Deliberately pessimistic: a URL that cannot be parsed is treated as local,
 * because the cost of being wrong that way is a tainted canvas on a photograph
 * nobody has yet, and the cost of being wrong the other way is every bundled
 * asset vanishing from the card.
 */
function isCrossOrigin(src: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URL(src, window.location.href).origin !== window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Loads one image for drawing.
 *
 * crossOrigin is asked for only when the picture really is somewhere else, and
 * that condition is the whole point of this function.
 *
 * Product photographs come from Supabase storage. Drawing a cross-origin image
 * without crossOrigin taints the canvas, and toBlob then throws — the card
 * fails at the last step. Storage answers with Access-Control-Allow-Origin, so
 * asking is enough, and for those it is asked.
 *
 * Everything else — the background photograph, the brand lockup, the four
 * metal marks — is bundled with the app and served from our own origin, where
 * asking is not free. Setting crossOrigin turns an ordinary image load into a
 * CORS request, and inside the Android WebView, where the app is served by
 * Capacitor's own local server rather than by a web server, that request is
 * answered without the header it now requires and the load fails. Every
 * picture on the card disappeared, silently, because loadMetalIcons and the
 * lockup both treat a failure as "draw it without" — a card with empty discs,
 * no logo and no photograph, which is what the shop was sending out.
 *
 * The <img> tags elsewhere in the app have always shown these same files
 * correctly on the same phones. That was the clue: the only difference between
 * the path that worked and the path that did not was this one line.
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (isCrossOrigin(src)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That picture could not be loaded."));
    img.src = src;
  });
}

/**
 * object-fit: cover, by hand.
 *
 * `shiftX` slides the crop. The background photograph has its necklace dead
 * centre, which a centred crop puts directly behind the panel; pushing it right
 * is what lets the jewellery sit beside the figures instead of under them.
 */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  shiftX = 0,
): void {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2 + shiftX, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * Does this browser's canvas blur?
 *
 * ctx.filter is everywhere current and was missing from Safari until 16.4,
 * which is still on phones. Asked by setting it and reading it back, because a
 * browser that does not know the property keeps "none".
 */
function blurs(ctx: CanvasRenderingContext2D): boolean {
  const before = ctx.filter;
  ctx.filter = "blur(1px)";
  const supported = ctx.filter !== "none";
  ctx.filter = before;
  return supported;
}

/**
 * object-fit: contain, with the photograph itself as the ground behind it.
 *
 * A piece is the one thing on its card that must arrive whole. The box it goes
 * in is wider than it is tall and wider than any photograph the shop takes, so
 * covering it took a fifth of the height off the top and the same off the
 * bottom — on a necklace that is the clasp and the drop, the two ends of the
 * thing somebody is being shown.
 *
 * Containing it leaves a margin either side, and cream there reads as a
 * mistake rather than as a frame. So the same photograph fills the box
 * underneath, blurred out of focus and veiled in cream: a ground that belongs
 * to this piece and that nobody could mistake for part of it.
 */
function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = LIGHT.cream;
  ctx.fillRect(x, y, w, h);

  if (blurs(ctx)) {
    ctx.filter = "blur(56px)";
    /*
     * Drawn over-size on purpose: a blur reads from beyond the edges of what
     * it is given, and at the box's own size that shows up as a pale border
     * inside the clip.
     */
    drawCover(ctx, img, x - 80, y - 80, w + 160, h + 160);
    ctx.filter = "none";

    ctx.fillStyle = "rgba(250,247,242,0.66)";
    ctx.fillRect(x, y, w, h);
  }

  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);

  /*
   * A hairline where the photograph ends, drawn over it. Without one, a piece
   * shot on cream sits on a ground of its own blurred cream and the two run
   * together, which makes the margin look like a fault rather than a mount.
   */
  ctx.strokeStyle = "rgba(11,61,46,0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * Letter-spaced capitals, which the wordmark and the small labels use.
 *
 * Native letterSpacing where the browser has it, which is everywhere current.
 * The hand-rolled version underneath places one glyph at a time, and that
 * throws away the font's own kerning and its idea of how wide a space is: the
 * subtitle came out as "MANDIBAHAUDD IN" — the word gap crushed and a false one
 * opened mid-word. The browser knows how to space a string; it only needed
 * telling by how much.
 */
function tracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: "left" | "center" = "left",
): void {
  /*
   * Asked without narrowing: the DOM types already declare letterSpacing, so
   * `"letterSpacing" in ctx` convinces the compiler the fallback below is
   * unreachable — while older Safari, which is the reason it exists, does not
   * implement it.
   */
  const spacedByBrowser = typeof (ctx as { letterSpacing?: unknown }).letterSpacing === "string";

  if (spacedByBrowser) {
    const previousSpacing = ctx.letterSpacing;
    const previousAlign = ctx.textAlign;

    ctx.letterSpacing = `${spacing}px`;
    ctx.textAlign = align === "center" ? "center" : "left";
    // Canvas trails the gap after the final letter too, so a centred string
    // sits half a gap to the right of where it belongs.
    ctx.fillText(text, align === "center" ? x - spacing / 2 : x, y);

    ctx.letterSpacing = previousSpacing;
    ctx.textAlign = previousAlign;
    return;
  }

  const chars = [...text];
  const width =
    chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);

  let cursor = align === "center" ? x - width / 2 : x;

  for (const c of chars) {
    ctx.fillText(c, cursor, y);
    cursor += ctx.measureText(c).width + spacing;
  }
}

/** What `tracked` will occupy, so a row of tracked words can be laid out. */
function trackedWidth(ctx: CanvasRenderingContext2D, text: string, spacing: number): number {
  const spacedByBrowser = typeof (ctx as { letterSpacing?: unknown }).letterSpacing === "string";

  if (spacedByBrowser) {
    const previous = ctx.letterSpacing;
    ctx.letterSpacing = `${spacing}px`;
    const width = ctx.measureText(text).width;
    ctx.letterSpacing = previous;
    return width;
  }

  const chars = [...text];
  return chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
}

/** Breaks a long name across lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }

  if (line) lines.push(line);
  return lines;
}

function newCanvas(
  h: number = CARD_H,
  scale: number = SCALE,
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CARD_W * scale);
  canvas.height = Math.round(h * scale);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture.");

  ctx.scale(scale, scale);
  ctx.textRendering = "geometricPrecision";

  return { canvas, ctx };
}

/** The footer the product card closes with. */
function drawFooter(ctx: CanvasRenderingContext2D): void {
  ctx.textAlign = "center";

  ctx.fillStyle = COLOUR.gold;
  ctx.font = `400 italic 34px ${DISPLAY}`;
  ctx.fillText(SITE.tagline, CARD_W / 2, CARD_H - 118);

  ctx.fillStyle = "rgba(232,217,181,0.75)";
  ctx.font = `400 22px ${SANS}`;
  tracked(ctx, "ALMADINAJEWELLER.COM", CARD_W / 2, CARD_H - 70, 4, "center");

  ctx.textAlign = "left";
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be saved."))),
      "image/jpeg",
      0.92,
    );
  });
}

/** A rounded rectangle path, written out because older Safari lacks roundRect. */
function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A small diamond, used to break a panel's sections. */
function ornament(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  colour: string = COLOUR.gold,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = colour;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.restore();
}

/**
 * The light palette the rate card is drawn in.
 *
 * The brand gold cannot carry small text here. Measured against cream it comes
 * to 2.4:1 — on a dark ground it had contrast to spare, and the same gold on
 * cream does not. So gold does the metalwork: rules, borders, medallions and
 * the frame, where contrast is decoration rather than legibility. Everything
 * anybody has to read is deep green.
 */
const LIGHT = {
  ivory: "#FAF7F2",
  cream: "#F7F0E4",
  champagne: "#F2E7D4",
  panel: "#FFFDFA",
  green: "#0B3D2E",
  greenDeep: "#08301F",
  greenSoft: "#4A5F55",
  bronze: "#8A6A18",
  gold: "#C9A24B",
} as const;

/**
 * A bar of gold, as a gradient.
 *
 * Flat gold looks like mustard. Real gold is only ever a set of reflections,
 * so the ramp runs light to deep and back — that alternation is what the eye
 * reads as metal rather than as a colour.
 */
function goldLeaf(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#E3C378");
  g.addColorStop(0.22, "#F6E7B4");
  g.addColorStop(0.45, "#C9A24B");
  g.addColorStop(0.68, "#F2E0A6");
  g.addColorStop(0.85, "#B8912F");
  g.addColorStop(1, "#8A6A18");
  return g;
}

/**
 * The disc each rate sits on.
 *
 * Cream with a gold ring rather than a gold face. When the marks were drawn in
 * the metal's own colour a gold disc was right; the artwork that replaced them
 * carries its own — yellow bullion, a coral pendant — and yellow on gold is a
 * smudge. The ring keeps the metal in the frame, where it costs no legibility.
 */
function medallion(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const face = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  face.addColorStop(0, "#FFFFFF");
  face.addColorStop(1, "#F4EEE1");

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = goldLeaf(ctx, cx - r, cy - r, cx + r, cy + r);
  ctx.stroke();
}

/** The artwork for each metal, by karat rather than by position. */
const METAL_ICON: Record<string, string> = {
  "24K": pieceIcon,
  "23.65K": pathorIcon,
  "22K": jewelleryIcon,
  "999": silverIcon,
};

/**
 * Loads the four marks once, together.
 *
 * They are bundled with the site, so they are same-origin and cannot taint the
 * canvas. A mark that will not load is simply left out: an empty disc is a
 * smaller loss than no card.
 */
async function loadMetalIcons(): Promise<Record<string, HTMLImageElement>> {
  const entries = await Promise.all(
    Object.entries(METAL_ICON).map(async ([karat, src]) => {
      try {
        return [karat, await loadImage(src)] as const;
      } catch {
        return null;
      }
    }),
  );

  return Object.fromEntries(entries.filter((e): e is NonNullable<typeof e> => e !== null));
}

/** What a balance part is about, and the picture for it. */
type PartSubject = "cash" | Metal;

const LEDGER_ICON: Record<PartSubject, string> = {
  cash: cashIcon,
  gold: goldBarsIcon,
  // The rate board's own silver bars, which is what chandi wears everywhere.
  silver: silverIcon,
};

/**
 * Loads the three pictures the balance panel draws, together.
 *
 * The same files the account page and the app's Account screen show, so a
 * statement arrives carrying the pictures the customer already reads their
 * own balance by. Bundled with the site, so same-origin; one that will not
 * load leaves a plain disc, as the rate card's marks do.
 */
async function loadLedgerIcons(): Promise<Partial<Record<PartSubject, HTMLImageElement>>> {
  const loaded = await Promise.all(
    Object.entries(LEDGER_ICON).map(async ([subject, src]) => {
      try {
        return [subject, await loadImage(src)] as const;
      } catch {
        return null;
      }
    }),
  );

  return Object.fromEntries(loaded.filter((e): e is NonNullable<typeof e> => e !== null));
}

/**
 * A coin into an open hand: the zakat card's one picture.
 *
 * The shop asked for something Islamic about helping the poor on that card,
 * and this is drawn rather than photographed on purpose. A photograph of a
 * poor person being given money is somebody's dignity used as decoration on a
 * jeweller's advertisement, and a stock photograph of one is also a licence
 * nobody here can evidence. A hand, open, with a coin falling into it is the
 * oldest way of saying sadaqah and it belongs to no one.
 *
 * No faces and no figures, which keeps it inside what a shop can put on a
 * religious card without anybody's objection. Drawn in the same gold line as
 * the marks along the foot of the rate card, so it reads as the shop's own.
 */
function iconGiving(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  colour: string,
): void {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  /*
   * A heart carried in an open hand, and it took three attempts to get here.
   *
   * A coin above a cupped palm read as a face: circle over a wide curve is a
   * nose over a smile. Dropping the coin into the palm and curling a thumb and
   * fingers around it turned the whole thing into a purse with a minus sign in
   * it. The lesson both times was that at this size — the mark is forty-odd
   * pixels on a card eleven hundred wide — a hand is not a legible shape. A
   * heart is: it is read from its silhouette alone, which is why it survives
   * being small, and it is filled here rather than drawn in outline for the
   * same reason.
   *
   * So the heart carries the meaning and the hand only has to say "held out".
   * Nothing is symmetrical about it: the wrist leaves at the right, the spark
   * sits at the left.
   */
  const h = s * 0.92;
  const w = s * 0.78;
  const hy = cy - s * 0.26;
  ctx.beginPath();
  ctx.moveTo(cx, hy + h * 0.62);
  ctx.bezierCurveTo(cx - w * 1.25, hy + h * 0.04, cx - w * 0.72, hy - h * 0.78, cx, hy - h * 0.2);
  ctx.bezierCurveTo(cx + w * 0.72, hy - h * 0.78, cx + w * 1.25, hy + h * 0.04, cx, hy + h * 0.62);
  ctx.fill();

  // The palm under it, open, and the wrist going off to one side.
  ctx.beginPath();
  ctx.moveTo(cx - s * 1.12, cy + s * 0.46);
  ctx.quadraticCurveTo(cx, cy + s * 1.1, cx + s * 1.02, cy + s * 0.42);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + s * 1.02, cy + s * 0.42);
  ctx.lineTo(cx + s * 1.3, cy + s * 0.78);
  ctx.stroke();

  // The thumb, a short tick off the near rim.
  ctx.beginPath();
  ctx.moveTo(cx - s * 1.12, cy + s * 0.46);
  ctx.lineTo(cx - s * 1.3, cy + s * 0.14);
  ctx.stroke();

  // One spark, off the axis.
  const r = s * 0.19;
  const px = cx - s * 1.16;
  const py = cy - s * 0.88;
  ctx.beginPath();
  ctx.moveTo(px, py - r);
  ctx.quadraticCurveTo(px, py, px + r, py);
  ctx.quadraticCurveTo(px, py, px, py + r);
  ctx.quadraticCurveTo(px, py, px - r, py);
  ctx.quadraticCurveTo(px, py, px, py - r);
  ctx.fill();

  ctx.restore();
}

/** A rising bar chart, for the title banner. */
function iconRising(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.fillStyle = goldLeaf(ctx, x, y + s, x + s, y);
  [0.42, 0.66, 0.92].forEach((h, i) => {
    ctx.fillRect(x + i * s * 0.3, y + s * (1 - h), s * 0.2, s * h);
  });

  ctx.strokeStyle = goldLeaf(ctx, x, y + s, x + s, y);
  ctx.lineWidth = s * 0.09;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.06, y + s * 0.52);
  ctx.lineTo(x + s * 0.44, y + s * 0.2);
  ctx.lineTo(x + s * 0.92, y - s * 0.04);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + s * 0.94, y - s * 0.1);
  ctx.lineTo(x + s * 0.72, y + s * 0.02);
  ctx.lineTo(x + s * 0.9, y + s * 0.18);
  ctx.closePath();
  ctx.fill();
}

/** A calendar, for the date pill. */
function iconCalendar(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.strokeStyle = LIGHT.greenDeep;
  ctx.lineWidth = 1.8;
  roundedRect(ctx, x, y + s * 0.14, s, s * 0.86, 3);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.4);
  ctx.lineTo(x + s, y + s * 0.4);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + s * 0.26, y);
  ctx.lineTo(x + s * 0.26, y + s * 0.24);
  ctx.moveTo(x + s * 0.74, y);
  ctx.lineTo(x + s * 0.74, y + s * 0.24);
  ctx.stroke();
}

/** The three marks under the rates: a shield, a gem, a cycle. */
function iconShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.strokeStyle = LIGHT.green;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * 0.78, cy - s * 0.62);
  ctx.lineTo(cx + s * 0.78, cy + s * 0.14);
  ctx.quadraticCurveTo(cx + s * 0.78, cy + s * 0.76, cx, cy + s);
  ctx.quadraticCurveTo(cx - s * 0.78, cy + s * 0.76, cx - s * 0.78, cy + s * 0.14);
  ctx.lineTo(cx - s * 0.78, cy - s * 0.62);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - s * 0.3, cy + s * 0.04);
  ctx.lineTo(cx - s * 0.06, cy + s * 0.3);
  ctx.lineTo(cx + s * 0.36, cy - s * 0.26);
  ctx.stroke();
}

function iconGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.strokeStyle = LIGHT.green;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s, cy);
  ctx.lineTo(cx, cy + s);
  ctx.lineTo(cx - s, cy);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - s * 0.5, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.5, cy - s * 0.5);
  ctx.moveTo(cx - s, cy);
  ctx.lineTo(cx + s, cy);
  ctx.stroke();
}

function iconCycle(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.strokeStyle = LIGHT.green;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.82, 0.35 * Math.PI, 1.75 * Math.PI);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + s * 0.16, cy - s * 1.02);
  ctx.lineTo(cx + s * 0.62, cy - s * 0.72);
  ctx.lineTo(cx + s * 0.12, cy - s * 0.44);
  ctx.closePath();
  ctx.fillStyle = LIGHT.green;
  ctx.fill();
}

/** A globe and a map pin, for the footer band. */
function iconGlobe(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.strokeStyle = LIGHT.champagne;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, s, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.45, s, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - s, cy);
  ctx.lineTo(cx + s, cy);
  ctx.stroke();
}

function iconPin(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.fillStyle = LIGHT.champagne;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.22, s * 0.7, Math.PI, 0);
  ctx.lineTo(cx, cy + s);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.24, s * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = LIGHT.greenDeep;
  ctx.fill();
}

/** Where the left column of a light card sits, beside the photograph. */
const COLUMN = { L: 48, R: 748, mid: 398 } as const;

/**
 * The cream ground and the bridal photograph behind its gold curve, shared by
 * every light card so they read as one family.
 */
async function drawLightGround(ctx: CanvasRenderingContext2D, h: number = CARD_H): Promise<void> {
  // Cream, warming towards the foot.
  const ground = ctx.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, LIGHT.ivory);
  ground.addColorStop(0.6, LIGHT.cream);
  ground.addColorStop(1, LIGHT.champagne);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, CARD_W, h);

  /*
   * The jewellery, behind a curve rather than a straight edge.
   *
   * The photograph is bundled with the site, so it is same-origin and cannot
   * taint the canvas the way a storage image would. The curve is stroked in
   * gold afterwards, which is what turns a cropped photograph into an inlay.
   */
  /*
   * The curve is drawn in the card's own height, not in 1350. Every y along it
   * is a fraction of the way down, so a taller card - the statement, which
   * grows with the number of entries - gets the same curve stretched rather
   * than the same curve stopping two thirds of the way down a cream page.
   */
  const k = h / CARD_H;
  const sweep = new Path2D();
  sweep.moveTo(CARD_W, 0);
  sweep.lineTo(792, 0);
  sweep.bezierCurveTo(846, 300 * k, 742, 560 * k, 806, 830 * k);
  sweep.bezierCurveTo(852, 1030 * k, 826, 1180 * k, 906, h);
  sweep.lineTo(CARD_W, h);
  sweep.closePath();

  try {
    const bg = await loadImage(rateCardBackground);
    ctx.save();
    ctx.clip(sweep);
    drawCover(ctx, bg, 700, 0, CARD_W - 700, h, 120);
    // A whisper of cream so the gold in the picture sits with the card's gold.
    ctx.fillStyle = "rgba(250,247,242,0.12)";
    ctx.fillRect(700, 0, CARD_W - 700, h);
    ctx.restore();
  } catch {
    ctx.save();
    ctx.clip(sweep);
    ctx.fillStyle = LIGHT.greenDeep;
    ctx.fillRect(700, 0, CARD_W - 700, h);
    ctx.restore();
  }

  ctx.strokeStyle = goldLeaf(ctx, 760, 0, 920, h);
  ctx.lineWidth = 7;
  ctx.stroke(sweep);
}

/** The brand lockup and the creed beneath it. */
function drawLockup(ctx: CanvasRenderingContext2D, lockup: HTMLImageElement | null): void {
  const { mid } = COLUMN;

  /*
   * The lockup, as artwork.
   *
   * Drawn from the brand file rather than assembled here out of an arch, a
   * circle and two tracked words. That approximation was only ever standing in
   * for a logo the shop had not sent yet; now it has, and a canvas can draw an
   * SVG straight to itself so long as the file is same-origin and carries no
   * outside references. This one is bundled and self-contained on both counts.
   *
   * If it will not load the card still goes out, one element lighter — the
   * figures are what somebody opened it for.
   */
  if (lockup) {
    const lockupH = 215;
    const lockupW = (lockup.width / lockup.height) * lockupH;
    ctx.drawImage(lockup, mid - lockupW / 2, 62, lockupW, lockupH);
  }

  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `600 17px ${SANS}`;

  const creed = ["TRUST", "PURITY", "TIMELESS BEAUTY"];
  const creedGap = 52;
  const creedW = creed.map((word) => trackedWidth(ctx, word, 5));
  const creedTotal = creedW.reduce((a, b) => a + b, 0) + creedGap * (creed.length - 1);

  let creedX = mid - creedTotal / 2;
  creed.forEach((word, i) => {
    tracked(ctx, word, creedX, 292, 5);
    creedX += creedW[i]!;

    if (i < creed.length - 1) {
      ornament(ctx, creedX + creedGap / 2, 287, 8, LIGHT.gold);
      creedX += creedGap;
    }
  });
}

/**
 * The green title band, its title set in three pieces with the middle word in
 * gold leaf, and a tracked subtitle under it.
 */
function drawTitleBand(
  ctx: CanvasRenderingContext2D,
  bandY: number,
  bandH: number,
  title: [string, string, string],
  subtitle: string,
): void {
  const { L, R } = COLUMN;
  const [before, goldWord, after] = title;

  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.28)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, L, bandY, R - L, bandH, 16);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, L, bandY, R, bandY + bandH);
  ctx.lineWidth = 3;
  roundedRect(ctx, L, bandY, R - L, bandH, 16);
  ctx.stroke();

  iconRising(ctx, L + 34, bandY + 36, 58);

  /*
   * "Today's Gold Rate", with only the middle word in gold.
   *
   * Set in three pieces and centred as one, so the gold word sits where it
   * belongs rather than where a guess at its width would put it.
   */
  ctx.textAlign = "left";
  ctx.font = `300 58px ${DISPLAY}`;
  const w1 = ctx.measureText(before).width;
  const w3 = ctx.measureText(after).width;
  ctx.font = `600 58px ${DISPLAY}`;
  const w2 = ctx.measureText(goldWord).width;

  const titleX = L + 130 + (R - L - 130 - (w1 + w2 + w3)) / 2;
  const titleY = bandY + 64;

  ctx.font = `300 58px ${DISPLAY}`;
  ctx.fillStyle = LIGHT.ivory;
  ctx.fillText(before, titleX, titleY);

  ctx.font = `600 58px ${DISPLAY}`;
  ctx.fillStyle = goldLeaf(ctx, titleX + w1, titleY - 40, titleX + w1 + w2, titleY + 8);
  ctx.fillText(goldWord, titleX + w1, titleY);

  ctx.font = `300 58px ${DISPLAY}`;
  ctx.fillStyle = LIGHT.ivory;
  ctx.fillText(after, titleX + w1 + w2, titleY);

  ctx.fillStyle = "rgba(250,247,242,0.92)";
  ctx.font = `500 26px ${SANS}`;
  tracked(ctx, subtitle, L + 130 + (R - L - 130) / 2, bandY + 106, 6, "center");
}

/** The gold pill under the band, with a calendar mark. */
function drawPill(
  ctx: CanvasRenderingContext2D,
  pillY: number,
  stamp: string,
  /** False when the words are not a date, and the calendar would say they were. */
  dated = true,
): void {
  const { mid } = COLUMN;

  ctx.font = `500 24px ${SANS}`;
  const pillW = ctx.measureText(stamp).width + (dated ? 108 : 72);

  ctx.fillStyle = goldLeaf(ctx, mid - pillW / 2, pillY, mid + pillW / 2, pillY + 52);
  roundedRect(ctx, mid - pillW / 2, pillY, pillW, 52, 26);
  ctx.fill();

  if (dated) iconCalendar(ctx, mid - pillW / 2 + 30, pillY + 16, 20);

  ctx.fillStyle = LIGHT.greenDeep;
  ctx.textAlign = "left";
  ctx.fillText(stamp, mid - pillW / 2 + (dated ? 66 : 36), pillY + 34);
}

/** A gold rule with a diamond, the small print under it and the tagline. */
function drawClosing(ctx: CanvasRenderingContext2D, y: number, note: string): void {
  const { L, R, mid } = COLUMN;

  const sep = ctx.createLinearGradient(L + 60, 0, R - 60, 0);
  sep.addColorStop(0, "rgba(201,162,75,0)");
  sep.addColorStop(0.5, "rgba(201,162,75,0.7)");
  sep.addColorStop(1, "rgba(201,162,75,0)");
  ctx.fillStyle = sep;
  ctx.fillRect(L + 60, y, R - L - 120, 1.5);
  ornament(ctx, mid, y, 11, LIGHT.gold);

  ctx.textAlign = "center";
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 22px ${SANS}`;
  ctx.fillText(note, mid, y + 44);

  ctx.fillStyle = LIGHT.bronze;
  ctx.font = `400 italic 38px ${DISPLAY}`;
  ctx.fillText(SITE.tagline, mid, y + 98);
}

/** The three promises along the foot of a card. */
function drawMarks(ctx: CanvasRenderingContext2D, markY: number): void {
  const { L, R } = COLUMN;

  /*
   * Three marks the shop can stand behind.
   *
   * The design this follows says "100% pure gold", which would be untrue over
   * a board whose own headline figure is 22k. These are the promises the rest
   * of the site already makes.
   */
  const marks: {
    icon: (c: CanvasRenderingContext2D, x: number, yy: number, s: number) => void;
    lines: string[];
  }[] = [
    { icon: iconShield, lines: ["HALLMARKED", "GOLD"] },
    { icon: iconGem, lines: [`SINCE ${SITE.founded}`] },
    { icon: iconCycle, lines: ["LIFETIME", "BUY-BACK"] },
  ];

  const step = (R - L) / marks.length;

  marks.forEach((m, i) => {
    const bx = L + step * i + step / 2;

    if (i > 0) {
      ctx.fillStyle = "rgba(201,162,75,0.4)";
      ctx.fillRect(L + step * i, markY - 24, 1, 48);
    }

    m.icon(ctx, bx - 58, markY, 15);

    ctx.textAlign = "left";
    ctx.fillStyle = LIGHT.green;
    ctx.font = `700 17px ${SANS}`;
    m.lines.forEach((line, li) => {
      tracked(ctx, line, bx - 34, markY - 4 + li * 22, 1.5);
    });
  });
}

/** The deep green band across the foot: the web address and the shop's. */
function drawFooterBand(ctx: CanvasRenderingContext2D, h: number = CARD_H): void {
  /*
   * The footer band: the address to type, and the address to walk to.
   *
   * Deep green across the foot, which anchors a card that is otherwise all
   * cream, and gives the one line somebody has to read back the highest
   * contrast on the whole picture.
   */
  const footY = h - 104;

  ctx.fillStyle = LIGHT.green;
  ctx.beginPath();
  ctx.moveTo(0, footY + 26);
  ctx.quadraticCurveTo(CARD_W * 0.4, footY - 16, CARD_W, footY + 4);
  ctx.lineTo(CARD_W, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = goldLeaf(ctx, 0, footY, CARD_W, footY + 30);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, footY + 26);
  ctx.quadraticCurveTo(CARD_W * 0.4, footY - 16, CARD_W, footY + 4);
  ctx.stroke();

  const footTextY = h - 40;

  iconGlobe(ctx, 70, footTextY - 8, 15);

  ctx.textAlign = "left";
  ctx.fillStyle = LIGHT.champagne;
  ctx.font = `600 26px ${SANS}`;
  // Taken from the canonical origin rather than typed again, so the card cannot
  // drift from the address the rest of the site declares.
  const urlText = SITE.origin.replace(/^https?:\/\//, "");
  ctx.fillText(urlText, 98, footTextY);

  const dividerX = 98 + ctx.measureText(urlText).width + 34;
  ctx.fillStyle = "rgba(242,231,212,0.4)";
  ctx.fillRect(dividerX, footTextY - 22, 1.5, 30);

  iconPin(ctx, dividerX + 34, footTextY - 12, 14);

  ctx.fillStyle = LIGHT.champagne;
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText("Sarafa Market, Mandi Bahauddin", dividerX + 58, footTextY);
}

/**
 * The day's board, as a picture.
 *
 * Cream and gold with a green title band, a medallion against each rate, and
 * the shop's own bridal gold revealed behind a gold curve down the right.
 *
 * Everything read is deep green on cream or cream on deep green. The gold is
 * structural — the frame, the curve, the medallions, the rules — which is the
 * only way to use it at this scale without the figures becoming a squint.
 *
 * Per tola is set large with per gram beneath, because tola is what the market
 * quotes and the figure a customer arrives already holding.
 */
export async function renderRateCard(snapshot: RateSnapshot): Promise<Blob> {
  const [, icons, lockup] = await Promise.all([
    ensureFonts(),
    loadMetalIcons(),
    loadImage(brandLockup).catch(() => null),
  ]);
  const { canvas, ctx } = newCanvas();
  const { L, R, mid } = COLUMN;

  await drawLightGround(ctx);
  drawLockup(ctx, lockup);

  const bandY = 318;
  const bandH = 128;
  drawTitleBand(ctx, bandY, bandH, ["Today's ", "Gold", " Rate"], "MANDI BAHAUDDIN");

  /*
   * The stamp, without its timezone. The website labels the zone because a
   * reader in Dubai or Toronto would otherwise assume their own clock; a
   * picture forwarded inside Pakistan does not need telling.
   */
  const pillY = bandY + bandH + 14;
  drawPill(ctx, pillY, formatRateStamp(snapshot).replace(/\s*PKT\s*$/, ""));

  // The board, in the order the shop reads it out.
  const rows = RATE_BOARD.flatMap((entry) => {
    const rate = snapshot.rates.find((r) => r.karat === entry.karat);
    return rate
      ? [{ karat: String(entry.karat), mark: String(entry.mark), name: String(entry.name), rate }]
      : [];
  });

  const rowH = 112;
  let y = pillY + 74;

  rows.forEach((row) => {
    const h = rowH - 14;

    const fill = ctx.createLinearGradient(L, y, R, y);
    fill.addColorStop(0, "rgba(255,253,250,0.95)");
    fill.addColorStop(1, "rgba(242,231,212,0.85)");
    ctx.fillStyle = fill;
    roundedRect(ctx, L, y, R - L, h, 14);
    ctx.fill();

    ctx.strokeStyle = "rgba(201,162,75,0.42)";
    ctx.lineWidth = 1.2;
    roundedRect(ctx, L, y, R - L, h, 14);
    ctx.stroke();

    const cy = y + h / 2;

    medallion(ctx, L + 54, cy, 33);

    const mark = icons[row.karat];
    if (mark) {
      // Fitted inside the disc rather than filling it, so a square icon and a
      // wide one both sit on the same optical circle.
      const box = 40;
      const scale = Math.min(box / mark.width, box / mark.height);
      const w = mark.width * scale;
      const h = mark.height * scale;
      ctx.drawImage(mark, L + 54 - w / 2, cy - h / 2, w, h);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = LIGHT.green;
    ctx.font = `400 38px ${DISPLAY}`;
    ctx.fillText(row.name === "Silver" ? "Silver" : "Gold", L + 106, cy - 4);

    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText(
      row.name === "Silver" ? `(${row.mark})` : `${row.name} (${row.mark})`,
      L + 106,
      cy + 30,
    );

    ctx.fillStyle = "rgba(201,162,75,0.5)";
    ctx.fillRect(L + 330, cy - 26, 1.5, 52);

    ctx.textAlign = "right";
    ctx.fillStyle = LIGHT.green;
    ctx.font = `700 50px ${SANS}`;
    ctx.fillText(row.rate.perTola.toLocaleString("en-US"), R - 26, cy + 2);

    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `400 22px ${SANS}`;
    ctx.fillText(`${row.rate.perGram.toLocaleString("en-US")} per gram`, R - 26, cy + 34);

    y += rowH;
  });

  y += 6;
  drawClosing(ctx, y, "Rates are indicative · Per tola, in Pakistani rupees");
  drawMarks(ctx, y + 158);
  drawFooterBand(ctx);

  return toJpeg(canvas);
}

/** What the gold value calculator has worked out, ready to draw. */
export type EstimateCardInput = {
  /** "sell": the customer is selling to the shop; "buy": buying from it. */
  side: "sell" | "buy";
  /** "22K", used to pick the artwork. */
  karat: string;
  /** "Jewellery (22K)" or "21K". */
  purityLabel: string;
  /** "2.5 tola" or "10 grams". */
  weightText: string;
  /** The same weight in the other unit, "29.160 grams" or "0.857 tola". */
  otherWeightText: string;
  perTola: number;
  perGram: number;
  value: number;
  /**
   * The sum asked the other way round: how much gold `value` rupees buys. The
   * weight is then the answer on the panel, and the rupees are in the rows.
   */
  cashToGold?: boolean;
  /** "2.5 tola × Rs. 395,500 per tola". */
  workings: string;
  /** ISO date the rate was set. */
  rateDate: string;
  /**
   * The rate was typed by whoever made the picture. It goes out under the
   * shop's name, so it has to say that the shop did not set this one.
   */
  enteredRate?: boolean;
};

/** One row of the estimate card: a medallion, a label pair, a figure pair. */
function estimateRow(
  ctx: CanvasRenderingContext2D,
  y: number,
  mark: HTMLImageElement | undefined,
  left: [string, string],
  right: [string, string],
): void {
  const { L, R } = COLUMN;
  const h = 98;

  const fill = ctx.createLinearGradient(L, y, R, y);
  fill.addColorStop(0, "rgba(255,253,250,0.95)");
  fill.addColorStop(1, "rgba(242,231,212,0.85)");
  ctx.fillStyle = fill;
  roundedRect(ctx, L, y, R - L, h, 14);
  ctx.fill();

  ctx.strokeStyle = "rgba(201,162,75,0.42)";
  ctx.lineWidth = 1.2;
  roundedRect(ctx, L, y, R - L, h, 14);
  ctx.stroke();

  const cy = y + h / 2;
  medallion(ctx, L + 54, cy, 33);

  if (mark) {
    const box = 40;
    const scale = Math.min(box / mark.width, box / mark.height);
    const w = mark.width * scale;
    const mh = mark.height * scale;
    ctx.drawImage(mark, L + 54 - w / 2, cy - mh / 2, w, mh);
  } else {
    ornament(ctx, L + 54, cy, 16, LIGHT.gold);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = LIGHT.green;
  ctx.font = `400 38px ${DISPLAY}`;
  ctx.fillText(left[0], L + 106, cy - 4);

  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `500 22px ${SANS}`;
  tracked(ctx, left[1].toUpperCase(), L + 106, cy + 30, 2);

  ctx.textAlign = "right";
  ctx.fillStyle = LIGHT.green;
  ctx.font = `700 44px ${SANS}`;
  ctx.fillText(right[0], R - 26, cy + 2);

  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 22px ${SANS}`;
  ctx.fillText(right[1], R - 26, cy + 34);
  ctx.textAlign = "left";
}

/**
 * A worked-out estimate from the gold value calculator, as a picture.
 *
 * The rate card's family: the same cream ground, bridal photograph, lockup,
 * title band, promises and footer, so an estimate forwarded beside the day's
 * rate reads as the same shop. Two rows say what was weighed and at what rate;
 * the figure itself sits on a green panel in gold leaf, with the sum under it
 * so whoever receives it can check the arithmetic.
 */
export async function renderEstimateCard(input: EstimateCardInput): Promise<Blob> {
  const [, icons, lockup] = await Promise.all([
    ensureFonts(),
    loadMetalIcons(),
    loadImage(brandLockup).catch(() => null),
  ]);
  const { canvas, ctx } = newCanvas();
  const { L, R, mid } = COLUMN;

  await drawLightGround(ctx);
  drawLockup(ctx, lockup);

  const bandY = 318;
  const bandH = 128;
  drawTitleBand(
    ctx,
    bandY,
    bandH,
    input.cashToGold ? ["Cash to ", "Gold", ""] : ["", "Gold", " Value Estimate"],
    "MANDI BAHAUDDIN",
  );

  const pillY = bandY + bandH + 14;
  const rateName = input.side === "sell" ? "Buying rate" : "Rate";
  if (input.enteredRate) drawPill(ctx, pillY, "Entered rate, not the shop's rate", false);
  else drawPill(ctx, pillY, `${rateName} of ${formatRateDate(input.rateDate)}`);

  // Artwork for the purities the board has it for; a diamond for the rest.
  const mark = icons[input.karat];
  let y = pillY + 74;

  estimateRow(
    ctx,
    y,
    mark,
    [input.purityLabel, "Purity"],
    input.cashToGold
      ? [formatPKR(input.value), "Amount"]
      : [input.weightText, input.otherWeightText],
  );
  y += 112;

  estimateRow(
    ctx,
    y,
    undefined,
    [`${input.karat} rate`, input.side === "sell" ? "We buy at" : "Per tola"],
    [
      `Rs. ${input.perTola.toLocaleString("en-US")}`,
      `Rs. ${input.perGram.toLocaleString("en-US")} per gram`,
    ],
  );
  y += 124;

  // The figure, on green in gold leaf.
  const panelH = 224;

  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, L, y, R, y + panelH);
  ctx.lineWidth = 3;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.stroke();

  ctx.fillStyle = "rgba(242,231,212,0.9)";
  ctx.font = `600 20px ${SANS}`;
  const panelLabel = input.cashToGold ? "GOLD FOR THIS AMOUNT" : "ESTIMATED GOLD VALUE";
  tracked(ctx, panelLabel, mid, y + 54, 6, "center");

  ornament(ctx, mid - 222, y + 47, 8, LIGHT.gold);
  ornament(ctx, mid + 222, y + 47, 8, LIGHT.gold);

  const figure = input.cashToGold ? input.weightText : formatPKR(input.value);
  let size = 80;
  ctx.font = `700 ${size}px ${SANS}`;
  while (ctx.measureText(figure).width > R - L - 80 && size > 44) {
    size -= 4;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  const figureW = ctx.measureText(figure).width;
  ctx.textAlign = "center";
  ctx.fillStyle = goldLeaf(ctx, mid - figureW / 2, y + 80, mid + figureW / 2, y + 150);
  ctx.fillText(figure, mid, y + 142);

  ctx.fillStyle = "rgba(242,231,212,0.85)";
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(
    input.cashToGold ? `${input.otherWeightText} · ${input.workings}` : input.workings,
    mid,
    y + 190,
  );
  ctx.textAlign = "left";

  y += panelH + 34;

  drawClosing(
    ctx,
    y,
    input.side === "sell"
      ? "An estimate · Final value confirmed after testing and weighing"
      : "Metal value only · Making charges and stones are extra",
  );
  drawMarks(ctx, y + 158);
  drawFooterBand(ctx);

  return toJpeg(canvas);
}

/** A worked-out zakat sum from the app's zakat calculator, ready to draw. */
export type ZakatCardInput = {
  /** ISO date of the board the metal was valued at. */
  rateDate: string;
  /** "7.5 tola gold · 10 tola silver", or "None" when no metal was entered. */
  metalText: string;
  metalValue: number;
  moneyValue: number;
  /** "Less debts Rs. 75,000" or "No debts". */
  moneyNote: string;
  zakat: number;
  /** "Zakat due" or "No zakat due". */
  label: string;
  /** "2.5% of Rs. 1,455,000", or the nisab it fell short of. */
  workings: string;
  /** The small print: which nisab, and that it is an estimate. */
  note: string;
  /**
   * An ayah to close on, in Arabic with a translation under it. It takes the
   * place of the tagline and the shop's three promises: a card about zakat
   * should end on the reason for it rather than on a sales line.
   */
  ayah?: {
    arabic: string;
    urdu: string;
    reference: string;
    referenceUrdu: string;
  };
};

/*
 * No Arabic font is loaded for the card. The phone's own is used, which on
 * Android is Noto Naskh: it carries Urdu as well, and Naskh stays legible at
 * the size a forwarded picture is read at, where Nastaliq would not.
 */
const ARABIC = '"Noto Naskh Arabic", "Noto Sans Arabic", "Segoe UI", serif';

/**
 * The ayah under the zakat panel, shrunk until it fits above the footer.
 *
 * Right-to-left text is broken into lines in reading order and each line is
 * drawn centred with the context's direction flipped, so the words come out
 * the right way round whatever the line holds.
 */
function drawAyahClosing(
  ctx: CanvasRenderingContext2D,
  y: number,
  note: string,
  ayah: NonNullable<ZakatCardInput["ayah"]>,
): void {
  const { L, R, mid } = COLUMN;
  const bottom = CARD_H - 128;
  const max = R - L - 24;

  /*
   * The rule, in two halves, with the giving mark standing in the gap where
   * the diamond used to be. Two fills rather than one and a plate drawn over
   * it: the ground here is a gradient, so anything painted to hide the line
   * would be a patch of almost-but-not-quite the right cream.
   */
  const gap = 46;
  for (const [from, to] of [
    [L + 60, mid - gap],
    [mid + gap, R - 60],
  ] as const) {
    const sep = ctx.createLinearGradient(L + 60, 0, R - 60, 0);
    sep.addColorStop(0, "rgba(201,162,75,0)");
    sep.addColorStop(0.5, "rgba(201,162,75,0.7)");
    sep.addColorStop(1, "rgba(201,162,75,0)");
    ctx.fillStyle = sep;
    ctx.fillRect(from, y, to - from, 1.5);
  }
  iconGiving(ctx, mid, y + 1, 23, LIGHT.gold);

  ctx.textAlign = "center";
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 20px ${SANS}`;
  ctx.fillText(note, mid, y + 62);

  let arSize = 32;
  let urSize = 23;
  let arLines: string[] = [];
  let urLines: string[] = [];
  let arStep = 0;
  let urStep = 0;
  const top = y + 88;

  for (;;) {
    ctx.font = `400 ${arSize}px ${ARABIC}`;
    arLines = wrap(ctx, ayah.arabic, max);
    ctx.font = `400 ${urSize}px ${ARABIC}`;
    urLines = wrap(ctx, ayah.urdu, max);
    arStep = Math.round(arSize * 1.45);
    urStep = Math.round(urSize * 1.5);
    const height = arLines.length * arStep + 14 + urLines.length * urStep + 30;
    if (top + height <= bottom || urSize <= 16) break;
    arSize -= 2;
    urSize -= 1;
  }

  ctx.direction = "rtl";
  let line = top + arSize;
  ctx.fillStyle = LIGHT.green;
  ctx.font = `400 ${arSize}px ${ARABIC}`;
  for (const text of arLines) {
    ctx.fillText(text, mid, line);
    line += arStep;
  }

  line += 14 - arStep + urStep;
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 ${urSize}px ${ARABIC}`;
  for (const text of urLines) {
    ctx.fillText(text, mid, line);
    line += urStep;
  }
  ctx.direction = "ltr";

  ctx.fillStyle = LIGHT.bronze;
  ctx.font = `600 16px ${SANS}`;
  tracked(ctx, ayah.reference.toUpperCase(), mid, line - urStep + 32, 3, "center");
  ctx.textAlign = "left";
}

/**
 * A zakat sum, as a picture.
 *
 * The estimate card's layout with zakat's figures in it: what the metal comes
 * to, what the money comes to, and the zakat on a green panel with the sum
 * under it. Nothing on it says whose wealth it is — a customer forwarding it
 * to a parent or an imam chooses what to say alongside.
 */
export async function renderZakatCard(input: ZakatCardInput): Promise<Blob> {
  const [, icons, lockup] = await Promise.all([
    ensureFonts(),
    loadMetalIcons(),
    loadImage(brandLockup).catch(() => null),
  ]);
  const { canvas, ctx } = newCanvas();
  const { L, R, mid } = COLUMN;

  await drawLightGround(ctx);
  drawLockup(ctx, lockup);

  const bandY = 318;
  const bandH = 128;
  drawTitleBand(ctx, bandY, bandH, ["", "Zakat", " Calculation"], "MANDI BAHAUDDIN");

  const pillY = bandY + bandH + 14;
  drawPill(ctx, pillY, `Gold rate of ${formatRateDate(input.rateDate)}`);

  /* Room for the ayah comes out of the gaps above it, a few pixels each. */
  const tight = input.ayah !== undefined;

  let y = pillY + 74;
  estimateRow(
    ctx,
    y,
    icons["22K"],
    ["Gold & silver", "Metal"],
    [formatPKR(input.metalValue), input.metalText],
  );
  y += tight ? 104 : 112;

  estimateRow(
    ctx,
    y,
    undefined,
    ["Cash & savings", "Money"],
    [formatPKR(input.moneyValue), input.moneyNote],
  );
  y += tight ? 114 : 124;

  const panelH = tight ? 212 : 224;

  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, L, y, R, y + panelH);
  ctx.lineWidth = 3;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.stroke();

  ctx.fillStyle = "rgba(242,231,212,0.9)";
  ctx.font = `600 20px ${SANS}`;
  tracked(ctx, input.label.toUpperCase(), mid, y + 54, 6, "center");

  ornament(ctx, mid - 222, y + 47, 8, LIGHT.gold);
  ornament(ctx, mid + 222, y + 47, 8, LIGHT.gold);

  const figure = formatPKR(input.zakat);
  let size = 80;
  ctx.font = `700 ${size}px ${SANS}`;
  while (ctx.measureText(figure).width > R - L - 80 && size > 44) {
    size -= 4;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  const figureW = ctx.measureText(figure).width;
  ctx.textAlign = "center";
  ctx.fillStyle = goldLeaf(ctx, mid - figureW / 2, y + 80, mid + figureW / 2, y + 150);
  ctx.fillText(figure, mid, y + 142);

  ctx.fillStyle = "rgba(242,231,212,0.85)";
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(input.workings, mid, y + 190);
  ctx.textAlign = "left";

  y += panelH + (tight ? 28 : 34);

  if (input.ayah) {
    drawAyahClosing(ctx, y, input.note, input.ayah);
  } else {
    drawClosing(ctx, y, input.note);
    drawMarks(ctx, y + 158);
  }
  drawFooterBand(ctx);

  return toJpeg(canvas);
}

/**
 * One piece, as a picture.
 *
 * The photograph takes the top half, because the recipient is being shown a
 * thing before being told a number. Everything under it is the cream and gold
 * of the rate and estimate cards — lockup, name, weight, the price on a green
 * panel in gold leaf, and the same footer band — so the three cards arrive in
 * a chat as one shop rather than three.
 */
export async function renderProductCard(product: ProductDetail, listedPkr: number): Promise<Blob> {
  const [, lockup] = await Promise.all([ensureFonts(), loadImage(brandLockup).catch(() => null)]);
  const { canvas, ctx } = newCanvas();
  const mid = CARD_W / 2;

  // Cream, warming towards the foot, as the other light cards.
  const ground = ctx.createLinearGradient(0, 0, 0, CARD_H);
  ground.addColorStop(0, LIGHT.ivory);
  ground.addColorStop(0.6, LIGHT.cream);
  ground.addColorStop(1, LIGHT.champagne);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  /*
   * The photograph, whole, and a gold rule where it ends.
   *
   * Whole because the piece is the point: see drawContain, which fits the
   * photograph inside this band rather than filling it. Cut straight rather
   * than faded, because on a cream ground a scrim would read as a smudge,
   * where a line of gold reads as the edge of a frame.
   */
  ctx.font = `400 60px ${DISPLAY}`;
  const nameLines = wrap(ctx, product.name, CARD_W - 220).slice(0, 2);
  // A name that wraps takes a line off the photograph rather than pushing the
  // tagline under the footer band.
  const photoH = nameLines.length > 1 ? 600 : 690;
  const first = product.images[0];
  let drew = false;

  if (first) {
    try {
      const img = await loadImage(first);
      drawContain(ctx, img, 0, 0, CARD_W, photoH);
      drew = true;
    } catch {
      // A photograph that will not load is not a reason to withhold the card.
      drew = false;
    }
  }

  if (!drew) {
    ctx.fillStyle = LIGHT.green;
    ctx.fillRect(0, 0, CARD_W, photoH);
  }

  ctx.fillStyle = goldLeaf(ctx, 0, photoH, CARD_W, photoH + 6);
  ctx.fillRect(0, photoH - 6, CARD_W, 6);

  // Karat, on a gold pill the way the storefront cards carry it.
  ctx.font = `600 24px ${SANS}`;
  const karatW = trackedWidth(ctx, product.karat, 3) + 56;
  ctx.fillStyle = goldLeaf(ctx, 44, 44, 44 + karatW, 96);
  roundedRect(ctx, 44, 44, karatW, 52, 26);
  ctx.fill();
  ctx.fillStyle = LIGHT.greenDeep;
  tracked(ctx, product.karat, 44 + karatW / 2, 78, 3, "center");

  // The lockup, small, between the photograph and the name.
  let y = photoH + 30;
  if (lockup) {
    const lockupH = 112;
    const lockupW = (lockup.width / lockup.height) * lockupH;
    ctx.drawImage(lockup, mid - lockupW / 2, y, lockupW, lockupH);
    y += lockupH + 30;
  } else {
    y += 24;
  }

  ctx.textAlign = "center";
  ctx.fillStyle = LIGHT.green;
  ctx.font = `400 ${nameLines.length > 1 ? 52 : 60}px ${DISPLAY}`;

  nameLines.forEach((line, i) => ctx.fillText(line, mid, y + i * 62));
  y += (nameLines.length - 1) * 62;

  const spec = [formatGrams(listedWeightG(product)), product.stones].filter(Boolean).join(" · ");
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 26px ${SANS}`;
  ctx.fillText(spec, mid, y + 50);

  // The price, on green in gold leaf, as the estimate card sets its figure.
  const panelL = 96;
  const panelR = CARD_W - 96;
  const panelY = y + 88;
  const panelH = 168;

  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, panelL, panelY, panelR - panelL, panelH, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, panelL, panelY, panelR, panelY + panelH);
  ctx.lineWidth = 3;
  roundedRect(ctx, panelL, panelY, panelR - panelL, panelH, 18);
  ctx.stroke();

  const onSale = Boolean(product.salePricePkr && product.salePricePkr < product.pricePkr);

  ctx.fillStyle = "rgba(242,231,212,0.9)";
  ctx.font = `600 20px ${SANS}`;
  tracked(ctx, onSale ? "SALE PRICE" : "PRICE TODAY", mid, panelY + 50, 6, "center");

  const figure = formatPKR(listedPkr);
  let size = 72;
  ctx.font = `700 ${size}px ${SANS}`;
  while (ctx.measureText(figure).width > panelR - panelL - 80 && size > 40) {
    size -= 4;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  const figureW = ctx.measureText(figure).width;
  ctx.textAlign = "center";
  ctx.fillStyle = goldLeaf(ctx, mid - figureW / 2, panelY + 70, mid + figureW / 2, panelY + 134);
  ctx.fillText(figure, mid, panelY + (onSale ? 120 : 128));

  if (onSale) {
    const was = formatPKR(product.pricePkr);
    ctx.fillStyle = "rgba(242,231,212,0.7)";
    ctx.font = `400 24px ${SANS}`;
    ctx.fillText(was, mid, panelY + 156);

    const w = ctx.measureText(was).width;
    ctx.fillRect(mid - w / 2, panelY + 148, w, 1);
  }

  // Priced against the day, which is the shop's whole argument.
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 22px ${SANS}`;
  ctx.fillText(
    "Priced against today's gold rate · Weighed in front of you",
    mid,
    panelY + panelH + 42,
  );

  ctx.fillStyle = LIGHT.bronze;
  ctx.font = `400 italic 34px ${DISPLAY}`;
  ctx.fillText(SITE.tagline, mid, panelY + panelH + 92);
  ctx.textAlign = "left";

  drawFooterBand(ctx);
  return toJpeg(canvas);
}

/** A customer's own hisaab, ready to draw. */
export type StatementCardInput = {
  /** The customer's name. Their mobile number is deliberately not on the card. */
  name: string;
  /** Newest first, as fetchMyLedger returns it and as both screens hold it. */
  entries: ReadonlyArray<LedgerEntry>;
  at?: Date;
};

/*
 * The statement is the one card that is not a fixed picture: it is as tall as
 * the book it is drawn from. These are the pieces its height is made of, and
 * statementCardHeight adds them up - so the ground, the curve and the footer
 * band are drawn to the same number the rows were laid out against.
 */
const STATEMENT_TOP = 534; // Where every light card's content starts, under the pill.
const STATEMENT_PART_H = 118; // One of the balance panel's three equal parts.
const STATEMENT_PART_GAP = 14; // Between two of them.
const STATEMENT_PANEL_PAD = 28; // Over the first part, and under the last line.
const STATEMENT_TOTALS_H = 66; // The gold rule and the Liya/Diya line under the parts.
const STATEMENT_HEAD_H = 40; // The table's column heads.
const STATEMENT_ROW_H = 52;
const STATEMENT_EMPTY_H = 76; // "Abhi koi entry nahi", in place of a table.
/*
 * The foot: the gold rule and note 24 below the last row, the tagline under
 * that, the three marks at +182, and the band. The marks reach +206 and the
 * band's curve rises 120 above the card's bottom edge, so anything under 336
 * draws the band through them.
 */
const STATEMENT_FOOT = 344;

/**
 * How tall the balance panel comes out: three equal parts, and the two
 * totals under them on a book that has any entries.
 *
 * Three whatever the book holds. The panel says the same three things the
 * customer's own screen says - rupees, sona, chandi - and a part that
 * disappears when it is nothing is a figure the customer has to open the app
 * to be sure of.
 */
function statementPanelHeight(entries: ReadonlyArray<LedgerEntry>): number {
  const parts = 3 * STATEMENT_PART_H + 2 * STATEMENT_PART_GAP;
  return STATEMENT_PANEL_PAD * 2 + parts + (entries.length > 0 ? STATEMENT_TOTALS_H : 0);
}

/**
 * What a rupee balance means, in a line short enough to sit under the figure.
 *
 * The screens' own words, except the unreadable case: they say "Hisaab nahi
 * parha ja saka - dukaan se raabta karein", and in a part this size the
 * second half is the half worth the room.
 */
const STANDING_WORDS: Record<BalanceStanding, string> = {
  owes: "Aap ke zimme",
  credit: "Dukaan ke paas",
  clear: "Hisaab barabar",
  unknown: "Dukaan se raabta karein",
};

/** The light a figure takes on the green, as the account card sets it:
 *  ivory, and a credit in the green that card gives money the shop holds -
 *  oklch(0.84 0.11 160), written in sRGB because a canvas has no tokens. */
const ON_GREEN = { ivory: "#FAF7F2", credit: "#87E1B2" } as const;

/** One of the balance panel's three equal parts, ready to draw. */
type BalancePart = {
  subject: PartSubject;
  /** "Baqaya", or "Sona dukaan ke paas". */
  label: string;
  figure: string;
  /** The one line under the figure: what the balance means, or the tola. */
  sub: string;
  /** Gold's own figure is set in gold leaf; the other two in a flat colour. */
  leaf: boolean;
  colour: string;
};

/**
 * The balance panel's three parts, in the order the account screens put them.
 *
 * Money leads whenever any is owed either way; when the rupees are square and
 * metal is held, the metal does. accountParts decides that, and the words are
 * the screens' own, so a statement cannot order or name its figures
 * differently from the page it was shared from.
 */
function balanceParts(entries: ReadonlyArray<LedgerEntry>): ReadonlyArray<BalancePart> {
  const balance = balanceOf(entries);
  const standing = standingOf(balance);
  /* Sona and chandi, each its own total. Never added together. */
  const metals = (["gold", "silver"] as const).map((metal) => {
    const grams = balanceOfMetal(entries, metal);
    return { metal, grams, standing: metalStandingOf(grams, metal) };
  });

  return accountParts(accountHeadline(balance, metals)).map((part): BalancePart => {
    if (part === "money") {
      return {
        subject: "cash",
        label: standing === "credit" ? "Aap ka jama" : "Baqaya",
        figure: formatLedgerPKR(balance),
        sub: STANDING_WORDS[standing],
        leaf: false,
        colour: standing === "credit" ? ON_GREEN.credit : ON_GREEN.ivory,
      };
    }

    const held = metals.find((m) => m.metal === part);
    const grams = held?.grams ?? 0;
    const word = METAL_WORDS[part].urdu;

    return {
      subject: part,
      label:
        held?.standing === "held"
          ? `${word} dukaan ke paas`
          : held?.standing === "over"
            ? `${word} zyada nikla`
            : word,
      figure: formatLedgerGrams(grams),
      sub: formatTola(grams),
      leaf: part === "gold",
      colour: ON_GREEN.ivory,
    };
  });
}

/** How many entries this statement will draw. */
function statementRows(entries: ReadonlyArray<LedgerEntry>): number {
  return Math.min(entries.length, STATEMENT_ENTRIES);
}

/**
 * How tall this customer's statement comes out.
 *
 * Exported because it is arithmetic rather than drawing, and arithmetic can be
 * tested without a canvas.
 */
export function statementCardHeight(entries: ReadonlyArray<LedgerEntry>): number {
  const rows = statementRows(entries);
  const table = rows === 0 ? STATEMENT_EMPTY_H : STATEMENT_HEAD_H + rows * STATEMENT_ROW_H;

  /* The card grows to fit rather than scrolling, so every piece of it has to
   * be counted before a single pixel is drawn. */
  return STATEMENT_TOP + statementPanelHeight(entries) + 28 + table + STATEMENT_FOOT;
}

/** Cuts a line of text to fit, with an ellipsis, in whatever font is set. */
function ellipsise(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;

  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}\u2026`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}\u2026`;
}

/** One line of the ledger: the date, what it was, and the figure. */
function statementRow(
  ctx: CanvasRenderingContext2D,
  y: number,
  entry: LedgerEntry,
  zebra: boolean,
): void {
  const { L, R } = COLUMN;
  const h = STATEMENT_ROW_H;

  if (zebra) {
    ctx.fillStyle = "rgba(255,253,250,0.72)";
    ctx.fillRect(L, y, R - L, h);
  }

  ctx.fillStyle = "rgba(201,162,75,0.2)";
  ctx.fillRect(L, y + h - 1, R - L, 1);

  const metal = isMetalKind(entry.kind);
  const weight = entry.weight_g === null ? null : Number(entry.weight_g);
  const hasWeight = weight !== null && Number.isFinite(weight) && weight > 0;

  /*
   * The figure is drawn first because the description is cut to what is left
   * after it, not the other way round. A long description is still readable
   * when it is trimmed; a trimmed figure is a different number.
   *
   * Gold is set in bronze, silver in the soft green, money in the deep green.
   * The units sit in one column and a reader scanning down it needs to see
   * which is which before reading either - and bronze is the only other colour
   * on this card with the contrast to carry a figure on cream.
   */
  const figure = metal
    ? `${entrySign(entry)} ${formatLedgerGrams(hasWeight ? weight : 0)}`
    : `${entrySign(entry)} ${formatLedgerPKR(Number(entry.amount_pkr))}`;

  ctx.font = `600 27px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillStyle = metal ? (isGoldKind(entry.kind) ? LIGHT.bronze : LIGHT.greenSoft) : LIGHT.green;
  ctx.fillText(figure, R - 20, y + 34);
  const figureW = ctx.measureText(figure).width;

  ctx.textAlign = "left";
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 21px ${SANS}`;
  ctx.fillText(ledgerDay(entry.happened_on), L + 20, y + 33);

  // What the entry was, and under it the metal if the shop recorded any.
  const detail = [
    entry.gold_category,
    entry.purity,
    metal ? null : hasWeight ? formatLedgerGrams(weight) : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" \u00b7 ");

  const what = statementWhat(entry, LEDGER_KIND_INFO[entry.kind].urdu);
  const textX = L + 150;
  const textMax = R - 20 - figureW - 28 - textX;

  ctx.fillStyle = LIGHT.green;
  ctx.font = `400 25px ${SANS}`;
  ctx.fillText(ellipsise(ctx, what, textMax), textX, detail ? y + 26 : y + 33);

  if (detail) {
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `400 19px ${SANS}`;
    ctx.fillText(ellipsise(ctx, detail, textMax), textX, y + 46);
  }
}

/**
 * One of the balance panel's three equal parts, on the green.
 *
 * The account screen's row, drawn: the picture on a cream disc, the tracked
 * label, the figure, and one line under it. Equal boxes on purpose - the
 * whole point of the three is that none of them is a conversion of another,
 * and a part drawn larger than its neighbours claims to be the real total.
 */
function drawBalancePart(
  ctx: CanvasRenderingContext2D,
  y: number,
  part: BalancePart,
  icon: HTMLImageElement | undefined,
): void {
  const { L, R } = COLUMN;
  const h = STATEMENT_PART_H;

  /* A box lifted off the green rather than cut into it, which is the account
   * card's white-on-white-at-six-percent in paint. */
  ctx.fillStyle = "rgba(255,253,250,0.07)";
  roundedRect(ctx, L, y, R - L, h, 16);
  ctx.fill();

  ctx.strokeStyle = "rgba(242,231,212,0.18)";
  ctx.lineWidth = 1.2;
  roundedRect(ctx, L, y, R - L, h, 16);
  ctx.stroke();

  const cy = y + h / 2;
  medallion(ctx, L + 58, cy, 35);

  if (icon) {
    const box = 46;
    const fit = Math.min(box / icon.width, box / icon.height);
    ctx.drawImage(
      icon,
      L + 58 - (icon.width * fit) / 2,
      cy - (icon.height * fit) / 2,
      icon.width * fit,
      icon.height * fit,
    );
  } else {
    ornament(ctx, L + 58, cy, 16, LIGHT.gold);
  }

  const x = L + 116;

  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(242,231,212,0.72)";
  ctx.font = `600 19px ${SANS}`;
  tracked(ctx, part.label.toUpperCase(), x, y + 34, 3);

  /* Fitted to the box rather than allowed to run over the photograph: a
   * ten-lakh balance and a three-decimal weight both have to sit here. */
  let size = 46;
  ctx.font = `700 ${size}px ${SANS}`;
  while (ctx.measureText(part.figure).width > R - 30 - x && size > 28) {
    size -= 2;
    ctx.font = `700 ${size}px ${SANS}`;
  }

  const w = ctx.measureText(part.figure).width;
  ctx.fillStyle = part.leaf ? goldLeaf(ctx, x, y + 52, x + w, y + 88) : part.colour;
  ctx.fillText(part.figure, x, y + 80);

  ctx.fillStyle = "rgba(242,231,212,0.72)";
  ctx.font = `400 21px ${SANS}`;
  ctx.fillText(part.sub, x, y + 106);
}

/**
 * A customer's hisaab, as a picture.
 *
 * The same cream, gold and green as the rate and estimate cards, so a
 * statement arrives from the shop the customer already recognises. The green
 * panel is the account screen's balance card: three equal parts - rupees,
 * sona, chandi - each its own figure, because none of the three is a
 * conversion of another and the customer is reading the picture against those
 * same three figures in the app. Then the entries, newest first.
 *
 * Every figure comes from the same functions the screens and the WhatsApp
 * statement use - balanceOf, ledgerTotals, balanceOfMetal, entrySign - so a
 * picture cannot say one thing while the account page says another.
 *
 * The customer's name is on it and their mobile number is not, for the reason
 * statementShareMessage gives: a statement forwarded into the wrong chat
 * should be figures rather than figures attached to a reachable person.
 */
async function drawStatement(input: StatementCardInput): Promise<HTMLCanvasElement> {
  const at = input.at ?? new Date();
  const entries = input.entries;

  const [, icons, lockup] = await Promise.all([
    ensureFonts(),
    loadLedgerIcons(),
    loadImage(brandLockup).catch(() => null),
  ]);

  const h = statementCardHeight(entries);
  /*
   * A tall card is drawn at less than 2x, so that no statement ever asks a
   * phone for a bigger canvas than the rate card already does.
   *
   * The rest of the family is 1080x1350 at 2x, which is 5.8 million pixels; a
   * fifteen-entry statement at the same 2x would be half again as many, and
   * the one canvas that failed on a low-end device failed by running out of
   * memory rather than by drawing wrong. The figures on this card are set
   * large - 27px in a 1080-wide frame - so the lost resolution costs nothing a
   * reader would notice, and WhatsApp re-encodes anything over about 1600px
   * wide in any case.
   */
  const scale = SCALE * Math.min(1, Math.sqrt(CARD_H / h));
  const { canvas, ctx } = newCanvas(h, scale);
  const { L, R, mid } = COLUMN;

  await drawLightGround(ctx, h);
  drawLockup(ctx, lockup);

  const bandY = 318;
  const bandH = 128;
  // The name is the subtitle: this card is addressed to one person.
  ctx.font = `500 26px ${SANS}`;
  const who = ellipsise(ctx, input.name.toUpperCase(), 540);
  drawTitleBand(ctx, bandY, bandH, ["", "Hisaab", " Statement"], who);

  drawPill(ctx, bandY + bandH + 14, `${dayName(pktDay(at))} \u00b7 ${pktTime(at)}`);

  const totals = ledgerTotals(entries);
  const parts = balanceParts(entries);
  const panelH = statementPanelHeight(entries);

  let y = STATEMENT_TOP;

  // The balance, on green: the three parts, in the account screen's order.
  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, L, y, R, y + panelH);
  ctx.lineWidth = 3;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.stroke();

  let partY = y + STATEMENT_PANEL_PAD;
  for (const part of parts) {
    drawBalancePart(ctx, partY, part, icons[part.subject]);
    partY += STATEMENT_PART_H + STATEMENT_PART_GAP;
  }

  // The two totals the whole book adds up to, said once - and not at all on
  // an empty book, where two zeroes under three of them say nothing.
  if (entries.length > 0) {
    const ruleY = partY - STATEMENT_PART_GAP + 18;

    const sep = ctx.createLinearGradient(L + 80, 0, R - 80, 0);
    sep.addColorStop(0, "rgba(201,162,75,0)");
    sep.addColorStop(0.5, "rgba(201,162,75,0.65)");
    sep.addColorStop(1, "rgba(201,162,75,0)");
    ctx.fillStyle = sep;
    ctx.fillRect(L + 80, ruleY, R - L - 160, 1.5);

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242,231,212,0.85)";
    ctx.font = `400 23px ${SANS}`;
    ctx.fillText(
      `Liya ${formatLedgerPKR(totals.owedAdded)}  ·  Diya ${formatLedgerPKR(totals.owedCleared)}`,
      mid,
      ruleY + 36,
    );
    ctx.textAlign = "left";
  }

  y += panelH + 28;

  const shown = entries.slice(0, statementRows(entries));

  if (shown.length === 0) {
    ctx.textAlign = "center";
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `400 26px ${SANS}`;
    ctx.fillText("Abhi koi entry nahi.", mid, y + 46);
    ctx.textAlign = "left";
    y += STATEMENT_EMPTY_H;
  } else {
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `600 18px ${SANS}`;
    tracked(ctx, "TAREEKH", L + 20, y + 24, 2);
    tracked(ctx, "TAFSEEL", L + 150, y + 24, 2);
    /*
     * Placed by its measured width, not by ctx.textAlign: tracked() sets the
     * alignment itself, so a right-aligned heading handed to it is drawn from
     * the right edge leftwards - which put RAQAM out over the photograph.
     */
    tracked(ctx, "RAQAM", R - 20 - trackedWidth(ctx, "RAQAM", 2), y + 24, 2);

    ctx.fillStyle = goldLeaf(ctx, L, y + 34, R, y + 36);
    ctx.fillRect(L, y + 34, R - L, 2);
    y += STATEMENT_HEAD_H;

    shown.forEach((entry, i) => {
      statementRow(ctx, y + i * STATEMENT_ROW_H, entry, i % 2 === 1);
    });
    y += shown.length * STATEMENT_ROW_H;
  }

  const rest = entries.length - shown.length;
  drawClosing(
    ctx,
    y + 24,
    rest > 0
      ? `Nayi ${shown.length} entries \u00b7 aur ${rest} purani app aur website par`
      : "Dukaan ke record se \u00b7 poora hisaab app aur website par",
  );
  drawMarks(ctx, y + 182);
  drawFooterBand(ctx, h);

  return canvas;
}

/** The statement as a picture, for WhatsApp. */
export async function renderStatementCard(input: StatementCardInput): Promise<Blob> {
  return toJpeg(await drawStatement(input));
}

/**
 * The same statement as a one-page PDF.
 *
 * The picture goes into the page undecoded, so this is the JPG in a document
 * rather than a second rendering of the same figures. A customer who asks for
 * "PDF main" gets a file that opens the same everywhere and prints on A4; the
 * one who asks for a picture gets the picture. Neither can disagree with the
 * other or with the account page, because all three are drawn by the function
 * above from the ledger's own arithmetic.
 */
export async function renderStatementPdf(input: StatementCardInput): Promise<Blob> {
  const canvas = await drawStatement(input);
  const jpeg = new Uint8Array(await (await toJpeg(canvas)).arrayBuffer());

  const pdf = pdfFromJpeg({
    jpeg,
    width: canvas.width,
    height: canvas.height,
    title: `Hisaab \u2014 ${input.name}`,
    ...(input.at ? { at: input.at } : {}),
  });

  return new Blob([pdf], { type: "application/pdf" });
}

// ---------------------------------------------------------------------------
// My Gold Portfolio
// ---------------------------------------------------------------------------

export type PortfolioCardInput = {
  /** The whole book, in any order. */
  entries: ReadonlyArray<PortfolioEntry>;
  /** The board it is valued at; undefined when none was published. */
  board: RateSnapshot | undefined;
  at?: Date;
};

const PORTFOLIO_PURITY_HEAD_H = 40;
const PORTFOLIO_PURITY_H = 50; // One held purity's line.

/** The purities still held, which is how many lines the middle block has. */
function heldPurities(entries: ReadonlyArray<PortfolioEntry>): number {
  return holdings(entries).filter((h) => Number.isFinite(h.grams) && h.grams > 0.0005).length;
}

/**
 * How tall a portfolio statement comes out: the ledger statement's pieces,
 * with the purities held between the panel and the entries.
 *
 * Exported for the reason statementCardHeight is: arithmetic is testable
 * without a canvas, and the card is laid out against this number.
 */
export function portfolioCardHeight(entries: ReadonlyArray<PortfolioEntry>): number {
  const rows = Math.min(entries.length, STATEMENT_ENTRIES);
  const table = rows === 0 ? STATEMENT_EMPTY_H : STATEMENT_HEAD_H + rows * STATEMENT_ROW_H;
  const held = heldPurities(entries);
  const purities = held === 0 ? 0 : PORTFOLIO_PURITY_HEAD_H + held * PORTFOLIO_PURITY_H + 28;
  const panel =
    STATEMENT_PANEL_PAD * 2 +
    3 * STATEMENT_PART_H +
    2 * STATEMENT_PART_GAP +
    (entries.length > 0 ? STATEMENT_TOTALS_H : 0);

  return STATEMENT_TOP + panel + 28 + purities + table + STATEMENT_FOOT;
}

/** A rupee figure with its sign, for a gain or a loss. */
function signedPKR(amount: number): string {
  const sign = amount > 0 ? "+ " : amount < 0 ? "\u2212 " : "";
  return `${sign}${formatLedgerPKR(amount)}`;
}

/** One entry of the book: the date, what it was, and what changed hands. */
function portfolioRow(
  ctx: CanvasRenderingContext2D,
  y: number,
  entry: PortfolioEntry,
  zebra: boolean,
): void {
  const { L, R } = COLUMN;
  const h = STATEMENT_ROW_H;

  if (zebra) {
    ctx.fillStyle = "rgba(255,253,250,0.72)";
    ctx.fillRect(L, y, R - L, h);
  }
  ctx.fillStyle = "rgba(201,162,75,0.2)";
  ctx.fillRect(L, y + h - 1, R - L, 1);

  const sale = entry.kind === "sale";
  /* What changed hands: everything a purchase cost, making charges included,
   * or what a sale brought in. The dashboard's recent list says the same. */
  const figure = formatLedgerPKR(Number(sale ? entry.amount_paid_pkr : entry.total_cost_pkr));

  ctx.font = `600 27px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillStyle = sale ? LIGHT.bronze : LIGHT.green;
  ctx.fillText(figure, R - 20, y + 34);
  const figureW = ctx.measureText(figure).width;

  ctx.textAlign = "left";
  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 21px ${SANS}`;
  ctx.fillText(ledgerDay(entry.happened_on), L + 20, y + 33);

  const what = [sale ? "Becha" : "Khareeda", entry.counterparty?.trim() || null]
    .filter((part): part is string => Boolean(part))
    .join(" \u00b7 ");
  const detail = `${entry.purity} \u00b7 ${formatLedgerGrams(Number(entry.weight_g))}`;

  const textX = L + 150;
  const textMax = R - 20 - figureW - 28 - textX;

  ctx.fillStyle = LIGHT.green;
  ctx.font = `400 25px ${SANS}`;
  ctx.fillText(ellipsise(ctx, what, textMax), textX, y + 26);

  ctx.fillStyle = LIGHT.greenSoft;
  ctx.font = `400 19px ${SANS}`;
  ctx.fillText(ellipsise(ctx, detail, textMax), textX, y + 46);
}

/**
 * A portfolio, as a picture: the ledger statement's cream, gold and green,
 * so it reads as the shop's paper.
 *
 * The panel says what the dashboard says, from the same summarise(): the
 * value at today's board, the gold held, and what it cost -- three figures,
 * none of them a conversion of another. A value that could not be worked out
 * is a dash with the reason under it, never a total that quietly leaves a
 * purity out. Then the purities held, then the entries, newest first.
 *
 * Nothing on it says who it belongs to. The ledger card carries a name the
 * shop typed; a portfolio has only a phone number, and a statement forwarded
 * into the wrong chat should be figures and nothing to reach a person by.
 */
async function drawPortfolio(input: PortfolioCardInput): Promise<HTMLCanvasElement> {
  const at = input.at ?? new Date();
  const entries = input.entries;
  const summary = summarise(entries, input.board);

  const [, icons, lockup] = await Promise.all([
    ensureFonts(),
    loadLedgerIcons(),
    loadImage(brandLockup).catch(() => null),
  ]);

  const h = portfolioCardHeight(entries);
  const scale = SCALE * Math.min(1, Math.sqrt(CARD_H / h));
  const { canvas, ctx } = newCanvas(h, scale);
  const { L, R, mid } = COLUMN;

  await drawLightGround(ctx, h);
  drawLockup(ctx, lockup);

  const bandY = 318;
  const bandH = 128;
  drawTitleBand(ctx, bandY, bandH, ["Mera ", "Sona", ""], "PORTFOLIO");
  drawPill(ctx, bandY + bandH + 14, `${dayName(pktDay(at))} \u00b7 ${pktTime(at)}`);

  /* The value's line under it says what it was valued at, or why it was not. */
  const valueSub = !input.board
    ? "Board nahi mila"
    : summary.unpriced.length > 0
      ? `${summary.unpriced.join(", ")} ka rate nahi`
      : `Board ${formatRateDate(input.board.date ?? "")}${summary.estimated.length > 0 ? " \u00b7 andaza" : ""}`;

  const parts: BalancePart[] = [
    {
      subject: "gold",
      label: "Aaj ki maaliyat",
      figure:
        summary.marketValuePkr === null
          ? "\u2014"
          : `${summary.estimated.length > 0 ? "\u2248 " : ""}${formatLedgerPKR(summary.marketValuePkr)}`,
      sub: valueSub,
      leaf: true,
      colour: ON_GREEN.ivory,
    },
    {
      subject: "gold",
      label: "Mojood sona",
      figure: formatLedgerGrams(summary.grams),
      sub: formatTola(summary.grams),
      leaf: false,
      colour: ON_GREEN.ivory,
    },
    {
      subject: "cash",
      label: "Kul laagat",
      figure: formatLedgerPKR(summary.costBasisPkr),
      sub:
        summary.unrealisedPkr === null
          ? "Making aur doosre kharche shamil"
          : `Ghair wasool ${signedPKR(summary.unrealisedPkr)}`,
      leaf: false,
      colour: ON_GREEN.ivory,
    },
  ];

  const panelH =
    STATEMENT_PANEL_PAD * 2 +
    3 * STATEMENT_PART_H +
    2 * STATEMENT_PART_GAP +
    (entries.length > 0 ? STATEMENT_TOTALS_H : 0);

  let y = STATEMENT_TOP;

  ctx.save();
  ctx.shadowColor = "rgba(11,61,46,0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = LIGHT.green;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = goldLeaf(ctx, L, y, R, y + panelH);
  ctx.lineWidth = 3;
  roundedRect(ctx, L, y, R - L, panelH, 18);
  ctx.stroke();

  let partY = y + STATEMENT_PANEL_PAD;
  for (const part of parts) {
    drawBalancePart(ctx, partY, part, icons[part.subject]);
    partY += STATEMENT_PART_H + STATEMENT_PART_GAP;
  }

  // Banked from sales, said once and kept apart from the unsold gold's figure.
  if (entries.length > 0) {
    const ruleY = partY - STATEMENT_PART_GAP + 18;
    const sep = ctx.createLinearGradient(L + 80, 0, R - 80, 0);
    sep.addColorStop(0, "rgba(201,162,75,0)");
    sep.addColorStop(0.5, "rgba(201,162,75,0.65)");
    sep.addColorStop(1, "rgba(201,162,75,0)");
    ctx.fillStyle = sep;
    ctx.fillRect(L + 80, ruleY, R - L - 160, 1.5);

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242,231,212,0.85)";
    ctx.font = `400 23px ${SANS}`;
    ctx.fillText(`Bech kar wasool ${signedPKR(summary.realisedPkr)}`, mid, ruleY + 36);
    ctx.textAlign = "left";
  }

  y += panelH + 28;

  const held = summary.holdings.filter((p) => Number.isFinite(p.grams) && p.grams > 0.0005);
  if (held.length > 0) {
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `600 18px ${SANS}`;
    tracked(ctx, "QIRAAT", L + 20, y + 24, 2);
    tracked(ctx, "WAZAN", L + 150, y + 24, 2);
    tracked(ctx, "MAALIYAT", R - 20 - trackedWidth(ctx, "MAALIYAT", 2), y + 24, 2);
    ctx.fillStyle = goldLeaf(ctx, L, y + 34, R, y + 36);
    ctx.fillRect(L, y + 34, R - L, 2);
    y += PORTFOLIO_PURITY_HEAD_H;

    held.forEach((pool, i) => {
      const rowY = y + i * PORTFOLIO_PURITY_H;
      if (i % 2 === 1) {
        ctx.fillStyle = "rgba(255,253,250,0.72)";
        ctx.fillRect(L, rowY, R - L, PORTFOLIO_PURITY_H);
      }
      ctx.fillStyle = "rgba(201,162,75,0.2)";
      ctx.fillRect(L, rowY + PORTFOLIO_PURITY_H - 1, R - L, 1);

      const value =
        pool.marketValuePkr === null
          ? "\u2014"
          : `${pool.estimated ? "\u2248 " : ""}${formatLedgerPKR(pool.marketValuePkr)}`;

      ctx.textAlign = "right";
      ctx.font = `600 26px ${SANS}`;
      ctx.fillStyle = LIGHT.bronze;
      ctx.fillText(value, R - 20, rowY + 33);

      ctx.textAlign = "left";
      ctx.font = `600 24px ${SANS}`;
      ctx.fillStyle = LIGHT.green;
      ctx.fillText(pool.purity, L + 20, rowY + 33);

      ctx.font = `400 22px ${SANS}`;
      ctx.fillStyle = LIGHT.greenSoft;
      ctx.fillText(
        `${formatLedgerGrams(pool.grams)} \u00b7 ${formatTola(pool.grams)}`,
        L + 150,
        rowY + 33,
      );
    });
    y += held.length * PORTFOLIO_PURITY_H + 28;
  }

  const newestFirst = sortEntries(entries).reverse();
  const shown = newestFirst.slice(0, STATEMENT_ENTRIES);

  if (shown.length === 0) {
    ctx.textAlign = "center";
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `400 26px ${SANS}`;
    ctx.fillText("Abhi koi entry nahi.", mid, y + 46);
    ctx.textAlign = "left";
    y += STATEMENT_EMPTY_H;
  } else {
    ctx.fillStyle = LIGHT.greenSoft;
    ctx.font = `600 18px ${SANS}`;
    tracked(ctx, "TAREEKH", L + 20, y + 24, 2);
    tracked(ctx, "TAFSEEL", L + 150, y + 24, 2);
    tracked(ctx, "RAQAM", R - 20 - trackedWidth(ctx, "RAQAM", 2), y + 24, 2);
    ctx.fillStyle = goldLeaf(ctx, L, y + 34, R, y + 36);
    ctx.fillRect(L, y + 34, R - L, 2);
    y += STATEMENT_HEAD_H;

    shown.forEach((entry, i) => {
      portfolioRow(ctx, y + i * STATEMENT_ROW_H, entry, i % 2 === 1);
    });
    y += shown.length * STATEMENT_ROW_H;
  }

  const rest = entries.length - shown.length;
  drawClosing(
    ctx,
    y + 24,
    rest > 0
      ? `Nayi ${shown.length} entries \u00b7 aur ${rest} purani app mein`
      : "Aap ke apne record se \u00b7 aaj ke board par",
  );
  drawMarks(ctx, y + 182);
  drawFooterBand(ctx, h);

  return canvas;
}

/** The portfolio as a picture. */
export async function renderPortfolioCard(input: PortfolioCardInput): Promise<Blob> {
  return toJpeg(await drawPortfolio(input));
}

/** The same picture inside a one-page PDF, as renderStatementPdf does it. */
export async function renderPortfolioPdf(input: PortfolioCardInput): Promise<Blob> {
  const canvas = await drawPortfolio(input);
  const jpeg = new Uint8Array(await (await toJpeg(canvas)).arrayBuffer());

  const pdf = pdfFromJpeg({
    jpeg,
    width: canvas.width,
    height: canvas.height,
    title: "Mera Sona \u2014 Portfolio",
    ...(input.at ? { at: input.at } : {}),
  });

  return new Blob([pdf], { type: "application/pdf" });
}
