import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { keyStoredWhere, previewPdf } from './platform';
import { academicScore, ScoreInputs } from './apiScore';
import { DriveFolderSection } from './DriveFolder';
import { addResume, contactInResume, saveScoreInputs, loadApiKey, loadContact, saveContact, removeResume, renameResume, Resume, saveApiKey } from './resumes';

const C = { text: '#1B1F24', muted: '#667085', line: '#E4E7EC', accent: '#1F4E79', accentSoft: '#E3ECF5', green: '#1E7B4F', red: '#B42318', card: '#FFFFFF' };

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function ResumesScreen({
  resumes, driveResumes, defaultId, onChange, onDriveChange, onDefault, scoreInputs, onScoreInputs,
}: {
  resumes: Resume[]; // added from this device
  driveResumes: Resume[]; // in her Google Drive folder
  defaultId: string | null;
  onChange: (r: Resume[]) => void;
  onDriveChange: (r: Resume[]) => void;
  onDefault: (id: string) => void;
  scoreInputs: ScoreInputs;
  onScoreInputs: (i: ScoreInputs) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactSaved, setContactSaved] = useState(false);
  const [found, setFound] = useState<{ phone?: string; email?: string }>({});
  const [showLocal, setShowLocal] = useState(resumes.length > 0);

  useEffect(() => {
    loadApiKey().then((k) => setHasKey(!!k)).catch(() => {});
    loadContact().then((c) => { setPhone(c.phone ?? ''); setEmail(c.email ?? ''); }).catch(() => {});
  }, []);

  // Phone and email as printed on the ★ resume.
  const def = [...driveResumes, ...resumes].find((r) => r.id === defaultId) ?? driveResumes[0] ?? resumes[0] ?? null;
  useEffect(() => {
    let live = true;
    contactInResume(def).then((c) => live && setFound(c));
    return () => {
      live = false;
    };
  }, [def]);

  const add = async () => {
    setError(null);
    try {
      const next = await addResume(resumes);
      if (next) {
        onChange(next);
        if (resumes.length === 0) onDefault(next[0].id);
      }
    } catch (e) {
      setError(`Could not add the file: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <DriveFolderSection resumes={driveResumes} defaultId={defaultId} onChange={onDriveChange} onDefault={onDefault} />

      <Pressable onPress={() => setShowLocal((v) => !v)} hitSlop={6} style={{ marginTop: 16 }}>
        <Text style={s.link}>{showLocal ? '▾' : '▸'} PDFs on this device{resumes.length ? ` (${resumes.length})` : ''}</Text>
      </Pressable>
      {showLocal && <Text style={s.help}>Only if a CV is not in the Drive folder. The ★ resume is picked first for cover letters.</Text>}
      {showLocal && resumes.map((r) => (
        <View key={r.id} style={s.card}>
          {editing === r.id ? (
            <View style={s.row}>
              <TextInput style={[s.input, { flex: 1 }]} value={label} onChangeText={setLabel} autoFocus placeholder="Name, e.g. Academic CV - Finance" />
              <Pressable
                onPress={async () => { onChange(await renameResume(resumes, r.id, label)); setEditing(null); }}
                hitSlop={8}
              >
                <Text style={s.link}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => onDefault(r.id)} style={s.row} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Use ${r.label} by default`}>
              <Text style={[s.star, defaultId === r.id && { color: '#C98A00' }]}>{defaultId === r.id ? '★' : '☆'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{r.label}</Text>
                <Text style={s.meta}>{r.fileName} · {kb(r.size)}</Text>
              </View>
            </Pressable>
          )}
          {confirmDelete === r.id ? (
            <View style={s.actions}>
              <Text style={[s.meta, { flex: 1 }]}>Remove this resume?</Text>
              <Pressable
                onPress={async () => {
                  const next = await removeResume(resumes, r.id);
                  onChange(next);
                  if (defaultId === r.id && next[0]) onDefault(next[0].id);
                  setConfirmDelete(null);
                }}
                hitSlop={8}
              >
                <Text style={[s.link, { color: C.red }]}>Remove</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmDelete(null)} hitSlop={8}>
                <Text style={s.link}>Keep</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.actions}>
              <Pressable onPress={() => previewPdf(r.uri, r.label).catch(() => setError('Could not open the PDF.'))} hitSlop={8}>
                <Text style={s.link}>View</Text>
              </Pressable>
              <Pressable onPress={() => { setEditing(r.id); setLabel(r.label); }} hitSlop={8}>
                <Text style={s.link}>Rename</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmDelete(r.id)} hitSlop={8}>
                <Text style={[s.link, { color: C.red }]}>Remove</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
      {error && <Text style={s.error}>{error}</Text>}
      {showLocal && (
        <Pressable onPress={add} style={s.secondary} accessibilityRole="button">
          <Text style={s.secondaryText}>+ Add a PDF from this device</Text>
        </Pressable>
      )}

      <ScoreEditor inputs={scoreInputs} onChange={(i) => { onScoreInputs(i); saveScoreInputs(i); }} />

      <Text style={[s.h2, { marginTop: 28 }]}>Contact details for letters</Text>
      <Text style={s.help}>
        {found.phone || found.email
          ? `Read from ${def?.fileName ?? 'your resume'}. Type here only to use something different.`
          : 'Read from your ★ resume when possible; type them here if they are not found.'}
      </Text>
      <TextInput style={s.input} value={phone} onChangeText={(t) => { setPhone(t); setContactSaved(false); }} placeholder={found.phone ? `${found.phone} (from resume)` : 'Phone, e.g. +91-98XXXXXXXX'} placeholderTextColor={C.muted} keyboardType="phone-pad" />
      <TextInput style={[s.input, { marginTop: 8 }]} value={email} onChangeText={(t) => { setEmail(t); setContactSaved(false); }} placeholder={found.email ? `${found.email} (from resume)` : 'Email'} placeholderTextColor={C.muted} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      <View style={[s.row, { marginTop: 8 }]}>
        <Pressable onPress={async () => { await saveContact({ phone: phone.trim(), email: email.trim() }); setContactSaved(true); }} style={s.secondary}>
          <Text style={s.secondaryText}>Save changes</Text>
        </Pressable>
        {contactSaved && <Text style={[s.meta, { color: C.green }]}>Saved</Text>}
      </View>

      <Text style={[s.h2, { marginTop: 28 }]}>Claude API key (optional)</Text>
      <Text style={s.help}>
        Optional: with a key, a “Write with Claude” button appears next to the free letter, using your own Anthropic API key. It is stored {keyStoredWhere}. Each letter
        costs roughly ₹10-25 depending on the length of the notice.
      </Text>
      <Text style={[s.meta, { marginBottom: 6, color: hasKey ? C.green : C.red }]}>{hasKey ? '✓ A key is saved' : 'No key saved yet'}</Text>
      <TextInput
        style={s.input}
        value={key}
        onChangeText={(t) => { setKey(t); setKeySaved(false); }}
        placeholder={hasKey ? 'Paste a new key to replace it' : 'sk-ant-…'}
        placeholderTextColor={C.muted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={[s.row, { marginTop: 8 }]}>
        <Pressable
          onPress={async () => { await saveApiKey(key); setHasKey(!!key.trim()); setKey(''); setKeySaved(true); }}
          style={[s.secondary, !key.trim() && { opacity: 0.5 }]}
          disabled={!key.trim()}
        >
          <Text style={s.secondaryText}>Save key</Text>
        </Pressable>
        {hasKey && (
          <Pressable onPress={async () => { await saveApiKey(''); setHasKey(false); setKeySaved(false); }} hitSlop={8}>
            <Text style={[s.link, { color: C.red }]}>Delete key</Text>
          </Pressable>
        )}
        {keySaved && <Text style={[s.meta, { color: C.green }]}>Saved</Text>}
      </View>
      <Pressable onPress={() => Linking.openURL('https://console.anthropic.com/settings/keys')} hitSlop={6}>
        <Text style={[s.link, { marginTop: 10 }]}>Get a key at console.anthropic.com ↗</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 40 },
  h2: { fontSize: 18, fontWeight: '700', color: C.text },
  help: { fontSize: 13, color: C.muted, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  empty: { color: C.muted, marginVertical: 12 },
  card: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  star: { fontSize: 22, color: C.muted },
  label: { fontSize: 15, fontWeight: '600', color: C.text },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line },
  link: { color: C.accent, fontWeight: '600', fontSize: 13 },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: C.text },
  primary: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 6 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondary: { borderWidth: 1, borderColor: C.accent, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  secondaryText: { color: C.accent, fontWeight: '700' },
  error: { color: C.red, marginVertical: 8 },
});

