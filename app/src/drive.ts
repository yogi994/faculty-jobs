// Reads the resume PDFs in her chosen Google Drive folder (read-only).
import { cachedPdf, savePdf } from './platform';

const API = 'https://www.googleapis.com/drive/v3';

export type DriveFolder = { id: string; name: string };
export type DriveFile = { id: string; name: string; size: number; modifiedTime: string };

export class DriveAuthError extends Error {}

async function call<T>(token: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params).toString()}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401 || res.status === 403) throw new DriveAuthError('Google Drive access has expired. Connect again.');
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return res.json() as Promise<T>;
}

// Folders she can pick, those named like "resume"/"CV" first.
export async function findFolders(token: string, search: string): Promise<DriveFolder[]> {
  const q = [`mimeType='application/vnd.google-apps.folder'`, 'trashed=false'];
  if (search.trim()) q.push(`name contains '${search.trim().replace(/['\\]/g, '\\$&')}'`);
  const r = await call<{ files: DriveFolder[] }>(token, 'files', {
    q: q.join(' and '),
    fields: 'files(id,name)',
    orderBy: 'modifiedTime desc',
    pageSize: '50',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const score = (f: DriveFolder) => (/resume|cv|curriculum/i.test(f.name) ? 0 : 1);
  return r.files.sort((a, b) => score(a) - score(b));
}

// A folder pasted as a link: https://drive.google.com/drive/folders/<id>
export const folderIdFromLink = (link: string) => link.match(/folders\/([\w-]{10,})/)?.[1] ?? (/^[\w-]{20,}$/.test(link.trim()) ? link.trim() : null);

export async function folderInfo(token: string, id: string): Promise<DriveFolder> {
  return call<DriveFolder>(token, `files/${id}`, { fields: 'id,name', supportsAllDrives: 'true' });
}

export async function listPdfs(token: string, folderId: string): Promise<DriveFile[]> {
  const r = await call<{ files: (Omit<DriveFile, 'size'> & { size?: string })[] }>(token, 'files', {
    q: `'${folderId}' in parents and mimeType='application/pdf' and trashed=false`,
    fields: 'files(id,name,size,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  return r.files.map((f) => ({ ...f, size: Number(f.size ?? 0) }));
}

// Local copy of a Drive PDF (downloaded once per version), for attaching and reading.
export async function drivePdf(token: string | null, f: { id: string; name: string; modifiedTime: string }): Promise<string> {
  const key = `${f.id}-${f.modifiedTime.replace(/\W/g, '')}`;
  const have = await cachedPdf(key, f.name);
  if (have) return have;
  if (!token) throw new DriveAuthError('Connect Google Drive to use this resume.');
  const res = await fetch(`${API}/files/${f.id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401 || res.status === 403) throw new DriveAuthError('Google Drive access has expired. Connect again.');
  if (!res.ok) throw new Error(`Could not download ${f.name} (${res.status})`);
  return savePdf(key, f.name, new Uint8Array(await res.arrayBuffer()));
}
