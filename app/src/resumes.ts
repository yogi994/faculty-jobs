import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

// Resumes she has added. The PDFs are copied into the app's own storage so
// they stay available even if the original is moved or deleted.
export type Resume = {
  id: string;
  label: string; // e.g. "Academic CV - Finance"
  fileName: string; // shown as the attachment name in the email
  uri: string;
  size: number;
  addedAt: string;
};

const KEYS = { resumes: 'resumes', defaultResume: 'default-resume', apiKey: 'anthropic-api-key' };

const resumesDir = () => new Directory(Paths.document, 'resumes');

export async function loadResumes(): Promise<Resume[]> {
  try {
    const v = await AsyncStorage.getItem(KEYS.resumes);
    const list = v ? (JSON.parse(v) as Resume[]) : [];
    // Drop entries whose file is gone (e.g. app storage cleared).
    return list.filter((r) => new File(r.uri).exists);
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

// Opens the system file picker; returns null when she cancels.
export async function addResume(list: Resume[]): Promise<Resume[] | null> {
  const picked = await File.pickFileAsync({ mimeTypes: 'application/pdf' });
  if (picked.canceled) return null;
  const src = picked.result;
  const id = `${Date.now()}`;
  const fileName = cleanName(src.name);
  // Each resume gets its own folder so the original file name is kept.
  const dir = new Directory(resumesDir(), id);
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, fileName);
  await src.copy(dest);
  const resume: Resume = {
    id,
    label: fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
    fileName,
    uri: dest.uri,
    size: dest.size,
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
  const r = list.find((x) => x.id === id);
  if (r) {
    try {
      new Directory(resumesDir(), id).delete();
    } catch {
      // already gone
    }
  }
  const next = list.filter((x) => x.id !== id);
  await saveResumes(next);
  return next;
}

// Her own Anthropic API key, kept in the phone's secure storage only.
export const loadApiKey = () => SecureStore.getItemAsync(KEYS.apiKey);
export async function saveApiKey(key: string) {
  if (key.trim()) await SecureStore.setItemAsync(KEYS.apiKey, key.trim());
  else await SecureStore.deleteItemAsync(KEYS.apiKey);
}
