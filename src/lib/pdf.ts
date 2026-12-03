/**
 * A one-page PDF around a JPEG, written by hand.
 *
 * The shop needs a statement it can hand over as a document as well as a
 * picture: a PDF opens the same on every phone, prints on A4 at the bank or
 * the lawyer's, and arrives as a file with a name rather than as an image in a
 * camera roll.
 *
 * There is no PDF library in this project and this does not add one. A page
 * whose whole content is one image is a short, fixed structure - six objects,
 * a cross-reference table, a trailer - and a JPEG goes into it as its own
 * bytes, undecoded, because /DCTDecode is a filter PDF readers already have.
 * The alternative was 300KB of jsPDF in the Android bundle to lay out a
 * picture this file already knows how to place.
 *
 * It also means the PDF and the JPG are the same statement. Nothing is
 * formatted twice, so the two cannot disagree.
 */

/** A4 portrait, in PDF points (72 to the inch). */
export const A4 = { w: 595.28, h: 841.89 } as const;

/** The white border around the statement on the page. */
const MARGIN = 28;

/**
 * Escapes a PDF text string.
 *
 * ASCII goes in parentheses with the three characters PDF treats as syntax
 * backslashed. Anything else goes in as a hex string of UTF-16 big-endian
 * code units behind a byte-order mark, which is the one encoding every reader
 * understands for a name that is not Latin.
 */
function pdfString(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) {
    // The three characters PDF reads as syntax inside a string, written as
    // code points so that this line says what it means: ( ) and a backslash.
    return `(${text.replace(/[()\u005c]/g, (ch) => `\u005c${ch}`)})`;
  }

  let hex = "FEFF";
  for (const unit of text) {
    const code = unit.codePointAt(0) ?? 0;
    if (code > 0xffff) {
      // Outside the basic plane: written as the surrogate pair PDF expects.
      const high = 0xd800 + ((code - 0x10000) >> 10);
      const low = 0xdc00 + ((code - 0x10000) & 0x3ff);
      hex += high.toString(16).padStart(4, "0") + low.toString(16).padStart(4, "0");
    } else {
      hex += code.toString(16).padStart(4, "0");
    }
  }
  return `<${hex.toUpperCase()}>`;
}

/**
 * A PDF date, in Pakistan.
 *
 * Pakistan has kept UTC+5 with no daylight saving since 2009, so the offset is
 * a constant rather than something to read off the clock.
 */
function pdfDate(at: Date): string {
  const pkt = new Date(at.getTime() + 5 * 60 * 60 * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${pkt.getUTCFullYear()}${two(pkt.getUTCMonth() + 1)}${two(pkt.getUTCDate())}` +
    `${two(pkt.getUTCHours())}${two(pkt.getUTCMinutes())}${two(pkt.getUTCSeconds())}`;
  return `D:${stamp}+05'00'`;
}

/** Where the picture sits on the page: contained, centred, aspect kept. */
export function fitOnPage(
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number } {
  const room = { w: A4.w - MARGIN * 2, h: A4.h - MARGIN * 2 };
  const scale = Math.min(room.w / width, room.h / height);
  const w = width * scale;
  const h = height * scale;

  return { x: (A4.w - w) / 2, y: (A4.h - h) / 2, w, h };
}

/** A fixed-point number, because PDF has no exponent notation. */
function num(value: number): string {
  return value.toFixed(2);
}

export type JpegPage = {
  /** The JPEG itself, as it came out of the canvas. */
  jpeg: Uint8Array;
  /** Its pixel size, which the image dictionary has to declare. */
  width: number;
  height: number;
  /** Shown in a reader's title bar and saved into the file's metadata. */
  title: string;
  at?: Date;
};

/**
 * One A4 page holding one JPEG.
 *
 * Built as a list of byte chunks so that every object's offset can be counted
 * as it is appended: the cross-reference table at the end has to name the
 * exact byte each object starts at, and a reader that finds a wrong offset
 * there refuses the file.
 */
/*
 * The return type names its buffer: a bare Uint8Array may be backed by a
 * SharedArrayBuffer as far as the compiler knows, and Blob will not take one.
 */
export function pdfFromJpeg(page: JpegPage): Uint8Array<ArrayBuffer> {
  const at = page.at ?? new Date();
  const box = fitOnPage(page.width, page.height);
  const encoder = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const put = (bytes: Uint8Array) => {
    chunks.push(bytes);
    length += bytes.length;
  };
  const text = (value: string) => put(encoder.encode(value));

  /** Starts an object, remembering the byte it begins at. */
  const object = (n: number, body: string) => {
    offsets[n] = length;
    text(`${n} 0 obj\n${body}\nendobj\n`);
  };

  text("%PDF-1.4\n");
  /*
   * Four bytes above 127, as the specification asks for: they tell anything
   * moving the file that it is binary and must not be newline-translated.
   */
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    3,
    "<< /Type /Page /Parent 2 0 R " +
      `/MediaBox [0 0 ${num(A4.w)} ${num(A4.h)}] ` +
      "/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>",
  );

  // The image: the JPEG's own bytes, with /DCTDecode saying what they are.
  offsets[4] = length;
  text(
    "4 0 obj\n<< /Type /XObject /Subtype /Image " +
      `/Width ${page.width} /Height ${page.height} ` +
      "/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode " +
      `/Length ${page.jpeg.length} >>\nstream\n`,
  );
  put(page.jpeg);
  text("\nendstream\nendobj\n");

  /*
   * The content stream places it. PDF's y runs up from the bottom left, and
   * `cm` scales the unit square the image is drawn into - so the matrix is the
   * box's width and height, then its lower-left corner.
   */
  const content = `q\n${num(box.w)} 0 0 ${num(box.h)} ${num(box.x)} ${num(box.y)} cm\n/Im0 Do\nQ\n`;
  object(5, `<< /Length ${content.length} >>\nstream\n${content}endstream`);

  object(
    6,
    `<< /Title ${pdfString(page.title)} /Producer ${pdfString("Al-Madina Jewellers")} ` +
      `/CreationDate ${pdfString(pdfDate(at))} >>`,
  );

  const xref = length;
  const count = 7; // Object 0 is the head of the free list and always there.
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n += 1) {
    table += `${String(offsets[n] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  text(table);
  text(`trailer\n<< /Size ${count} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(new ArrayBuffer(length));
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}
