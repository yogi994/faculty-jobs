// Can she apply? A quick verdict for each job card, from the same rules that
// write the cover letter, plus the collector's match reasons.
import { yearsSince } from './apiScore';
import type { Job } from './config';
import { analyzeAd, AREA_LABEL, FIT, GAPS, REQ_LABEL } from './ruleLetter';

export type Verdict = 'eligible' | 'partial' | 'no' | 'unknown';
export type Fit = { verdict: Verdict; reasons: { ok: boolean | null; text: string }[] };

const TEACHING_SINCE = '2024-01-01'; // Banasthali
const SRF_YEARS = 2.3; // Sep 2021 – Dec 2023; some institutions count it, most don't

export function fitOf(job: Job, now = new Date()): Fit {
  const a = analyzeAd(job);
  const reasons: Fit['reasons'] = [];
  let verdict: Verdict = 'eligible';
  const lower = (v: Verdict) => {
    const rank = { eligible: 0, unknown: 1, partial: 2, no: 3 } as const;
    if (rank[v] > rank[verdict]) verdict = v;
  };

  // Level
  if (a.level === 'associate' || a.level === 'professor') {
    lower('no');
    reasons.push({ ok: false, text: `${a.level === 'associate' ? 'Associate Professor' : 'Professor'} post: needs more years than she has` });
  } else if (a.level === 'assistant') {
    reasons.push({ ok: true, text: 'Assistant Professor: PhD + NET-JRF meet the UGC minimum' });
  }

  // Subject
  const top = a.areas[0];
  const subjectText = `${job.title} ${job.summary ?? ''} ${job.adText ?? job.details ?? ''}`;
  if (job.field === 'other') {
    lower('no');
    reasons.push({ ok: false, text: 'The ad is for another subject, not commerce or management' });
  } else if (job.field === 'unclear') {
    lower('unknown');
    reasons.push({ ok: null, text: 'Subject not stated: check the notice' });
  } else if (top && FIT[top] === 'weak' && !job.subjectMatch) {
    lower('no');
    reasons.push({ ok: false, text: `Subject is ${AREA_LABEL[top]}, outside her teaching record` });
  } else if (top && FIT[top] === 'partial') {
    lower('partial');
    reasons.push({ ok: null, text: `${AREA_LABEL[top]}: related to her work, not her main subject` });
  } else if (top && (FIT[top] === 'strong' || job.subjectMatch)) {
    reasons.push({ ok: true, text: `${AREA_LABEL[top]}: her subject` });
  } else if (!subjectText.trim() || !top) {
    lower('unknown');
    reasons.push({ ok: null, text: 'Subject not stated: check the notice' });
  }

  // Experience
  const have = yearsSince(TEACHING_SINCE, now);
  // Ads that also hire Associate Professors / Professors usually state the
  // long experience requirement for those posts, not for Assistant Professor.
  const multiLevel = a.level === 'assistant' && /associate\s*prof|\bprofessors?\b(?!\s*of practice)[^.\n]{0,40}(?:post|position)|(?:^|[^t]\s)professor\s*[,&/]/i.test(subjectText.replace(/assistant\s*professors?/gi, ''));
  if (a.experienceYears !== null && a.experienceYears >= 8 && multiLevel) {
    reasons.push({ ok: null, text: `${a.experienceYears} yrs experience mentioned: likely for the senior posts in this ad; check the Assistant Professor criteria` });
  } else if (a.experienceYears !== null && a.experienceYears > have) {
    if (a.experienceYears <= have + SRF_YEARS) {
      lower('partial');
      reasons.push({ ok: null, text: `Asks for ${a.experienceYears} yrs; she has ${have.toFixed(1)} yrs teaching (${(have + SRF_YEARS).toFixed(1)} if SRF years count)` });
    } else {
      lower('no');
      reasons.push({ ok: false, text: `Asks for ${a.experienceYears} yrs experience; she has ${have.toFixed(1)}` });
    }
  } else if (a.experienceYears !== null) {
    reasons.push({ ok: true, text: `Asks for ${a.experienceYears} yrs; she has ${have.toFixed(1)}` });
  }

  // Things the ad wants that are not on her CV
  const gaps = GAPS.filter((g) => a.reqs.includes(g));
  if (gaps.length) {
    lower('partial');
    reasons.push({ ok: null, text: `Wants ${gaps.map((g) => REQ_LABEL[g].toLowerCase()).join(', ')}: not on her CV` });
  }
  if (a.contract) reasons.push({ ok: null, text: 'Contract / temporary post' });

  return { verdict, reasons };
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  eligible: '✅ Eligible',
  partial: '⚠ Partly eligible',
  no: '✗ Not eligible',
  unknown: '? Check notice',
};
