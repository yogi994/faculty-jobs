import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteSecret, deleteStored, getSecret, pickAndStorePdf, setSecret, storedExists } from './platform';

// Resumes she has added. The PDFs are copied into the app's own storage (or,
// on the web, the browser's) so they stay available even if the original moves.
export type Resume = {
  id: string;
  label: string; // e.g. "Academic CV - Finance"
  fileName: string; // shown as the attachment name in the email
  uri: string;
  size: number;
  addedAt: string;
};

const KEYS = { resumes: 'resumes', defaultResume: 'default-resume', apiKey: 'anthropic-api-key', contact: 'letter-contact' };

export async function loadResumes(): Promise<Resume[]> {
  try {
    const v = await AsyncStorage.getItem(KEYS.resumes);
    const list = v ? (JSON.parse(v) as Resume[]) : [];
    // Drop entries whose file is gone (e.g. app storage cleared).
    const present = await Promise.all(list.map((r) => storedExists(r.uri).catch(() => false)));
    return list.filter((_, i) => present[i]);
  } catch {
    return [];
  }
}

const saveResumes = (list: Resume[]) => AsyncStorage.setItem(KEYS.resumes, JSON.stringify(list));

export const loadDefaultResumeId = () => AsyncStorage.getItem(KEYS.defaultResume);
export const saveDefaultResumeId = (id: string) => AsyncStorage.setItem(KEYS.defaultResume, id);

const cleanName = (name: string) => {
  const base = name.replace(/[^\w.\- ]+/g, '').trim() || 'Resume.pdf';
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
};

// Opens the file picker; returns null when she cancels.
export async function addResume(list: Resume[]): Promise<Resume[] | null> {
  const id = `${Date.now()}`;
  const stored = await pickAndStorePdf(id, cleanName);
  if (!stored) return null;
  const resume: Resume = {
    id,
    label: stored.fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
    fileName: stored.fileName,
    uri: stored.uri,
    size: stored.size,
    addedAt: new Date().toISOString(),
  };
  const next = [...list, resume];
  await saveResumes(next);
  if (list.length === 0) await saveDefaultResumeId(id);
  return next;
}

export async function renameResume(list: Resume[], id: string, label: string): Promise<Resume[]> {
  const next = list.map((r) => (r.id === id ? { ...r, label: label.trim() || r.label } : r));
  await saveResumes(next);
  return next;
}

export async function removeResume(list: Resume[], id: string): Promise<Resume[]> {
  await deleteStored(id);
  const next = list.filter((x) => x.id !== id);
  await saveResumes(next);
  return next;
}

// Her own Anthropic API key, kept on the device only.
export const loadApiKey = () => getSecret(KEYS.apiKey);
export async function saveApiKey(key: string) {
  if (key.trim()) await setSecret(KEYS.apiKey, key.trim());
  else await deleteSecret(KEYS.apiKey);
}

// Phone and email for the letter's signature, kept on the device only.
export type Contact = { phone?: string; email?: string };
export async function loadContact(): Promise<Contact> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEYS.contact)) ?? '{}');
  } catch {
    return {};
  }
}
export const saveContact = (c: Contact) => AsyncStorage.setItem(KEYS.contact, JSON.stringify(c));
