import { inflate } from 'pako';

// Reads the phone number and email printed on a resume PDF, so she doesn't
// have to type them. Works on the PDF bytes directly (no PDF library): it
// unpacks the page streams and joins the text strings in them. Fine for PDFs
// made by LaTeX, Word or Google Docs with standard fonts; returns nothing for
// scanned or unusually encoded PDFs, and she can then type them in.

const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

function streams(pdf: string): string[] {
  const out: string[] = [];
  const rx = /(?<!end)stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(pdf))) {
    const start = m.index + m[0].length;
    const end = pdf.indexOf('endstream', start);
    if (end < 0) break;
    // Text lives in page content streams; skip images, fonts and anything huge.
    const dict = pdf.slice(Math.max(0, m.index - 400), m.index);
    const head = dict.slice(Math.max(dict.lastIndexOf(' obj'), 0));
    if (/\/Subtype\s*\/Image|\/FontFile|\/Length1|\/DCTDecode|\/JPXDecode/.test(head) || end - start > 2_000_000) {
      rx.lastIndex = end + 9;
      continue;
    }
    const raw = pdf.slice(start, end);
    try {
      const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0) & 0xff);
      out.push(latin1(inflate(bytes)));
    } catch {
      out.push(raw); // not compressed (or not Flate)
    }
    rx.lastIndex = end + 9; // past "endstream"
  }
  return out;
}

// Text drawn with Tj / TJ, with kerning numbers between pieces dropped.
function pageText(content: string): string {
  const parts: string[] = [];
  const str = /\(((?:\\.|[^\\)])*)\)/g;
  for (const [, arr] of content.matchAll(/\[((?:\\.|[^\]])*)\]\s*TJ/g)) {
    parts.push([...arr.matchAll(str)].map((x) => x[1]).join(''));
  }
  for (const [, t] of content.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) parts.push(t);
  return parts
    .join(' ')
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
}

const FAKE = /example\.(com|org)|your\.?email|name@|email@domain/i;

export function contactFromPdf(base64: string): { phone?: string; email?: string } {
  try {
    const pdf = latin1(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
    const decoded = streams(pdf);
    const text = decoded.map(pageText).join(' ');
    const everything = `${text} ${pdf} ${decoded.join(' ')}`;
    // Prefer the address printed on the page; fall back to a mailto: link.
    const emails = [
      ...(text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []),
      ...[...everything.matchAll(/mailto:([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g)].map((x) => x[1]),
    ].filter((e) => !FAKE.test(e));
    // Indian mobile numbers, with or without +91 and separators.
    const phone = text.match(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/)?.[0];
    return { email: emails[0], phone: phone?.trim() };
  } catch {
    return {};
  }
}
