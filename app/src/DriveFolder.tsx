import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DriveAuthError, DriveFolder, findFolders, folderIdFromLink, folderInfo } from './drive';
import { driveToken, googleConfigured, googleEmail, googleSignOut } from './google';
import { previewPdf } from './platform';
import { loadDriveFolder, refreshDriveResumes, Resume, resumeFile, saveDriveFolder } from './resumes';

const C = { text: '#1B1F24', muted: '#667085', line: '#E4E7EC', accent: '#1F4E79', accentSoft: '#E3ECF5', green: '#1E7B4F', red: '#B42318', card: '#FFFFFF' };
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Her resume folder on Google Drive: the app always uses the PDFs in it, so a
// new CV version only has to be dropped into the folder.
export function DriveFolderSection({
  resumes, defaultId, onChange, onDefault,
}: { resumes: Resume[]; defaultId: string | null; onChange: (r: Resume[]) => void; onDefault: (id: string) => void }) {
  const [folder, setFolder] = useState<DriveFolder | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [search, setSearch] = useState('');
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [link, setLink] = useState('');

  const fail = (e: unknown) => {
    if (e instanceof DriveAuthError) setConnected(false);
    setError(e instanceof Error ? e.message : String(e));
  };

  const refresh = useCallback(async (f: DriveFolder, interactive = false) => {
    setBusy(true);
    setError(null);
    try {
      const token = await driveToken(interactive);
      if (!token) {
        setConnected(false);
        return;
      }
      setConnected(true);
      setAccount(googleEmail());
      const list = await refreshDriveResumes(token, f);
      onChange(list);
      if (list.length && (!defaultId || !list.some((r) => r.id === defaultId))) onDefault(list[0].id);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }, [defaultId, onChange, onDefault]);

  useEffect(() => {
    (async () => {
      const f = await loadDriveFolder();
      setFolder(f);
      const token = await driveToken(false);
      setConnected(!!token);
      setAccount(googleEmail());
      if (f && token) refresh(f);
    })();
    // Runs once when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setError(null);
    setBusy(true);
    try {
      const token = await driveToken(true);
      if (!token) return;
      setConnected(true);
      setAccount(googleEmail());
      if (folder) await refresh(folder);
      else {
        setChoosing(true);
        setFolders(await findFolders(token, ''));
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const searchFolders = async (text: string) => {
    setSearch(text);
    try {
      const token = await driveToken(false);
      if (token) setFolders(await findFolders(token, text));
    } catch (e) {
      fail(e);
    }
  };

  const choose = async (f: DriveFolder) => {
    await saveDriveFolder(f);
    setFolder(f);
    setChoosing(false);
    setLink('');
    await refresh(f);
  };

  const useLink = async () => {
    const id = folderIdFromLink(link);
    if (!id) return setError('That does not look like a Google Drive folder link.');
    try {
      const token = await driveToken(false);
      if (!token) return setConnected(false);
      await choose(await folderInfo(token, id));
    } catch (e) {
      fail(e);
    }
  };

  const disconnect = async () => {
    await googleSignOut();
    await saveDriveFolder(null);
    setFolder(null);
    setConnected(false);
    setAccount(null);
    onChange([]);
  };

  if (!googleConfigured) {
    return (
      <View style={s.box}>
        <Text style={s.h3}>Resume folder on Google Drive</Text>
        <Text style={s.help}>Not available in this version yet: Google sign-in still has to be set up for the app.</Text>
      </View>
    );
  }

  return (
    <View style={s.box}>
      <Text style={s.h3}>Resume folder on Google Drive</Text>
      <Text style={s.help}>The app uses the PDFs in this folder. To update your CV, just put the new PDF in the folder.</Text>

      {!connected ? (
        <Pressable onPress={connect} style={s.primary} disabled={busy}>
          <Text style={s.primaryText}>{folder ? `Reconnect Google Drive (${folder.name})` : 'Connect Google Drive'}</Text>
        </Pressable>
      ) : choosing || !folder ? (
        <View>
          <Text style={s.label}>Choose the folder</Text>
          <TextInput style={s.input} value={search} onChangeText={searchFolders} placeholder="Search folders, e.g. Resume" placeholderTextColor={C.muted} />
          {folders.slice(0, 12).map((f) => (
            <Pressable key={f.id} onPress={() => choose(f)} style={s.folderRow}>
              <Text style={s.folderName}>📁 {f.name}</Text>
            </Pressable>
          ))}
          <Text style={s.label}>…or paste the folder link</Text>
          <View style={s.row}>
            <TextInput style={[s.input, { flex: 1 }]} value={link} onChangeText={setLink} placeholder="https://drive.google.com/drive/folders/…" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} />
            <Pressable onPress={useLink} hitSlop={8}><Text style={s.link}>Use</Text></Pressable>
          </View>
          {folder && (
            <Pressable onPress={() => setChoosing(false)} hitSlop={8}><Text style={[s.link, { marginTop: 8 }]}>Cancel</Text></Pressable>
          )}
        </View>
      ) : (
        <View>
          <Text style={s.folderName}>📁 {folder.name}</Text>
          {!!account && <Text style={s.meta}>Google account: {account}</Text>}
          <View style={s.actions}>
            <Pressable onPress={() => refresh(folder, true)} hitSlop={8}><Text style={s.link}>↻ Refresh</Text></Pressable>
            <Pressable onPress={async () => { setChoosing(true); await searchFolders(''); }} hitSlop={8}><Text style={s.link}>Change folder</Text></Pressable>
            <Pressable onPress={disconnect} hitSlop={8}><Text style={[s.link, { color: C.red }]}>Disconnect</Text></Pressable>
          </View>
        </View>
      )}

      {busy && <ActivityIndicator style={{ marginTop: 10 }} color={C.accent} />}
      {error && <Text style={s.error}>{error}</Text>}

      {folder && resumes.length === 0 && !busy && connected && <Text style={s.meta}>No PDF files in this folder yet.</Text>}
      {resumes.map((r) => (
        <View key={r.id} style={s.card}>
          <Pressable onPress={() => onDefault(r.id)} style={s.row} accessibilityRole="button" accessibilityLabel={`Use ${r.label} by default`}>
            <Text style={[s.star, defaultId === r.id && { color: '#C98A00' }]}>{defaultId === r.id ? '★' : '☆'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{r.label}</Text>
              <Text style={s.meta}>{r.fileName} · {kb(r.size)} · updated {when(r.modified ?? r.addedAt)}</Text>
            </View>
            <Pressable
              onPress={async () => {
                try {
                  await previewPdf(await resumeFile(r), r.label);
                } catch (e) {
                  fail(e);
                }
              }}
              hitSlop={8}
            >
              <Text style={s.link}>View</Text>
            </Pressable>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { marginBottom: 8 },
  h3: { fontSize: 18, fontWeight: '700', color: C.text },
  help: { fontSize: 13, color: C.muted, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: C.muted, marginTop: 12, marginBottom: 6, textTransform: 'uppercase' },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: C.text },
  primary: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  folderRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  folderName: { fontSize: 15, fontWeight: '600', color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: 18, marginTop: 10 },
  link: { color: C.accent, fontWeight: '600', fontSize: 13 },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  error: { color: C.red, marginTop: 8, lineHeight: 18 },
  card: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12, marginTop: 10 },
  star: { fontSize: 22, color: C.muted },
  name: { fontSize: 15, fontWeight: '600', color: C.text },
});