// Her figures for the UGC academic score sheet, prefilled from the CV.
function ScoreEditor({ inputs, onChange }: { inputs: ScoreInputs; onChange: (i: ScoreInputs) => void }) {
  const [open, setOpen] = useState(false);
  const uni = academicScore(inputs, '3A');
  const col = academicScore(inputs, '3B');
  const num = (v: string, fallback: number) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const field = (label: string, value: string, commit: (v: string) => void, hint?: string, numeric = true) => (
    <Field key={label} label={hint ? `${label} · ${hint}` : label} value={value} commit={commit} numeric={numeric} />
  );
  return (
    <View style={{ marginTop: 28 }}>
      <Text style={s.h2}>UGC academic score (API sheet)</Text>
      <Text style={s.help}>
        Universities (Table 3A): {uni.total}/100 · Colleges (Table 3B): {col.total}/100. Used only to shortlist for interview (UGC Regulations 2018).
      </Text>
      <Pressable onPress={() => setOpen((v) => !v)} hitSlop={6}>
        <Text style={s.link}>{open ? '▾ Hide figures' : '▸ Check or edit her figures'}</Text>
      </Pressable>
      {open && (
        <View>
          {field('B.Com %', String(inputs.graduationPct), (v) => onChange({ ...inputs, graduationPct: num(v, inputs.graduationPct) }))}
          {field('M.Com %', String(inputs.pgPct), (v) => onChange({ ...inputs, pgPct: num(v, inputs.pgPct) }))}
          {field('Papers in peer-reviewed / UGC-listed journals', String(inputs.papers), (v) => onChange({ ...inputs, papers: Math.max(0, Math.round(num(v, inputs.papers))) }), '2 marks each')}
          {field('Regular teaching since (YYYY-MM-DD)', inputs.teachingSince, (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && onChange({ ...inputs, teachingSince: v }), undefined, false)}
          <Text style={[s.help, { marginTop: 8 }]}>Awards</Text>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {([[null, 'None'], ['state', 'State'], ['national', 'National / Intl']] as const).map(([v, label]) => (
              <Pressable key={label} onPress={() => onChange({ ...inputs, awards: v })} hitSlop={6}>
                <Text style={[s.link, inputs.awards !== v && { color: C.muted }]}>{inputs.awards === v ? '● ' : '○ '}{label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ marginTop: 10 }}>
            {uni.rows.map((r, i) => (
              <Text key={r.item} style={s.help}>{r.item}: {r.claim} → {r.points}/{r.max} (colleges {col.rows[i].points}/{col.rows[i].max})</Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

// Text field that saves when she leaves it, so a value can be cleared and retyped.
function Field({ label, value, commit, numeric }: { label: string; value: string; commit: (v: string) => void; numeric: boolean }) {
  const [text, setText] = useState(value);
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={s.help}>{label}</Text>
      <TextInput style={s.input} value={text} onChangeText={setText} onBlur={() => commit(text)} onSubmitEditing={() => commit(text)} keyboardType={numeric ? 'decimal-pad' : 'default'} />
    </View>
  );
}
