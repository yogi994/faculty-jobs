// Practical facts read from an ad's text: deadlines, how to apply, the fee
// and the documents to send. Rule-based; anything not found is left out so
// she checks the notice rather than trusting a guess.
import type { Job } from './config';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number) => {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2020 || y > 2035) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
const mon = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;

const DATE = String.raw`(\d{1,2})(?:st|nd|rd|th)?[\s.\/-]*(?:(\d{1,2})|([A-Za-z]{3,9}))[\s.,\/-]*(\d{4}|\d{2})\b|([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})`;

export function parseDate(s: string): string | null {
  const m = s.match(new RegExp(DATE));
  if (!m) return null;
  if (m[5]) return mon(m[5]) ? iso(+m[7], mon(m[5]), +m[6]) : null;
  const month = m[2] ? +m[2] : mon(m[3] ?? '');
  return month ? iso(+m[4], month, +m[1]) : null;
}

// First date within `span` characters after a phrase.
function dateAfter(text: string, phrase: RegExp, span = 120): string | null {
  for (const m of text.matchAll(new RegExp(phrase.source, 'gi'))) {
    const d = parseDate(text.slice(m.index! + m[0].length, m.index! + m[0].length + span));
    if (d) return d;
  }
  return null;
}

const textOf = (job: Partial<Job>) => [job.title, job.qualification, job.summary, job.adText ?? job.details].filter(Boolean).join('\n');

export type Deadlines = { lastDate: string | null; hardCopy: string | null; interview: string | null };

export function deadlines(job: Partial<Job>): Deadlines {
  const t = textOf(job);
  const hardCopy = dateAfter(t, /(?:hard\s*copy|printed copy|physical copy|by (?:speed |registered )?post)[^.\n]{0,80}?(?:on or before|by|before|latest by|till|upto|up to|:)/);
  const interview = dateAfter(t, /(?:walk[- ]?in(?: interview)?|interview will be held|date of interview|interview on)[^.\n]{0,40}?(?:on|:|date)?/);
  const last =
    job.lastDate ??
    dateAfter(t, /(?:last date|closing date|due date|apply (?:on or )?before|applications? (?:must|should) reach[^.\n]{0,40}?by|on or before)[^.\n]{0,40}?/);
  return { lastDate: last, hardCopy, interview };
}

export type HowToApply = { online: boolean; email: boolean; hardCopy: boolean; walkIn: boolean };
export type Fee = { text: string } | null;
export type DocItem = { key: string; label: string };

const DOCS: [string, RegExp, string][] = [
  ['form', /application form|prescribed (?:form|format|proforma)/i, 'Application form (prescribed format)'],
  ['api', /\bapi\b|academic (?:performance|score)|score sheet|self[- ]?(?:assessment|appraisal)|table 3 ?[ab]/i, 'Academic score (API) sheet'],
  ['cv', /\bcv\b|curriculum vitae|resume|bio[- ]?data/i, 'CV'],
  ['certs', /(?:self[- ]attested )?(?:copies of )?(?:certificates|mark ?sheets|testimonials)/i, 'Self-attested degree certificates and mark sheets'],
  ['net', /\bnet\b|jrf|slet|\bset\b/i, 'NET-JRF certificate'],
  ['phd', /ph\.? ?d/i, 'Ph.D. degree / provisional certificate'],
  ['exp', /experience certificate|proof of experience/i, 'Experience certificate (Banasthali)'],
  ['noc', /\bnoc\b|no[- ]objection|proper channel|through proper channel/i, 'NOC from Banasthali (or apply through proper channel)'],
  ['pubs', /reprints?|copies of (?:research )?(?:papers|publications)|publication(?:s)? (?:copies|proof)/i, 'Copies of the two papers'],
  ['statement', /teaching (?:philosophy|statement)|research (?:statement|proposal|plan)|statement of purpose/i, 'Teaching / research statement'],
  ['refs', /referees?|references?\b|letters? of recommendation/i, 'Referee names (or letters)'],
  ['photo', /photograph|passport[- ]size/i, 'Passport-size photographs'],
  ['id', /aadhaar|aadhar|photo id|identity proof/i, 'Photo ID (Aadhaar)'],
  ['dd', /demand draft|\bd\.?d\.?\b|bank draft/i, 'Fee demand draft / payment receipt'],
];

export function adFacts(job: Partial<Job>) {
  const t = textOf(job);
  const how: HowToApply = {
    online: /apply online|online application|online (?:mode|portal|form)|register (?:online|on the portal)|recruitment portal/i.test(t) || !!job.applyUrl,
    email: /\bemail\b.{0,40}(?:application|cv|resume|apply)|(?:send|mail|submit).{0,40}\b[\w.+-]+@[\w-]+\.[\w.]+/i.test(t) || !!job.applyEmail,
    hardCopy: /hard\s*copy|printed copy|by (?:speed |registered )?post|send (?:the )?(?:application|form) to|should reach/i.test(t),
    walkIn: /walk[- ]?in/i.test(t),
  };
  // Fee: the sentence that mentions an amount next to "fee".
  const feeM = t.match(/[^.\n]{0,60}\b(?:application|registration|processing|examination) fee[^.\n]{0,120}/i);
  const amount = feeM?.[0].match(/(?:rs\.?|inr|₹)\s*[\d,]+(?:\/-)?|[\d,]{3,}\s*\/-/gi);
  const noFee = /no (?:application )?fee|fee.{0,20}(?:nil|not required|exempt)/i.test(t);
  const fee: Fee = noFee ? { text: 'No application fee' } : amount ? { text: feeM![0].trim().replace(/\s+/g, ' ') } : null;
  const docs: DocItem[] = DOCS.filter(([, rx]) => rx.test(t)).map(([key, , label]) => ({ key, label }));
  // Always needed for an application, whether or not the ad lists them.
  for (const [key, label] of [['cv', 'CV'], ['certs', 'Self-attested degree certificates and mark sheets']] as const) {
    if (!docs.some((d) => d.key === key)) docs.push({ key, label });
  }
  const apiAsked = docs.some((d) => d.key === 'api');
  return { how, fee, docs, apiAsked, deadlines: deadlines(job) };
}

// Google Calendar "add event" link (works on phone and computer, no sign-in to the app).
export function calendarLink(title: string, date: string, details: string) {
  const d = date.replace(/-/g, '');
  const next = new Date(new Date(date).getTime() + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${d}/${next}`, details });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
