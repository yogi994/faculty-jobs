// Web side of the things that differ between the app and the web version.
// Everything stays in this browser: resumes and the API key live in
// localStorage, and nothing is uploaded except the request to Claude.
import type Anthropic from '@anthropic-ai/sdk';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { jsPDF } from 'jspdf';
import { Job } from './config';
import { forgetGmailToken, gmailToken, googleEmail } from './google';

export const isWeb = true;
export const keyStoredWhere = 'only in this browser (local storage)';

const fileKey = (id: string) => `resume-file:${id}`;
// PDFs held in this tab (the letter, Drive downloads), so the email step can attach them.
const blobs = new Map<string, Blob>();
const idOf = (uri: string) => uri.replace(/^local:/, '');

function pickFile(): Promise<globalThis.File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

const toBase64 = (buf: ArrayBuffer) => {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function pickAndStorePdf(id: string, cleanName: (n: string) => string) {
  const f = await pickFile();
  if (!f) return null;
  if (f.size > 3 * 1024 * 1024) throw new Error('Keep resumes under 3 MB for the web version.');
  try {
    await AsyncStorage.setItem(fileKey(id), toBase64(await f.arrayBuffer()));
  } catch {
    throw new Error('The browser is out of storage space. Remove an old resume first.');
  }
  return { fileName: cleanName(f.name), uri: `local:${id}`, size: f.size };
}

export async function storedExists(uri: string) {
  return (await AsyncStorage.getItem(fileKey(idOf(uri)))) !== null;
}

export async function readBase64(uri: string) {
  const b = blobs.get(uri);
  if (b) return toBase64(await b.arrayBuffer());
  const v = await AsyncStorage.getItem(fileKey(idOf(uri)));
  if (!v) throw new Error('This resume is no longer stored in the browser. Add it again.');
  return v;
}

export async function deleteStored(id: string) {
  await AsyncStorage.removeItem(fileKey(id));
}


async function blobFor(uri: string): Promise<Blob> {
  const b = blobs.get(uri);
  if (b) return b;
  return new Blob([fromBase64(await readBase64(uri))], { type: 'application/pdf' });
}

export async function previewPdf(uri: string, _title: string) {
  window.open(URL.createObjectURL(await blobFor(uri)), '_blank');
}

// Drive resumes downloaded in this tab.
export async function cachedPdf(key: string, _name: string): Promise<string | null> {
  return blobs.has(`drive:${key}`) ? `drive:${key}` : null;
}
export async function savePdf(key: string, _name: string, bytes: Uint8Array): Promise<string> {
  blobs.set(`drive:${key}`, new Blob([bytes.slice()], { type: 'application/pdf' }));
  return `drive:${key}`;
}

export const getSecret = (k: string) => AsyncStorage.getItem(k);
export const setSecret = (k: string, v: string) => AsyncStorage.setItem(k, v);
export const deleteSecret = (k: string) => AsyncStorage.removeItem(k);

// Browsers can't download most university PDFs (cross-site rules), so the
// notice is passed by link and Anthropic's servers fetch it. If they can't,
// the letter is retried without it.
export async function noticeBlock(url: string, _job: Job): Promise<Anthropic.Beta.BetaContentBlockParam | null> {
  return { type: 'document', title: 'Job notification', source: { type: 'url', url } };
}

// Lays the letter out on A4 pages as a real PDF.
export async function makeLetterPdf(letter: string, _html: string, fileName: string): Promise<string> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 60;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  const lineH = 16;
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  let y = margin;
  for (const para of letter.split(/\n\s*\n/)) {
    for (const raw of para.split('\n')) {
      for (const line of doc.splitTextToSize(raw.trim(), width) as string[]) {
        if (y > bottom) {
          doc.addPage();
          y = margin;
        }
        doc.text(line, margin, y);
        y += lineH;
      }
    }
    y += lineH * 0.6;
  }
  const uri = `letter:${fileName}`;
  blobs.set(uri, doc.output('blob'));
  return uri;
}

