// Phone (Android/iOS) side of the things that differ between the app and the
// web version: file storage, the API key, the notice download, the letter PDF
// and the email. The web version is platform.web.ts.
import type Anthropic from '@anthropic-ai/sdk';
import { Directory, File, Paths } from 'expo-file-system';
import * as MailComposer from 'expo-mail-composer';
import * as Print from 'expo-print';
import * as SecureStore from 'expo-secure-store';
import { Job } from './config';

export const isWeb = false;
export const keyStoredWhere = 'on this phone, in secure storage';

const resumesDir = () => new Directory(Paths.document, 'resumes');

// Opens the file picker and keeps a copy of the PDF in the app's storage.
export async function pickAndStorePdf(id: string, cleanName: (n: string) => string) {
  const picked = await File.pickFileAsync({ mimeTypes: 'application/pdf' });
  if (picked.canceled) return null;
  const fileName = cleanName(picked.result.name);
  // Each resume gets its own folder so the original file name is kept.
  const dir = new Directory(resumesDir(), id);
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, fileName);
  await picked.result.copy(dest);
  return { fileName, uri: dest.uri, size: dest.size };
}

export async function storedExists(uri: string) {
  return new File(uri).exists;
}

export const readBase64 = (uri: string) => new File(uri).base64();

export async function deleteStored(id: string) {
  try {
    new Directory(resumesDir(), id).delete();
  } catch {
    // already gone
  }
}

export const previewPdf = (uri: string, title: string) => new File(uri).preview({ title, mimeType: 'application/pdf' });

// Downloaded Drive resumes, kept per file version under the cache folder
// with their original name (which becomes the attachment name).
export async function cachedPdf(key: string, name: string): Promise<string | null> {
  const f = new File(Paths.cache, 'drive', key, name);
  return f.exists ? f.uri : null;
}
export async function savePdf(key: string, name: string, bytes: Uint8Array): Promise<string> {
  const dir = new Directory(Paths.cache, 'drive', key);
  dir.create({ intermediates: true, idempotent: true });
  const f = new File(dir, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(bytes);
  return f.uri;
}

export const getSecret = (k: string) => SecureStore.getItemAsync(k);
export const setSecret = (k: string, v: string) => SecureStore.setItemAsync(k, v);
export const deleteSecret = (k: string) => SecureStore.deleteItemAsync(k);

// The model reads PDFs up to 32 MB per request; keep the notice well under that.
const MAX_NOTICE_BYTES = 12 * 1024 * 1024;

// Downloads the notice on the phone and sends its bytes, since Anthropic's
// servers often can't fetch Indian university sites (bad certificates).
export async function noticeBlock(url: string, job: Job): Promise<Anthropic.Beta.BetaContentBlockParam | null> {
  try {
    const dir = new Directory(Paths.cache, 'notices');
    dir.create({ intermediates: true, idempotent: true });
    const file = await File.downloadFileAsync(url, new File(dir, `${job.id.replace(/\W+/g, '_')}.pdf`), { idempotent: true });
    if (!file.size || file.size > MAX_NOTICE_BYTES) return null;
    const b64 = await file.base64();
    // A real PDF starts with "%PDF" (base64 "JVBERi"); an HTML error page doesn't.
    if (!b64.startsWith('JVBERi')) return null;
    return { type: 'document', title: 'Job notification', source: { type: 'base64', media_type: 'application/pdf', data: b64 } };
  } catch {
    return null;
  }
}

// Renders the letter (already laid out as HTML) to an A4 PDF.
export async function makeLetterPdf(letter: string, html: string, fileName: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const dir = new Directory(Paths.cache, 'letters');
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, fileName);
  if (dest.exists) dest.delete();
  await new File(uri).move(dest);
  return dest.uri;
}

export type EmailResult = { mode: 'composer' | 'shared' | 'gmail' | 'draft'; gmailUrl?: string };

// Opens the mail app with everything filled in and both PDFs attached.
export async function composeEmail(opts: {
  to: string[];
  subject: string;
  body: string;
  attachments: { uri: string; name: string }[];
}): Promise<EmailResult> {
  if (!(await MailComposer.isAvailableAsync())) {
    throw new Error('No email app is set up on this phone. Add your account in Gmail first.');
  }
  await MailComposer.composeAsync({
    recipients: opts.to,
    subject: opts.subject,
    body: opts.body,
    attachments: opts.attachments.map((a) => a.uri),
  });
  return { mode: 'composer' };
}
