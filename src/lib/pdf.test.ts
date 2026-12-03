import { describe, expect, it } from "vitest";

import { A4, fitOnPage, pdfFromJpeg } from "@/lib/pdf";

/*
 * Not a real JPEG: these tests are about the page built around it. The bytes
 * include a newline and a ">" on purpose, because a writer that treated the
 * stream as text rather than as bytes would corrupt exactly those.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x0a, 0x3e, 0x28, 0x5c, 0x00, 0xff, 0xd9]);

const AT = new Date("2026-12-03T09:40:00Z"); // 2:40 PM in Pakistan.

function page(over: Partial<Parameters<typeof pdfFromJpeg>[0]> = {}) {
  return pdfFromJpeg({ jpeg: JPEG, width: 1080, height: 1914, title: "Hisaab", at: AT, ...over });
}

/** The file as a string, for looking at its syntax. Binary reads as latin-1. */
function asLatin1(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += String.fromCharCode(byte);
  return out;
}

describe("pdfFromJpeg", () => {
  it("writes a PDF header and the binary marker that keeps it from being translated", () => {
    const pdf = page();
    expect(asLatin1(pdf.slice(0, 9))).toBe("%PDF-1.4\n");
    // Four bytes above 127, which is what marks the file as binary.
    expect(Array.from(pdf.slice(10, 14)).every((byte) => byte > 127)).toBe(true);
  });

  it("points startxref at the cross-reference table", () => {
    const text = asLatin1(page());
    const start = Number(/startxref\n(\d+)\n/.exec(text)?.[1]);
    expect(Number.isFinite(start)).toBe(true);
    expect(text.slice(start, start + 4)).toBe("xref");
  });

  it("names the exact byte every object starts at", () => {
    const text = asLatin1(page());
    const table = /xref\n0 7\n([\s\S]*?)trailer/.exec(text)?.[1] ?? "";
    const rows = table.trimEnd().split("\n");
    expect(rows).toHaveLength(7);

    // Row 0 is the head of the free list; 1..6 are the objects.
    rows.slice(1).forEach((row, i) => {
      const offset = Number(row.slice(0, 10));
      const head = `${i + 1} 0 obj`;
      expect(text.slice(offset, offset + head.length)).toBe(head);
    });
  });

  it("carries the picture's bytes through untouched", () => {
    const pdf = page();
    const text = asLatin1(pdf);
    const at = text.indexOf("stream\n", text.indexOf("/DCTDecode")) + "stream\n".length;
    expect(Array.from(pdf.slice(at, at + JPEG.length))).toEqual(Array.from(JPEG));
    // And the dictionary declares the length a reader will use to find the end.
    expect(text).toContain(`/Length ${JPEG.length} >>`);
  });

  it("declares the image's own pixel size, not the size on the page", () => {
    const text = asLatin1(page());
    expect(text).toContain("/Width 1080 /Height 1914");
  });

  it("places the picture inside the margins, centred, without stretching it", () => {
    const box = fitOnPage(1080, 1914);
    expect(box.w / box.h).toBeCloseTo(1080 / 1914, 5);
    expect(box.x).toBeCloseTo((A4.w - box.w) / 2, 5);
    expect(box.y).toBeCloseTo((A4.h - box.h) / 2, 5);
    expect(box.x).toBeGreaterThanOrEqual(27);
    expect(box.y).toBeGreaterThanOrEqual(27);
    expect(box.w).toBeLessThanOrEqual(A4.w);
    expect(box.h).toBeLessThanOrEqual(A4.h);
  });

  it("fills the width when the picture is wider than it is tall", () => {
    const wide = fitOnPage(2000, 500);
    expect(wide.w).toBeCloseTo(A4.w - 56, 5);
    expect(wide.h).toBeCloseTo((A4.w - 56) / 4, 5);
  });

  it("stamps the time in Pakistan, with Pakistan's offset", () => {
    expect(asLatin1(page())).toContain("D:20261203144000+05'00'");
  });

  it("escapes a title's parentheses and backslash rather than ending the string early", () => {
    // Built from a code point so this file needs no escaping of its own.
    const slash = String.fromCharCode(92);
    const text = asLatin1(page({ title: `Hisaab (Bilal) ${slash} 2026` }));
    expect(text).toContain(`/Title (Hisaab ${slash}(Bilal${slash}) ${slash}${slash} 2026)`);
  });

  it("writes a name that is not Latin as UTF-16, which every reader can read", () => {
    const text = asLatin1(page({ title: "Hisaab \u2014 Bilal" }));
    // FEFF is the byte-order mark; 2014 is the dash.
    expect(text).toContain("/Title <FEFF0048006900730061006100620020");
    expect(text).toContain("2014");
  });

  it("gives the page A4's own dimensions", () => {
    expect(asLatin1(page())).toContain("/MediaBox [0 0 595.28 841.89]");
  });
});