export type EmailResult = { mode: 'composer' | 'shared' | 'gmail' | 'draft'; gmailUrl?: string };

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

class GmailAuthError extends Error {}

const b64 = (buf: ArrayBuffer) => {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64Text = (t: string) => b64(new TextEncoder().encode(t).buffer as ArrayBuffer);
const wrap = (x: string) => x.replace(/.{1,76}/g, '$&\r\n');
// Non-ASCII subject or file names (e.g. "–") need RFC 2047 encoding.
const header = (t: string) => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${b64Text(t)}?=`);

async function gmailDraft(token: string, to: string[], subject: string, body: string, files: globalThis.File[]): Promise<EmailResult> {
  const boundary = `fj${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  // Plain text alone makes Gmail break lines at ~70 characters when sending;
  // an HTML copy flows to the reader's screen. No fonts or emphasis: it looks
  // like an ordinary typed email.
  const alt = `alt${boundary}`;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<div dir="ltr">${body
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('')}</div>`;
  const parts = [
    `--${boundary}\r\nContent-Type: multipart/alternative; boundary="${alt}"\r\n\r\n` +
      `--${alt}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64Text(body))}\r\n` +
      `--${alt}\r\nContent-Type: text/html; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64Text(html))}\r\n` +
      `--${alt}--`,
    ...(await Promise.all(
      files.map(async (f) => {
        const name = header(f.name);
        return `--${boundary}\r\nContent-Type: application/pdf; name="${name}"\r\nContent-Disposition: attachment; filename="${name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(await f.arrayBuffer()))}`;
      }),
    )),
  ];
  const mime = [
    ...(to.length ? [`To: ${to.join(', ')}`] : []),
    `Subject: ${header(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    parts.join('\r\n') + `\r\n--${boundary}--`,
  ].join('\r\n');
  const raw = b64Text(mime).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw } }),
  });
  if (r.status === 401 || r.status === 403) throw new GmailAuthError(`Gmail refused (${r.status})`);
  if (!r.ok) throw new Error(`Gmail could not save the draft (${r.status}).`);
  const d = await r.json();
  const who = googleEmail();
  const url = `https://mail.google.com/mail/${who ? `?authuser=${encodeURIComponent(who)}` : ''}#drafts?compose=${d.message?.id ?? ''}`;
  return { mode: 'draft', gmailUrl: url };
}

// A web page can't attach files to an email by itself. On phones the share
// sheet can hand both PDFs to Gmail; on computers the two PDFs are downloaded
// and a Gmail link opens with the address, subject and message filled in, ready for
// the files to be dragged in.
export async function composeEmail(opts: {
  to: string[];
  subject: string;
  body: string;
  attachments: { uri: string; name: string }[];
}): Promise<EmailResult> {
  const files = await Promise.all(
    opts.attachments.map(async (a) => new globalThis.File([await blobFor(a.uri)], a.name, { type: 'application/pdf' })),
  );
  // Best route: a Gmail draft with the PDFs really attached.
  const token = await gmailToken(false);
  if (token) {
    try {
      return await gmailDraft(token, opts.to, opts.subject, opts.body, files);
    } catch (e) {
      if (e instanceof GmailAuthError) forgetGmailToken();
      else throw e;
    }
  }
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mobile && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: opts.subject, text: opts.body });
      return { mode: 'shared' };
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return { mode: 'shared' };
      // fall through to the download route
    }
  }
  files.forEach((f) => download(f, f.name));
  const q = new URLSearchParams({ view: 'cm', fs: '1', to: opts.to.join(','), su: opts.subject, body: opts.body });
  // Opened by a button tap in the next step, since browsers block pop-ups that aren't.
  return { mode: 'gmail', gmailUrl: `https://mail.google.com/mail/?${q.toString()}` };
}
