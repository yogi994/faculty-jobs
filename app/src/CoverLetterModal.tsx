import { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Job } from './config';
import { adFacts } from './adFacts';
import { CoverLetter, CoverLetterError, generateCoverLetter, LETTER_FORMAT, letterAsEmail, letterPdf, loadLetters, saveLetter, scoreSheetPdf } from './coverLetter';
import { gmailToken, googleConfigured } from './google';
import { composeEmail, EmailResult, isWeb } from './platform';
import { contactFor, loadApiKey, Resume, resumeFile } from './resumes';
import { ruleCoverLetter } from './ruleLetter';

const C = { bg: '#F6F7F9', text: '#1B1F24', muted: '#667085', line: '#E4E7EC', accent: '#1F4E79', accentSoft: '#E3ECF5', green: '#1E7B4F', greenSoft: '#E2F3EA', red: '#B42318', amberSoft: '#FFF4D6' };

type Stage = 'setup' | 'working' | 'review' | 'sent';

export function CoverLetterModal({
  job, resumes, defaultResumeId, onClose, onGoToResumes, onMarkApplied,
}: {
  job: Job | null;
  resumes: Resume[];
  defaultResumeId: string | null;
  onClose: () => void;
  onGoToResumes: () => void;
  onMarkApplied: (jobId: string) => void;
}) {
  const [stage, setStage] = useState<Stage>('setup');
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  // The letter goes in the email itself; a PDF copy only if the ad asks for one.
  const [attachPdf, setAttachPdf] = useState(false);
  // UGC academic score sheet, on by default when the ad asks for it.
  const [attachScore, setAttachScore] = useState(false);
  const [letter, setLetter] = useState('');
  const [usedNotice, setUsedNotice] = useState<boolean | null>(null);
  const [hasKey, setHasKey] = useState(true);
  const [sent, setSent] = useState<EmailResult | null>(null);
  const [template, setTemplate] = useState(LETTER_FORMAT);
  // What the ad asks for, from the rules: shown above the letter.
  const [check, setCheck] = useState<{ answered: string[]; gaps: string[]; warnings: string[] } | null>(null);

  // Open with the last draft for this job, if there is one.
  useEffect(() => {
    if (!job) return;
    loadApiKey().then((k) => setHasKey(!!k)).catch(() => setHasKey(false));
    loadLetters().then((all) => {
      setError(null);
      setNotes('');
      setUsedNotice(null);
      setCheck(null);
      setAttachScore(adFacts(job).apiAsked);
      const d = all[job.id];
      const fallback = resumes.find((r) => r.id === defaultResumeId)?.id ?? resumes[0]?.id ?? null;
      if (d) {
        setResumeId(resumes.some((r) => r.id === d.resumeId) ? d.resumeId : fallback);
        setTo(d.to);
        setSubject(d.subject);
        setEmailBody(d.emailBody);
        setLetter(d.letter);
        setTemplate(d.template ?? 1);
        setStage('review');
      } else {
        setResumeId(fallback);
        setTo(job.applyEmail ?? '');
        setSubject('');
        setEmailBody('');
        setLetter('');
        setTemplate(LETTER_FORMAT);
        setStage('setup');
      }
    });
  }, [job, resumes, defaultResumeId]);

  if (!job) return null;
  const resume = resumes.find((r) => r.id === resumeId) ?? null;

  const draft = (): CoverLetter => ({
    jobId: job.id, resumeId: resumeId ?? '', to: to.trim(), subject, emailBody, letter, createdAt: new Date().toISOString(), template,
  });

  // Instant letter from the rules and her CV; no key, no cost.
  const writeFromRules = async () => {
    setError(null);
    setProgress('Reading your resume…');
    setStage('working');
    const r = ruleCoverLetter(job, await contactFor(resume));
    setSubject(r.subject);
    setEmailBody(r.emailBody);
    setLetter(r.letter);
    setUsedNotice(null);
    setCheck({ answered: r.answered, gaps: r.gaps, warnings: r.warnings });
    setTemplate(LETTER_FORMAT);
    await saveLetter({ ...draft(), subject: r.subject, emailBody: r.emailBody, letter: r.letter, template: LETTER_FORMAT });
    setStage('review');
  };

  const generate = async () => {
    if (!resume) return;
    setError(null);
    const apiKey = await loadApiKey();
    if (!apiKey) {
      setHasKey(false);
      return;
    }
    setStage('working');
    try {
      const out = await generateCoverLetter({ job, resume, apiKey, notes, onStage: setProgress });
      setSubject(out.subject);
      setEmailBody(out.emailBody);
      setLetter(out.letter);
      setUsedNotice(out.usedNotice);
      setTemplate(LETTER_FORMAT);
      await saveLetter({ ...draft(), subject: out.subject, emailBody: out.emailBody, letter: out.letter, template: LETTER_FORMAT });
      setStage('review');
    } catch (e) {
      setError(e instanceof CoverLetterError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`);
      setStage(letter ? 'review' : 'setup');
    }
  };

  // Approve: open a pre-filled email with the letter as its text and the resume attached.
  const approve = async () => {
    if (!resume) return;
    setError(null);
    try {
      // On the website, Gmail permission is asked right at the tap (pop-ups
      // need one) so the PDFs can go into a real Gmail draft.
      if (isWeb && googleConfigured) await gmailToken(true).catch(() => null);
      await saveLetter(draft());
      setProgress('Preparing the email…');
      setStage('working');
      const cv = { uri: await resumeFile(resume), name: resume.fileName };
      const result = await composeEmail({
        to: to.trim() ? to.split(/[,;\s]+/).filter(Boolean) : [],
        subject,
        body: letterAsEmail(letter),
        attachments: [...(attachPdf ? [await letterPdf(letter, job)] : []), cv, ...(attachScore ? [await scoreSheetPdf(job)] : [])],
      });
      setSent(result);
      setStage('sent');
    } catch (e) {
      setError(`Could not open the email: ${e instanceof Error ? e.message : String(e)}`);
      setStage('review');
    }
  };

  const noResumes = resumes.length === 0;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.screen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={s.bar}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={s.barBtn}>✕ Close</Text>
          </Pressable>
          <Text style={s.barTitle} numberOfLines={1}>Cover letter</Text>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
            <Text style={s.jobTitle}>{job.title}</Text>
            {!!job.org && job.org !== job.title && <Text style={s.muted}>{job.org}</Text>}

            {noResumes && (
              <View style={s.notice}>
                <Text style={s.noticeText}>Add a resume first: it is attached to the email.</Text>
                <Pressable onPress={onGoToResumes} hitSlop={6}>
                  <Text style={s.link}>Go to the Resumes tab ›</Text>
                </Pressable>
              </View>
            )}

            {stage === 'working' && (
              <View style={s.working}>
                <ActivityIndicator size="large" color={C.accent} />
                <Text style={s.muted}>{progress}</Text>
                <Text style={s.small}>This can take up to a minute.</Text>
              </View>
            )}

            {(stage === 'setup' || stage === 'review') && !noResumes && (
              <>
                <Text style={s.label}>Resume</Text>
                <View style={s.chips}>
                  {resumes.map((r) => (
                    <Pressable key={r.id} onPress={() => setResumeId(r.id)} style={[s.chip, resumeId === r.id && s.chipOn]} accessibilityState={{ selected: resumeId === r.id }}>
                      <Text style={[s.chipText, resumeId === r.id && s.chipTextOn]}>{r.label}</Text>
                    </Pressable>
                  ))}
                </View>
                {hasKey && <Text style={s.label}>Anything to stress? (for Claude, optional)</Text>}
                {hasKey && <TextInput
                  style={[s.input, { minHeight: 60 }]}
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  placeholder="e.g. mention the SmartPLS workshop; I can teach Business Analytics"
                  placeholderTextColor={C.muted}
                />}
              </>
            )}

            {stage === 'setup' && !noResumes && (
              <>
                <Pressable onPress={writeFromRules} disabled={!resume} style={[s.primary, !resume && { opacity: 0.5 }]} accessibilityRole="button">
                  <Text style={s.primaryText}>Write cover letter</Text>
                </Pressable>
                <Text style={s.small}>Written instantly from her CV, matched to what this ad asks for. Free, works offline.</Text>
                {hasKey ? (
                  <Pressable onPress={generate} disabled={!resume} style={[s.secondary, { marginTop: 12 }]} accessibilityRole="button">
                    <Text style={s.secondaryText}>✨ Write with Claude instead</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={onGoToResumes} hitSlop={6}>
                    <Text style={s.link}>Want Claude to write it? Add an API key on the Resumes tab ›</Text>
                  </Pressable>
                )}
              </>
            )}

            {error && <Text style={s.error}>{error}</Text>}

            {stage === 'review' && (
              <>
                {template < LETTER_FORMAT && (
                  <View style={s.notice}>
                    <Text style={s.noticeText}>This draft was written in the older, longer format. The new letter is about 240 words, easier to read on a phone; paper titles are left to the CV.</Text>
                    <Pressable onPress={writeFromRules} hitSlop={6} accessibilityRole="button">
                      <Text style={[s.noticeText, { color: C.accent, fontWeight: '700', marginTop: 6 }]}>Rewrite in the new format (replaces this draft)</Text>
                    </Pressable>
                  </View>
                )}
                {check && (
                  <View style={s.check}>
                    <Text style={s.checkHead}>What this ad asks for</Text>
                    {check.answered.length > 0 && <Text style={s.checkLine}><Text style={{ color: C.green, fontWeight: '700' }}>✓ Answered: </Text>{check.answered.join(', ')}</Text>}
                    {check.gaps.length > 0 && <Text style={s.checkLine}><Text style={{ color: C.red, fontWeight: '700' }}>✗ Not on her CV (not claimed): </Text>{check.gaps.join(', ')}</Text>}
                    {check.warnings.map((w, i) => <Text key={i} style={s.checkLine}>⚠ {w}</Text>)}
                  </View>
                )}
                {usedNotice === false && (
                  <Text style={s.warn}>The official notice could not be downloaded, so the letter is based on the ad details only. Check it against the notice.</Text>
                )}
                <Text style={s.help}>Read and edit the letter below. {isWeb ? 'Nothing is sent until you approve and then send it from Gmail.' : 'Nothing is sent until you approve and then press Send in your email app.'}</Text>
                <Text style={s.label}>To</Text>
                <TextInput style={s.input} value={to} onChangeText={setTo} placeholder="recruitment@university.ac.in" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
                {!job.applyEmail && !to.trim() && (
                  <Text style={s.small}>The ad gives no application email. Find it in the notice, or leave this empty and fill it in later.</Text>
                )}
                <Text style={s.label}>Subject</Text>
                <TextInput style={s.input} value={subject} onChangeText={setSubject} />
                <Text style={s.label}>Cover letter (the email message)</Text>
                <TextInput style={[s.input, s.letter]} value={letter} onChangeText={setLetter} multiline textAlignVertical="top" />
                <Text style={s.small}>The email starts at the salutation; the date and address lines are used only in the PDF copy.</Text>
                <View style={[s.row, { alignItems: 'center', marginTop: 10 }]}>
                  <Switch value={attachPdf} onValueChange={setAttachPdf} />
                  <Text style={[s.small, { flex: 1, marginTop: 0 }]}>Also attach the letter as a PDF (only if the ad asks for a cover letter document)</Text>
                </View>
                <View style={[s.row, { alignItems: 'center', marginTop: 10 }]}>
                  <Switch value={attachScore} onValueChange={setAttachScore} />
                  <Text style={[s.small, { flex: 1, marginTop: 0 }]}>Attach the UGC academic score (API) sheet{adFacts(job).apiAsked ? ' (this ad asks for it)' : ''}</Text>
                </View>
                <Text style={s.small}>Attachments: {[attachPdf && 'cover letter PDF', resume?.fileName ?? 'resume', attachScore && 'academic score sheet'].filter(Boolean).join(' + ')}</Text>
                <View style={s.row}>
                  <Pressable onPress={hasKey ? generate : writeFromRules} style={s.secondary} accessibilityRole="button">
                    <Text style={s.secondaryText}>{hasKey ? '✨ Claude' : '↻ Reset'}</Text>
                  </Pressable>
                  <Pressable onPress={approve} disabled={!resume || !letter.trim()} style={[s.primary, { flex: 1, marginTop: 0 }, (!resume || !letter.trim()) && { opacity: 0.5 }]} accessibilityRole="button">
                    <Text style={s.primaryText}>Approve → draft email</Text>
                  </Pressable>
                </View>
              </>
            )}

            {stage === 'sent' && (
              <View style={s.done}>
                {sent?.mode === 'draft' ? (
                  <>
                    <Text style={s.doneTitle}>Saved in Gmail Drafts, with attachments</Text>
                    <Text style={s.muted}>
                      The draft has the address, subject, cover letter and {[attachPdf && 'letter PDF', resume?.fileName ?? 'resume', attachScore && 'score sheet'].filter(Boolean).join(', ')} attached. Open it, check it and press Send.
                    </Text>
                    {!!sent.gmailUrl && (
                      <Pressable onPress={() => Linking.openURL(sent.gmailUrl!)} style={[s.primary, { marginTop: 12 }]}>
                        <Text style={s.primaryText}>Open the draft in Gmail ↗</Text>
                      </Pressable>
                    )}
                  </>
                ) : sent?.mode === 'gmail' ? (
                  <>
                    <Text style={s.doneTitle}>{attachPdf || attachScore ? 'PDFs downloaded' : 'Resume downloaded'}</Text>
                    <Text style={s.muted}>
                      Open Gmail below: the address, subject and cover letter are filled in. Drag the downloaded {attachPdf || attachScore ? 'PDFs' : `resume (${resume?.fileName})`} into
                      the message, then send it or close it to keep it as a draft.
                    </Text>
                    {!!sent.gmailUrl && (
                      <Pressable onPress={() => Linking.openURL(sent.gmailUrl!)} style={[s.primary, { marginTop: 12 }]}>
                        <Text style={s.primaryText}>Open Gmail ↗</Text>
                      </Pressable>
                    )}
                  </>
                ) : sent?.mode === 'shared' ? (
                  <>
                    <Text style={s.doneTitle}>{attachPdf || attachScore ? 'PDFs shared' : 'Resume shared'}</Text>
                    <Text style={s.muted}>In Gmail, add the address ({to.trim() || 'from the notice'}) and subject, then send or keep it as a draft.</Text>
                  </>
                ) : (
                  <>
                    <Text style={s.doneTitle}>Email opened with your cover letter</Text>
                    <Text style={s.muted}>Send it from your email app, or save it there as a draft.</Text>
                  </>
                )}
                <Text style={[s.muted, { marginTop: 8 }]}>Did you send it?</Text>
                <View style={[s.row, { marginTop: 12 }]}>
                  <Pressable onPress={() => { onMarkApplied(job.id); onClose(); }} style={[s.primary, { flex: 1, marginTop: 0 }]}>
                    <Text style={s.primaryText}>Yes, mark applied</Text>
                  </Pressable>
                  <Pressable onPress={() => setStage('review')} style={s.secondary}>
                    <Text style={s.secondaryText}>Not yet</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: '#fff' },
  barBtn: { fontSize: 14, fontWeight: '700', color: C.accent },
  barTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: C.text },
  body: { padding: 16, paddingBottom: 48 },
  jobTitle: { fontSize: 16, fontWeight: '700', color: C.text, lineHeight: 21 },
  muted: { fontSize: 13, color: C.muted, marginTop: 2, lineHeight: 18 },
  small: { fontSize: 12, color: C.muted, marginTop: 4 },
  help: { fontSize: 13, color: C.text, marginTop: 12, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '700', color: C.muted, marginTop: 14, marginBottom: 6, textTransform: 'uppercase' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: C.text },
  letter: { minHeight: 380, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { fontSize: 13, color: C.text },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  primary: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', marginTop: 18 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondary: { borderWidth: 1, borderColor: C.accent, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center' },
  secondaryText: { color: C.accent, fontWeight: '700', fontSize: 15 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16, alignItems: 'center' },
  link: { color: C.accent, fontWeight: '600', fontSize: 13, marginTop: 6 },
  error: { color: C.red, marginTop: 12, lineHeight: 18 },
  warn: { backgroundColor: C.amberSoft, color: C.text, padding: 8, borderRadius: 8, marginTop: 12, fontSize: 13, lineHeight: 18, overflow: 'hidden' },
  notice: { backgroundColor: C.accentSoft, padding: 10, borderRadius: 8, marginTop: 12 },
  noticeText: { color: C.text, fontSize: 13 },
  working: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  check: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, marginTop: 12, gap: 4 },
  checkHead: { fontSize: 12, fontWeight: '700', color: C.muted, textTransform: 'uppercase' },
  checkLine: { fontSize: 13, color: C.text, lineHeight: 18 },
  done: { backgroundColor: C.greenSoft, padding: 14, borderRadius: 10, marginTop: 16 },
  doneTitle: { fontSize: 15, fontWeight: '700', color: C.green },
});
