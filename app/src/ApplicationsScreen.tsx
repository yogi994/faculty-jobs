// Applied tab: each application's stage, dates and notes, with a nudge to
// follow up when there has been no reply for five weeks.
import { useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { calendarLink, parseDate } from './adFacts';
import { PROFILE } from './ruleLetter';
import { Application, appliedOn, daysSince, needsFollowUp, Stage, STAGE_LABEL, STAGES } from './tracker';

const C = { text: '#1B1F24', muted: '#667085', line: '#E4E7EC', accent: '#1F4E79', accentSoft: '#E3ECF5', green: '#1E7B4F', red: '#B42318', amberSoft: '#FFF4D6', card: '#FFFFFF', bg: '#F6F7F9' };
const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const ACTIVE: Stage[] = ['applied', 'shortlisted', 'interview', 'offer'];

function followUpMail(a: Application) {
  const j = a.job;
  const subject = `Follow-up: application for ${j.title.length < 80 ? j.title : 'the post of Assistant Professor'}`;
  const body = [
    'Respected Sir/Madam,',
    '',
    `I had applied for the post of Assistant Professor${j.advtNo ? ` (Advt. No. ${j.advtNo})` : ''} on ${fmt(appliedOn(a))}. I remain keen on the position and would be grateful to know the status of my application and the expected dates of the selection process.`,
    '',
    'Thank you for your time.',
    '',
    'Yours sincerely,',
    PROFILE.name,
    `${PROFILE.post}, ${PROFILE.employer}`,
  ].join('\n');
  return `mailto:${j.applyEmail ?? ''}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function AppCard({ a, onUpdate, onRemove }: { a: Application; onUpdate: (p: Partial<Pick<Application, 'stage' | 'notes' | 'interviewDate'>>) => void; onRemove: () => void }) {
  const [notes, setNotes] = useState(a.notes);
  const [iv, setIv] = useState(a.interviewDate ?? '');
  const [confirm, setConfirm] = useState(false);
  const j = a.job;
  const name = j.institution?.name || j.org || j.title;
  const ivIso = iv ? parseDate(iv) : null;
  return (
    <View style={s.card}>
      <Text style={s.title}>{j.title}</Text>
      {!!j.org && j.org !== j.title && <Text style={s.meta}>{j.org}</Text>}
      <Text style={s.meta}>Applied {fmt(appliedOn(a))} · {daysSince(appliedOn(a))} days ago</Text>

      <View style={s.stages}>
        {STAGES.map((st) => (
          <Pressable key={st} onPress={() => onUpdate({ stage: st })} style={[s.stage, a.stage === st && s.stageOn]} accessibilityRole="button" accessibilityState={{ selected: a.stage === st }}>
            <Text style={[s.stageText, a.stage === st && s.stageTextOn]}>{STAGE_LABEL[st]}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.small}>{a.history.map((h) => `${STAGE_LABEL[h.stage]} ${fmt(h.date)}`).join(' → ')}</Text>

      {needsFollowUp(a) && (
        <View style={s.nudge}>
          <Text style={s.line}>No reply for {Math.floor(daysSince(appliedOn(a)) / 7)} weeks. A short, polite follow-up often helps.</Text>
          <Pressable onPress={() => Linking.openURL(followUpMail(a))} hitSlop={6}>
            <Text style={s.link}>Draft follow-up email ✉{j.applyEmail ? '' : ' (add the address)'}</Text>
          </Pressable>
        </View>
      )}

      {(a.stage === 'shortlisted' || a.stage === 'interview') && (
        <View style={{ marginTop: 8 }}>
          <Text style={s.label}>Interview / demo lecture date</Text>
          <View style={s.row}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={iv}
              onChangeText={setIv}
              onBlur={() => onUpdate({ interviewDate: ivIso })}
              placeholder="e.g. 20 Jan 2027"
              placeholderTextColor={C.muted}
            />
            {ivIso && (
              <Pressable onPress={() => Linking.openURL(calendarLink(`Interview: ${name}`, ivIso, `${j.title}\n${j.url}`))} hitSlop={6}>
                <Text style={s.link}>+ Calendar</Text>
              </Pressable>
            )}
          </View>
          {!!iv && !ivIso && <Text style={[s.small, { color: C.red }]}>Write the date like 20 Jan 2027.</Text>}
        </View>
      )}

      <Text style={s.label}>Notes</Text>
      <TextInput
        style={[s.input, { minHeight: 60 }]}
        value={notes}
        onChangeText={setNotes}
        onBlur={() => notes !== a.notes && onUpdate({ notes })}
        multiline
        textAlignVertical="top"
        placeholder="Contact person, portal login ID, what was asked…"
        placeholderTextColor={C.muted}
      />

      <View style={[s.row, { marginTop: 10, justifyContent: 'space-between' }]}>
        <Pressable onPress={() => Linking.openURL(j.url)} hitSlop={6}><Text style={s.link}>Open ad ↗</Text></Pressable>
        {confirm ? (
          <View style={s.row}>
            <Text style={s.small}>Remove from tracker?</Text>
            <Pressable onPress={onRemove} hitSlop={6}><Text style={[s.link, { color: C.red }]}>Remove</Text></Pressable>
            <Pressable onPress={() => setConfirm(false)} hitSlop={6}><Text style={s.link}>Keep</Text></Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setConfirm(true)} hitSlop={6}><Text style={[s.link, { color: C.muted }]}>Remove</Text></Pressable>
        )}
      </View>
    </View>
  );
}

export function ApplicationsScreen({
  apps, onUpdate, onRemove,
}: { apps: Record<string, Application>; onUpdate: (id: string, p: Partial<Pick<Application, 'stage' | 'notes' | 'interviewDate'>>) => void; onRemove: (id: string) => void }) {
  const list = Object.values(apps).sort((x, y) => {
    const ax = ACTIVE.includes(x.stage) ? 0 : 1;
    const ay = ACTIVE.includes(y.stage) ? 0 : 1;
    return ax - ay || appliedOn(y).localeCompare(appliedOn(x));
  });
  const count = (st: Stage) => list.filter((a) => a.stage === st).length;
  return (
    <FlatList
      data={list}
      keyExtractor={(a) => a.jobId}
      contentContainerStyle={s.list}
      ListHeaderComponent={
        list.length ? (
          <Text style={s.summary}>
            {list.length} application{list.length === 1 ? '' : 's'} · {count('shortlisted')} shortlisted · {count('interview')} interview · {count('offer')} offer · {list.filter(needsFollowUp).length} to follow up
          </Text>
        ) : undefined
      }
      renderItem={({ item }) => <AppCard a={item} onUpdate={(p) => onUpdate(item.jobId, p)} onRemove={() => onRemove(item.jobId)} />}
      ListEmptyComponent={<Text style={s.empty}>Nothing applied yet. Tap “Mark applied” on a job, or approve a cover letter.</Text>}
    />
  );
}

const s = StyleSheet.create({
  list: { padding: 16, paddingTop: 8, gap: 10 },
  summary: { fontSize: 13, color: C.muted, marginBottom: 4 },
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.line },
  title: { fontSize: 16, fontWeight: '600', color: C.text, lineHeight: 21 },
  meta: { fontSize: 13, color: C.muted, marginTop: 2 },
  stages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  stage: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  stageOn: { backgroundColor: C.accent, borderColor: C.accent },
  stageText: { fontSize: 12, color: C.text },
  stageTextOn: { color: '#fff', fontWeight: '700' },
  small: { fontSize: 12, color: C.muted, marginTop: 6 },
  nudge: { backgroundColor: C.amberSoft, borderRadius: 8, padding: 8, marginTop: 8, gap: 4 },
  line: { fontSize: 13, color: C.text, lineHeight: 18 },
  link: { fontSize: 13, color: C.accent, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '700', color: C.muted, marginTop: 10, marginBottom: 4, textTransform: 'uppercase' },
  input: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { textAlign: 'center', color: C.muted, marginTop: 40, paddingHorizontal: 24 },
});
