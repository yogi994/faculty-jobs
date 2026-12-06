// Extra sections of a job card: eligibility, deadlines, how to apply,
// documents checklist with the UGC score sheet, and travel/pay facts.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { academicScore, ScoreInputs, tableFor } from './apiScore';
import { adFacts, calendarLink } from './adFacts';
import type { Job } from './config';
import { scoreSheetPdf } from './coverLetter';
import { Fit, VERDICT_LABEL } from './fit';
import { payNote, travelFromGurgaon } from './instInfo';
import { previewPdf } from './platform';
import { institutionName } from './ruleLetter';

const C = { text: '#1B1F24', muted: '#667085', line: '#E4E7EC', accent: '#1F4E79', green: '#1E7B4F', greenSoft: '#E2F3EA', red: '#B42318', redSoft: '#FDECEA', amberSoft: '#FFF4D6', bg: '#F6F7F9' };
const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const daysLeft = (d: string) => Math.round((new Date(d).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 86400000);

export function FitBadge({ fit }: { fit: Fit }) {
  const [open, setOpen] = useState(false);
  const tone = fit.verdict === 'eligible' ? s.good : fit.verdict === 'no' ? s.bad : s.warn;
  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable onPress={() => setOpen((v) => !v)} style={s.rowBetween} hitSlop={6} accessibilityRole="button">
        <Text style={[s.badge, tone]}>{VERDICT_LABEL[fit.verdict]}</Text>
        <Text style={s.link}>{open ? 'Hide' : 'Can she apply?'}</Text>
      </Pressable>
      {open && (
        <View style={s.box}>
          {fit.reasons.map((r, i) => (
            <Text key={i} style={s.line}>
              <Text style={{ color: r.ok === true ? C.green : r.ok === false ? C.red : C.muted, fontWeight: '700' }}>{r.ok === true ? '✓ ' : r.ok === false ? '✗ ' : '• '}</Text>
              {r.text}
            </Text>
          ))}
          {fit.reasons.length === 0 && <Text style={s.line}>Not enough detail in the ad: check the notice.</Text>}
        </View>
      )}
    </View>
  );
}

export function Deadlines({ job }: { job: Job }) {
  const d = adFacts(job).deadlines;
  const name = job.org && job.org !== job.title ? job.org : job.title;
  const rows: [string, string][] = [];
  if (d.lastDate) rows.push(['Last date', d.lastDate]);
  if (d.hardCopy) rows.push(['Hard copy must reach by', d.hardCopy]);
  if (d.interview) rows.push(['Interview / walk-in', d.interview]);
  if (!rows.length) return null;
  return (
    <View style={s.deadlines}>
      {rows.map(([label, date]) => {
        const left = daysLeft(date);
        return (
          <View key={label} style={s.rowBetween}>
            <Text style={[s.line, left >= 0 && left <= 5 && { color: C.red, fontWeight: '600' }]}>
              {label}: {fmt(date)}{left > 0 ? ` · ${left}d left` : left === 0 ? ' · today' : ' · passed'}
            </Text>
            {left >= 0 && (
              <Pressable onPress={() => Linking.openURL(calendarLink(`${label}: ${name}`, date, `${job.title}\n${job.url}`))} hitSlop={6}>
                <Text style={s.link}>+ Calendar</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function PlaceAndPay({ job }: { job: Job }) {
  const travel = travelFromGurgaon(job);
  return (
    <View style={{ gap: 3 }}>
      {travel && <Text style={s.meta}>📍 {travel}</Text>}
      <Text style={s.meta}>₹ {payNote(job)}</Text>
    </View>
  );
}

export function ApplyChecklist({
  job, checked, onToggle, scoreInputs, onError,
}: { job: Job; checked: string[]; onToggle: (key: string) => void; scoreInputs: ScoreInputs; onError: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const f = adFacts(job);
  const table = tableFor(institutionName(job));
  const score = academicScore(scoreInputs, table);
  const mode = [f.how.online && 'online form', f.how.email && 'email', f.how.hardCopy && 'hard copy by post', f.how.walkIn && 'walk-in interview'].filter(Boolean).join(' + ');
  const done = f.docs.filter((d) => checked.includes(d.key)).length;
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable onPress={() => setOpen((v) => !v)} style={s.rowBetween} hitSlop={6} accessibilityRole="button">
        <Text style={s.sectionHead}>📋 Apply checklist ({done}/{f.docs.length})</Text>
        <Text style={s.link}>{open ? 'Hide' : 'Show'}</Text>
      </Pressable>
      {open && (
        <View style={s.box}>
          <Text style={s.line}><Text style={s.bold}>How to apply: </Text>{mode || 'not stated: see the notice'}</Text>
          <Text style={s.line}><Text style={s.bold}>Fee: </Text>{f.fee?.text ?? 'not stated: see the notice'}</Text>
          <Text style={[s.line, s.bold, { marginTop: 6 }]}>Documents</Text>
          {f.docs.map((d) => {
            const on = checked.includes(d.key);
            return (
              <Pressable key={d.key} onPress={() => onToggle(d.key)} style={s.check} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={[s.tick, on && { color: C.green }]}>{on ? '☑' : '☐'}</Text>
                <Text style={[s.line, { flex: 1 }, on && { color: C.muted, textDecorationLine: 'line-through' }]}>{d.label}</Text>
              </Pressable>
            );
          })}
          <View style={[s.scoreBox, f.apiAsked && { borderColor: C.accent }]}>
            <Text style={s.line}>
              <Text style={s.bold}>UGC academic score ({table === '3B' ? 'colleges' : 'universities'}): {score.total}/100</Text>
              {f.apiAsked ? ' · this ad asks for it' : ''}
            </Text>
            <Text style={s.small}>Used only to shortlist for interview. Edit her figures on the Resumes tab.</Text>
            <Pressable
              onPress={async () => {
                try {
                  const pdf = await scoreSheetPdf(job);
                  await previewPdf(pdf.uri, 'Academic score sheet');
                } catch (e) {
                  onError(e instanceof Error ? e.message : String(e));
                }
              }}
              hitSlop={6}
            >
              <Text style={[s.link, { marginTop: 4 }]}>View score sheet (PDF)</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badge: { fontSize: 13, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  good: { backgroundColor: C.greenSoft, color: C.green },
  warn: { backgroundColor: C.amberSoft, color: '#8A5A00' },
  bad: { backgroundColor: C.redSoft, color: C.red },
  link: { fontSize: 13, color: C.accent, fontWeight: '600' },
  box: { backgroundColor: C.bg, borderRadius: 8, padding: 8, marginTop: 6, gap: 4 },
  line: { fontSize: 13, color: C.text, lineHeight: 18 },
  bold: { fontWeight: '700' },
  small: { fontSize: 12, color: C.muted, marginTop: 2 },
  meta: { fontSize: 13, color: C.muted, lineHeight: 18 },
  deadlines: { marginTop: 8, gap: 4 },
  sectionHead: { fontSize: 13, fontWeight: '700', color: C.text },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 2 },
  tick: { fontSize: 16, color: C.muted, lineHeight: 18 },
  scoreBox: { borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 8, marginTop: 8, backgroundColor: '#fff' },
});
