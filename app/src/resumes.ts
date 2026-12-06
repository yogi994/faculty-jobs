import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_INPUTS, ScoreInputs } from './apiScore';
import { drivePdf, DriveFolder, listPdfs } from './drive';
import { driveToken } from './google';
import { contactFromPdf } from './pdfContact';
import { deleteSecret, deleteStored, getSecret, pickAndStorePdf, readBase64, setSecret, storedExists } from './platform';

// Resumes she has added. The PDFs are copied into the app's own storage (or,
// on the web, the browser's) so they stay available even if the original moves.
export type Resume = {
  id: string;
  label: string; // e.g. "Academic CV - Finance"
  fileName: string; // shown as the attachment name in the email
  uri: string;
  size: number;
  addedAt: string;
  // Set for resumes read from her Google Drive folder.
  driveId?: string;
  modified?: string;
};

const KEYS = {
  resumes: 'resumes',
  defaultResume: 'default-resume',
  apiKey: 'anthropic-api-key',
  contact: 'letter-contact',
  driveFolder: 'drive-folder',
  driveList: 'drive-resumes',
  scoreInputs: 'score-inputs',
};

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

// ---------------- Google Drive folder ----------------

export async function loadDriveFolder(): Promise<DriveFolder | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEYS.driveFolder)) ?? 'null');
  } catch {
    return null;
  }
}
export async function saveDriveFolder(f: DriveFolder | null) {
  if (f) await AsyncStorage.setItem(KEYS.driveFolder, JSON.stringify(f));
  else {
    await AsyncStorage.removeItem(KEYS.driveFolder);
    await AsyncStorage.removeItem(KEYS.driveList);
  }
}

// Last list read from the folder, so the app works offline too.
export async function loadDriveResumes(): Promise<Resume[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEYS.driveList)) ?? '[]');
  } catch {
    return [];
  }
}

// Re-reads the PDFs in her Drive folder (newest first).
export async function refreshDriveResumes(token: string, folder: DriveFolder): Promise<Resume[]> {
  const files = await listPdfs(token, folder.id);
  const list: Resume[] = files.map((f) => ({
    id: `drive:${f.id}`,
    driveId: f.id,
    label: f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
    fileName: f.name,
    uri: '',
    size: f.size,
    addedAt: f.modifiedTime,
    modified: f.modifiedTime,
  }));
  await AsyncStorage.setItem(KEYS.driveList, JSON.stringify(list));
  return list;
}

// A local file for the resume, downloading the Drive copy if needed.
export async function resumeFile(r: Resume, token?: string | null): Promise<string> {
  if (!r.driveId) return r.uri;
  return drivePdf(token ?? (await driveToken(false)), { id: r.driveId, name: r.fileName, modifiedTime: r.modified ?? r.addedAt });
}

// Phone and email for the signature: read from the resume itself; anything she
// typed on the Resumes tab takes precedence.
export async function contactInResume(r: Resume | null): Promise<Contact> {
  if (!r) return {};
  try {
    return contactFromPdf(await readBase64(await resumeFile(r)));
  } catch {
    return {};
  }
}
export async function contactFor(r: Resume | null): Promise<Contact> {
  const [typed, found] = await Promise.all([loadContact(), contactInResume(r)]);
  return { phone: typed.phone || found.phone, email: typed.email || found.email };
}

// Her inputs for the UGC academic score sheet (defaults from her CV).
export async function loadScoreInputs(): Promise<ScoreInputs> {
  try {
    return { ...DEFAULT_INPUTS, ...JSON.parse((await AsyncStorage.getItem(KEYS.scoreInputs)) ?? '{}') };
  } catch {
    return DEFAULT_INPUTS;
  }
}
export const saveScoreInputs = (i: ScoreInputs) => AsyncStorage.setItem(KEYS.scoreInputs, JSON.stringify(i));
