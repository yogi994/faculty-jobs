// Scores how well a job fits her CV (0-100) and explains why.
// Profile (kept generic, no personal details): PhD in Commerce (2025),
// UGC-NET JRF; teaches corporate finance, company law, accountancy and
// financial management; researches corporate governance and women's
// leadership; ~1.5 years post-PhD; wants Delhi NCR, ideally Gurugram.

import { fieldOf } from './field.js';

const has = (re, t) => re.test(t);

const RESEARCH = /corporate governance|\besg\b|women|gender|\bcsr\b|business ethics/i;
const METHODS = /spss|smartpls|pls-sem|structural equation|nvivo|quantitative research|research methodolog/i;
const BOTH_LEVELS = /assistant\s*\/\s*associate|assistant\s*(or|&|and)\s*associate|associate\s*\/\s*assistant/i;
const SENIOR_ONLY = /^(?!.*assistant).*\b(associate professor|professor|dean|director|head)\b/i;
const GRADE_I = /grade[- ]?i\b(?!i)|3\+?\s*years?[^.]{0,40}post[- ]?(ph\.?\s?d|doctoral)|post[- ]?(ph\.?\s?d|doctoral)[^.]{0,40}(three|3)\s*years?/i;
const MANY_YEARS = /(\d{1,2})\+?\s*(?:(?:-|to)\s*\d{1,2}\s*)?years?\s*(?:of\s*)?(?:post[- ]?ph\.?\s?d\.?\s*|relevant\s*|professional\s*|academic\s*|teaching\s*|industry\s*|work\s*|or\s*|and\s*|\/\s*)*experience/i;

const GURUGRAM = /gurugram|gurgaon|manesar/i;
const CORE_NCR = /delhi|noida|gautam buddha nagar|faridabad|ghaziabad|dwarka|sonipat/i;
const PERMANENT_GOVT = /hpsc|uppsc|upessc|rpsc|dsssb|university of delhi|delhi university|\(du\)|mahavidyalaya|central university|\bcuh\b|government (college|university)|\bnit\b|national institute|\biit\b|\biiit\b|\biim\b|niftem|gurugram university|gautam buddha university|\bdtu\b|delhi technological|\bnsut\b|ggsipu|ip university|ambedkar university|maharshi dayanand|\bmdu\b|kurukshetra university|state university/i;
const NOT_PERMANENT = /guest|visiting|adjunct|contract|ad[- ]?hoc|temporary|part[- ]time|skill assistant|online program/i;

// A post in another subject, or one that doesn't name its subject, can't climb
// the list on location and level alone.
const CAP = { yours: 100, unclear: 50, other: 25 };

function subject(job, text) {
  const { field, core, reason } = fieldOf({ title: job.title, org: job.org, text, seats: job.seats });
  if (field === 'yours') return { field, part: [core ? 40 : 30, true, reason] };
  return field === 'other' ? { field, part: [0, false, reason] } : { field, part: [16, null, reason] };
}

function level(title, text) {
  if (has(SENIOR_ONLY, title)) return [0, false, 'Senior post: needs more experience than you have'];
  if (has(GRADE_I, text)) return [6, false, 'Asks for 3+ years post-PhD; you have about 1.5 (Grade II only)'];
  const yrs = Number(text.match(MANY_YEARS)?.[1] ?? 0);
  if (yrs >= 5) return [8, false, `Asks for ${yrs}+ years' experience; you have under 3`];
  if (has(BOTH_LEVELS, title)) return [16, true, 'Assistant or Associate: you fit the Assistant level'];
  return [20, true, 'Assistant Professor: matches your level (PhD + NET-JRF)'];
}

function place(job) {
  const t = `${job.title} ${job.org} ${job.location ?? ''}`;
  if (has(GURUGRAM, t)) return [25, true, 'Gurugram: your first choice'];
  if (has(CORE_NCR, t) || job.region === 'Delhi') return [21, true, 'Delhi NCR'];
  if (job.region === 'Haryana' || job.region === 'UP-NCR') return [13, null, `${job.region}, outside core NCR`];
  return [4, false, 'Rajasthan: you want to move to NCR'];
}

function institution(job, text) {
  const t = `${job.title} ${job.org} ${text}`;
  if (has(PERMANENT_GOVT, t)) return [15, true, 'Government institution: UGC pay scale'];
  if (job.preferred) return [13, true, 'Well-regarded institution'];
  return [6, null, 'Private institution: check the pay beats your current salary'];
}

export function scoreJob(job) {
  const text = `${job.qualification ?? ''} ${job.summary ?? ''} ${job.details ?? ''} ${job.adText ?? ''}`;
  const { field, part } = subject(job, text);
  const parts = [part, level(job.title, text), place(job), institution(job, text)];
  let score = parts.reduce((n, [p]) => n + p, 0);
  const reasons = parts.map(([, ok, text]) => ({ ok, text }));
  const temp = job.title.match(NOT_PERMANENT)?.[0];
  if (temp) {
    score -= 15;
    reasons.push({ ok: false, text: `${temp[0].toUpperCase()}${temp.slice(1).toLowerCase()} post: a step down from your permanent job` });
  }
  // Small bonuses from the full ad text, when there is one.
  const subjectFits = field === 'yours';
  const ad = job.details || job.adText;
  if (subjectFits && ad && has(RESEARCH, ad)) {
    score += 5;
    reasons.push({ ok: true, text: 'Ad mentions governance / leadership / ESG: your research area' });
  }
  if (subjectFits && ad && has(METHODS, ad)) {
    score += 3;
    reasons.push({ ok: true, text: 'Wants research-methods skills you have (SPSS / PLS-SEM / NVivo)' });
  }
  if (!ad && !job.qualification && (job.summary ?? '').length < 80) reasons.push({ ok: null, text: 'Scored from the title only' });
  return { field, subjectMatch: field === 'yours', matchScore: Math.max(0, Math.min(CAP[field], score)), matchReasons: reasons };
}
