// Rule-based cover letter: reads the job ad, works out what the post asks for,
// and answers each point with facts from her CV. Nothing is invented: every
// sentence comes from PROFILE below. No network, no API key, no cost.
//
// The rules were designed and tested against ~1,000+ real Assistant Professor
// ads in Commerce and Management (tools/jd_corpus). Run the test harness after
// changing anything here:  node tools/jd_corpus/evaluate.ts
//
// This file must stay free of React Native imports so Node can run it.
import type { Job } from './config';

// ---------------------------------------------------------------------------
// Her CV. Professional facts only (all public on her CV/LinkedIn); phone and
// email are entered in the app and kept on the device.
// ---------------------------------------------------------------------------
export const PROFILE = {
  name: 'Dr. Ritu Purohit',
  post: 'Assistant Professor, Department of Commerce and Management',
  employer: 'Banasthali Vidyapith',
  employerPlace: 'Tonk, Rajasthan – 304022',
  since: 'January 2024',
  phd: {
    university: 'Banasthali Vidyapith',
    year: 'April 2025',
    thesis: 'Training Women for Leadership and Corporate Governance through Synthesis of Eastern and Western Practices',
  },
  masters: 'M.Com from the University of Rajasthan (2017) with 76% marks',
  net: 'UGC-NET JRF in Commerce (2019)',
  srf: 'Senior Research Fellow (2021–2023)',
  cohort: 'about 250 students per course',
  publications:
    'two journal papers, including one in Madhya Bharti (UGC CARE Group I, 2024) on the barriers women face in reaching leadership positions',
  conferences: 'IIM Lucknow (2026) and the Jaipuria Institute of Management (2025)',
  hrPaper: 'a systematic literature review on HR analytics presented at IIM Lucknow (2026)',
  phdScholar: 'I currently supervise a Ph.D. scholar researching cyber incivility and employee well-being',
  software: 'SPSS, SmartPLS, NVivo and Microsoft Excel',
  fdps: 'faculty development programmes on NVivo, case writing (BIT Mesra), business model innovation and research methodology',
  club: 'I coordinate the department’s Finance Club and helped organise its conferences in 2024 and 2025',
};

type Course = { name: string; level: string; areas: Area[] };
const COURSES: Course[] = [
  { name: 'Corporate Finance', level: 'B.Com', areas: ['finance', 'commerce'] },
  { name: 'Advanced Financial Management', level: 'M.Com', areas: ['finance', 'commerce'] },
  { name: 'Strategic Financial Management', level: 'MBA', areas: ['finance', 'strategy', 'management'] },
  { name: 'Corporate Governance', level: 'MBA', areas: ['governance', 'management', 'hr', 'strategy'] },
  { name: 'Company Law', level: 'B.Com', areas: ['governance', 'commerce'] },
  { name: 'Advanced Accountancy', level: 'B.Com', areas: ['accounting', 'commerce'] },
  { name: 'Cost Accounting', level: 'BBA', areas: ['accounting', 'management'] },
  { name: 'Quantitative Research Techniques', level: 'MBA', areas: ['analytics', 'economics', 'management'] },
];

// ---------------------------------------------------------------------------
// Subject areas of the post
// ---------------------------------------------------------------------------
export type Area =
  | 'finance' | 'accounting' | 'governance' | 'hr' | 'marketing' | 'operations'
  | 'analytics' | 'economics' | 'strategy' | 'it' | 'commerce' | 'management';

export const AREA_RX: Record<Area, RegExp> = {
  finance: /\bfinanc|investment|portfolio|derivative|fintech|banking|valuation|capital markets?|wealth management|insurance/gi,
  accounting: /accounting|accountancy|\baudit|taxation|\btax(es)?\b|\bgst\b|ifrs|cost account/gi,
  governance: /corporate governance|business law|company law|corporate laws?|business ethics|\bcsr\b|\besg\b|legal aspects/gi,
  hr: /human resource|\bhrm?\b|organi[sz]ational behaviou?r|\bob\b(?! ?\/)|leadership|talent management|people analytics|industrial relations|labou?r laws?/gi,
  marketing: /marketing|consumer behaviou?r|\bbrand|advertising|\bsales\b|retail(ing)? management/gi,
  operations: /operations management|\boperations\b|supply chain|logistics|production management|quality management|project management/gi,
  analytics: /analytics|data science|statistics|quantitative techniques|econometric|machine learning|business intelligence/gi,
  economics: /economics|econometric/gi,
  strategy: /strategic management|\bstrategy\b|international business|entrepreneurship|innovation management|family business/gi,
  it: /information systems|\bmis\b|information technology management|e-?commerce|digital business/gi,
  commerce: /\bcommerce\b|b\.? ?com\b|m\.? ?com\b/gi,
  management: /\bmanagement\b|\bmba\b|\bbba\b|business administration|management studies/gi,
};

export const AREA_LABEL: Record<Area, string> = {
  finance: 'Finance', accounting: 'Accounting', governance: 'Corporate Governance and Business Law',
  hr: 'Human Resource Management and Organisational Behaviour', marketing: 'Marketing', operations: 'Operations Management',
  analytics: 'Business Analytics', economics: 'Economics', strategy: 'Strategy and Entrepreneurship', it: 'Information Systems',
  commerce: 'Commerce', management: 'Management',
};

// How well her record fits each area.
export const FIT: Record<Area, 'strong' | 'partial' | 'weak'> = {
  finance: 'strong', accounting: 'strong', governance: 'strong', commerce: 'strong',
  management: 'partial', hr: 'partial', analytics: 'partial', strategy: 'partial',
  marketing: 'weak', operations: 'weak', economics: 'weak', it: 'weak',
};

// ---------------------------------------------------------------------------
// What the ad asks for
// ---------------------------------------------------------------------------
export type Req =
  | 'phd' | 'net' | 'ugc' | 'marks' | 'experience' | 'industry' | 'publications' | 'indexed' | 'grants'
  | 'supervision' | 'conferences' | 'pedagogy' | 'accreditation' | 'curriculum' | 'mentoring' | 'admin'
  | 'events' | 'industryLinks' | 'mdp' | 'software' | 'communication' | 'researchMethods' | 'fdp'
  | 'examination' | 'interdisciplinary' | 'statements' | 'commitment' | 'walkIn' | 'logistics';

export const REQ_RX: Record<Req, RegExp> = {
  phd: /ph\.? ?d|doctorate|doctoral degree/i,
  net: /\bnet\b|\bslet\b|\bset\b(?! up)|national eligibility test|\bjrf\b/i,
  ugc: /ugc[^.]{0,40}(regulation|norm|guideline|qualification|prescribed)|as per ugc|aicte[^.]{0,30}(norm|qualification)/i,
  marks: /55 ?%|first class|good academic record|consistently good academic|60 ?%/i,
  experience: /\d+\+? ?(?:-|to)? ?\d*\+? ?years?[^.]{0,50}(teaching|experience|post[- ]?doc)|teaching experience|experience (?:in|of) teaching/i,
  industry: /industry experience|corporate experience|industrial experience|experience in (?:the )?industry/i,
  publications: /\bpublications?\b|research papers?|journal (?:articles?|papers?)|published (?:research|papers?|articles?|in (?:peer|refereed|reputed|indexed|ugc|scopus))|research (?:output|record|contributions?)|publish(?:ing)? (?:in|research)/i,
  indexed: /scopus|abdc|web of science|\bwos\b|\babs\b|\bft ?50\b|indexed journal|\bssci\b/i,
  grants: /research grants?|funded (?:research )?projects?|sponsored research|research funding|consultancy projects?/i,
  supervision: /supervis[^.]{0,30}(ph\.? ?d|doctoral|research scholar)|guid(?:e|ing) (?:ph\.? ?d|doctoral|research scholars)|research guide/i,
  conferences: /conferences?|seminars?/i,
  pedagogy: /case[- ](?:method|study|studies|based|teaching)|experiential|pedagog|innovative teaching|\bict\b|\blms\b|blended|flipped|active learning|simulation/i,
  accreditation: /\bnaac\b|\bnba\b|aacsb|\bamba\b|equis|accreditation|\bnirf\b|outcome[- ]based|\bobe\b|assurance of learning/i,
  curriculum: /curriculum|course design|syllabus|course development|course material|programme design/i,
  mentoring: /mentor|counsel+ing|student support|academic advising|guiding students/i,
  admin: /administrative|administration|committees?|institutional (?:building|development)|coordinat/i,
  events: /\bclubs?\b|events|co-?curricular|extra-?curricular|\bfests?\b/i,
  industryLinks: /industry (?:interface|connect|interaction|linkages?|collaborations?)|placements?|internships?|corporate relations|live projects/i,
  mdp: /\bmdps?\b|management development programmes?|executive education|corporate training|consultancy/i,
  software: /\bspss\b|smartpls|nvivo|\bexcel\b|python|\br\b(?: programming| software| studio)|\bstata\b|eviews|tableau|power ?bi|\bamos\b/i,
  communication: /communication skills?|(?:good|excellent|effective|strong|fluent) (?:verbal and written )?communication|command (?:over|of) (?:the )?english|fluency in english|presentation skills|proficiency in english/i,
  commitment: /dedication|dedicated|commitment|committed|passion(?:ate)? (?:for|about) teaching|discipline and|hard[- ]?working/i,
  walkIn: /walk[- ]?in/i,
  logistics: /hard copy|application form|passport[- ]size|photograph|self[- ]attested|original certificates|demand draft|application fee|by post|speed post|courier/i,
  researchMethods: /research methodology|research methods|quantitative (?:and|&) qualitative|statistical tools/i,
  fdp: /\bfdps?\b|faculty development/i,
  examination: /examination|evaluation|invigilation|assessment duties/i,
  interdisciplinary: /interdisciplinary|multidisciplinary|cross-?functional/i,
  statements: /\bcover letter|teaching (?:statement|philosophy)|research (?:statement|proposal|plan)|statement of (?:teaching|research)|\breferees?\b|names? of (?:two|three|\d) references|\breferences\b(?! only)|letters? of recommendation/i,
};

export const REQ_LABEL: Record<Req, string> = {
  phd: 'Ph.D.', net: 'NET / SET', ugc: 'UGC norms', marks: 'Minimum marks', experience: 'Teaching experience',
  industry: 'Industry experience', publications: 'Publications', indexed: 'Scopus / ABDC publications', grants: 'Research grants / projects',
  supervision: 'Ph.D. supervision', conferences: 'Conferences', pedagogy: 'Pedagogy (cases, experiential, ICT)',
  accreditation: 'Accreditation / OBE', curriculum: 'Curriculum design', mentoring: 'Student mentoring', admin: 'Administrative work',
  events: 'Clubs and events', industryLinks: 'Industry interface / placements', mdp: 'MDPs / consultancy', software: 'Software skills',
  communication: 'Communication', researchMethods: 'Research methodology', fdp: 'FDPs', examination: 'Examination duties',
  interdisciplinary: 'Interdisciplinary work', statements: 'Extra documents',
  commitment: 'Dedication / commitment', walkIn: 'Walk-in interview', logistics: 'Application paperwork',
};

// Requirements her CV can't honestly answer. The letter never claims them.
export const GAPS: Req[] = ['industry', 'indexed', 'grants', 'industryLinks', 'mdp'];

const years = (since: Date, now: Date) => (now.getTime() - since.getTime()) / (365.25 * 86400000);
const AP_SINCE = new Date('2024-01-01');

export type AdAnalysis = {
  areas: Area[]; // most relevant first
  reqs: Req[];
  experienceYears: number | null;
  government: boolean;
  contract: boolean;
  level: 'assistant' | 'associate' | 'professor' | 'unknown';
  softwareAsked: string[];
};

// Job-board footers and disclaimers that would otherwise read as requirements.
const BOILERPLATE = [
  /^.*\b(?:reference source|date posted|contact number|hiring organi[sz]ation name|organi[sz]ation profile)\s*:.*$/gim,
  /[^.\n]*(?:is based on a recruitment advertisement|presented for general reference only|official advertisement shall|shared here for|verify (?:the )?details? (?:from|with) the official|disclaimer)[^.\n]*[.\n]?/gi,
  /[^.\n]*\b(?:facultyplus|faculty plus|facultytick|whatsapp channel|telegram channel|join our)\b[^.\n]*[.\n]?/gi,
];
export function cleanAd(text: string): string {
  return BOILERPLATE.reduce((t, rx) => t.replace(rx, ' '), text);
}

export function analyzeAd(job: Pick<Job, 'title'> & Partial<Job>): AdAnalysis {
  const title = job.title ?? '';
  const subjects = (job.seats?.subjects ?? []).map((s) => s.subject).join(' ');
  const body = cleanAd([job.qualification, job.summary, job.adText ?? job.details].filter(Boolean).join('\n'));
  const all = `${title}\n${subjects}\n${body}`;

  const score = {} as Record<Area, number>;
  for (const a of Object.keys(AREA_RX) as Area[]) {
    const n = (s: string) => (s.match(AREA_RX[a]) ?? []).length;
    score[a] = n(title) * 5 + n(subjects) * 4 + Math.min(n(body), 8);
  }
  // Broad labels only win when nothing specific is named.
  score.commerce *= 0.6;
  score.management *= 0.4;
  const areas = (Object.keys(score) as Area[]).filter((a) => score[a] > 0).sort((a, b) => score[b] - score[a]);
  if (!areas.length) areas.push('commerce');
  // Which department she would apply to. A subject in the job title decides it;
  // otherwise (ads listing many departments) her best-fitting subject that the
  // ad names, so a college hiring in "Economics, Commerce and Management" gets a
  // Commerce letter, not an Economics one.
  const specific = (x: Area) => x !== 'commerce' && x !== 'management';
  const inTitle = areas.filter((x) => specific(x) && AREA_RX[x].test(title));
  for (const rx of Object.values(AREA_RX)) rx.lastIndex = 0;
  const order = { strong: 0, partial: 1, weak: 2 } as const;
  const chosen = inTitle[0] ?? [...areas].sort((x, y) => order[FIT[x]] - order[FIT[y]] || score[y] - score[x])[0];
  areas.splice(areas.indexOf(chosen), 1);
  areas.unshift(chosen);

  const reqs = (Object.keys(REQ_RX) as Req[]).filter((r) => REQ_RX[r].test(all));
  // Lowest stated years ("3–6 years" → 3), skipping figures meant for
  // industry practitioners or guest / visiting faculty.
  const exp = [...body.matchAll(/(\d{1,2})\+? ?(?:-|–|—|to)? ?\d*\+? ?years?[^.]{0,50}(?:teaching|experience)/gi)].find(
    (m) => !/industry practitioners?|professionals? from industry|guest|visiting|adjunct|professor of practice/i.test(body.slice(Math.max(0, m.index! - 80), m.index!)),
  );
  const sw = ['SPSS', 'SmartPLS', 'NVivo', 'Excel', 'Python', 'R', 'Stata', 'EViews', 'Tableau', 'Power BI', 'AMOS'].filter((s) =>
    new RegExp(s === 'R' ? '\\bR\\b(?: programming| software| studio)' : `\\b${s.replace(' ', ' ?')}\\b`, 'i').test(all),
  );
  const inst = job.institution;
  const government =
    inst?.type === 'Government' ||
    !!job.official ||
    /central university|state university|government|govt\.?|\baided\b|public service commission|\bpsc\b|ugc[- ]funded|university of delhi|delhi university/i.test(all);
  // Ads often hire at several levels; she applies as Assistant Professor whenever that level is open.
  const lvl = /\bassistant\s*(?:\/\s*associate\s*)?prof|asst\.?\s*prof/i.test(`${title}\n${body}`)
    ? 'assistant'
    : /associate\s*prof/i.test(title)
      ? 'associate'
      : /\bprofessor\b/i.test(title)
        ? 'professor'
        : 'unknown';
  return {
    areas,
    reqs,
    experienceYears: exp ? Number(exp[1]) : null,
    government,
    contract: /contract(ual)?|guest faculty|ad[- ]?hoc|visiting faculty|temporary/i.test(all),
    level: lvl,
    softwareAsked: sw,
  };
}

// ---------------------------------------------------------------------------
// Letter
// ---------------------------------------------------------------------------
export type RuleLetter = {
  subject: string;
  emailBody: string;
  letter: string;
  analysis: AdAnalysis;
  answered: string[]; // requirement labels the letter addresses
  gaps: string[]; // asked for, but not in her CV (not claimed)
  warnings: string[];
};

const join = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

// ALL-CAPS names become Title Case; a lone acronym (SRCC, SKNAU) stays as it is.
const titleCase = (s: string) => (s !== s.toUpperCase() || /^[A-Z&.]{2,7}$/.test(s) ? s : s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));

export function institutionName(job: Partial<Job>): string {
  if (job.institution?.name) return job.institution.name;
  // Job boards state the employer on its own line.
  const stated = (job.adText ?? job.details ?? '').match(/hiring organi[sz]ation(?: name)?\s*:\s*([^\n]{4,120})/i)?.[1];
  const raw = (stated ?? job.org ?? '').trim();
  const name = raw
    // "Faculty Jobs 2026 at X", "Professor Recruitment at X", "University Hiring 2026 at X"
    .replace(/^.*?\b(?:jobs?|recruitment|hiring|vacanc(?:y|ies)|openings?|notification|positions?|posts?|wanted|requirements?)\b[\s\d]*(?:at|in|@|for|-|–|:)\s+(?=[A-Z])/i, '')
    // "Job Recruitment Lakshadweep …", "Wanted Assistant Professor X"
    .replace(/^(?:(?:job|jobs|recruitment|notification|wanted|faculty|teaching|openings?|vacanc(?:y|ies)|hiring|20\d\d|assistant professors?)\b\s*[-–:]?\s*)+/i, '')
    // "X Wanted Faculty", "X - Apply by 12 Dec", "X Recruitment 2026"
    .replace(/(?<=\S)\s+(?:[-–|:]\s*)?(?:wanted|faculty wanted|requires?|recruitment|hiring|jobs?|apply|walk[- ]in|last date|notification|vacanc(?:y|ies))\b.*$/i, '')
    .replace(/^(?:at|in|for|@)\s+/i, '')
    .replace(/[\s,–-]+$/, '')
    .trim();
  // Names copied from job boards: "College , Erode", double spaces, "Of".
  return titleCase(name.length >= 4 ? name : raw)
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/^[\s,.;:–-]+/, '')
    .replace(/(?<=\S )(Of|And|For|The|In|At)\b/g, (w) => w.toLowerCase());
}

function department(job: Partial<Job>, top: Area): string {
  const text = `${job.title ?? ''}\n${job.adText ?? job.details ?? ''}`;
  const m = text.match(/(?:department|dept\.?|school|faculty|centre|center|area) of ([A-Z][A-Za-z&,\- ]{3,60}?)(?=[,.()\n;:]| (?:at|in|for|on)\b|$)/);
  const dept = m?.[1]?.trim();
  // Only trust "Department of X" when X is the subject she is applying for
  // (multi-department ads name many departments).
  const rx = new RegExp(AREA_RX[top].source, 'i');
  if (dept && dept.split(' ').length <= 7 && !/university|college|institute/i.test(dept) && (rx.test(dept) || /commerce|management|business/i.test(dept))) return dept;
  return AREA_LABEL[top];
}

// Who an Indian institution's applications go to, by the kind of institution.
function addressee(inst: string, job: Partial<Job>, a: AdAnalysis): string {
  const t = `${job.adText ?? job.details ?? ''}`;
  if (/college|mahavidyalaya/i.test(inst)) return 'The Principal';
  if (/university|vidyapith|vidyapeeth|vishwavidyalaya/i.test(inst)) return 'The Registrar';
  if (/institute|school of|business school|\biim\b|academy/i.test(inst)) return 'The Director';
  if (/\bregistrar\b/i.test(t) || a.government) return 'The Registrar';
  if (/\bprincipal\b/i.test(t)) return 'The Principal';
  if (/\bdirector\b/i.test(t)) return 'The Director';
  return 'The Chairperson, Faculty Selection Committee';
}

const fmtDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export function ruleCoverLetter(
  job: Pick<Job, 'title'> & Partial<Job>,
  contact: { phone?: string; email?: string } = {},
  now = new Date(),
): RuleLetter {
  const a = analyzeAd(job);
  const has = (r: Req) => a.reqs.includes(r);
  const P = PROFILE;
  const top = a.areas[0];
  const fit = FIT[top];
  const inst = institutionName(job) || 'your institution';
  // A management institute or business school hires into Management, even when the ad also says "Commerce".
  const bschool = top === 'commerce' && /management|business school|school of business|\bmba\b|\bbba\b/i.test(`${inst} ${job.title ?? ''}`) && !/\bcommerce\b/i.test(job.title ?? '');
  const dept = department(job, bschool ? 'management' : top);
  const post = `Assistant Professor in ${dept}`;
  const advtNo = job.advtNo?.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
  const advt = advtNo ? ` (Advt. No. ${advtNo})` : '';
  const answered = new Set<Req>();
  const warnings: string[] = [];

  // 1. Opening
  const p1 =
    `I wish to apply for the post of ${post} at ${inst}${advt}. ` +
    `I am currently working as ${P.post} at ${P.employer}, ${P.employerPlace.split(' –')[0]}, where I have taught since ${P.since}.`;

  // 2. Eligibility
  // Her M.Com + NET in Commerce clearly meets UGC norms for Commerce posts. For
  // Management/Finance posts at business schools UGC asks for a Master's in
  // Management, so the letter states her degrees and leaves the judgement to them.
  const commerceLike = !bschool && (['accounting', 'commerce'].includes(top) || (top === 'finance' && /commerce/i.test(dept + (job.title ?? ''))) || a.areas.slice(0, 2).includes('commerce')) && !/management|business/i.test(inst);
  let p2 =
    `I hold a Ph.D. in Commerce from ${P.phd.university} (${P.phd.year}), have qualified ${P.net}, and completed my ${P.masters}.`;
  answered.add('phd');
  answered.add('net');
  if (has('marks')) answered.add('marks');
  if (has('ugc') && commerceLike) {
    p2 += ' I therefore meet the qualifications prescribed for the post under the UGC Regulations, 2018.';
    answered.add('ugc');
  }

  // 3. Teaching, matched to the subject of the post
  const rank = (c: Course) => Math.min(...c.areas.map((x) => (a.areas.indexOf(x) === -1 ? 99 : a.areas.indexOf(x))));
  const courses = [...COURSES].sort((x, y) => rank(x) - rank(y)).filter((c) => rank(c) < 99).slice(0, 3);
  const picked = courses.length >= 2 ? courses : COURSES.slice(0, 3);
  const courseText = join(picked.map((c) => `${c.name} (${c.level})`));
  const apYears = years(AP_SINCE, now);
  const expText = apYears >= 2.75 ? 'nearly three years' : apYears >= 1.75 ? 'about two years' : 'over a year';
  let p3 =
    `Over ${expText} as Assistant Professor, and earlier as a ${P.srf}, I have taught ${courseText}, ` +
    `handling large cohorts of ${P.cohort}.`;
  if (has('experience')) {
    answered.add('experience');
    if (a.experienceYears !== null && a.experienceYears > Math.floor(apYears + 2)) {
      warnings.push(`The ad asks for ${a.experienceYears} years' experience; she has about ${Math.floor(apYears)} as Assistant Professor plus SRF teaching (2021–23). Check the requirement.`);
    }
  }
  if (fit === 'weak') {
    p3 += ` My teaching so far has centred on finance, accounting and corporate governance; I would bring that grounding, together with my training in research methods, to the ${AREA_LABEL[top].toLowerCase()} courses of the department.`;
    warnings.push(`This post looks like ${AREA_LABEL[top]}, which is outside her teaching record. The letter does not claim ${AREA_LABEL[top]} experience — consider whether it is worth applying.`);
  }
  const ped: string[] = ['outcome-based education', 'experiential learning activities'];
  if (has('pedagogy')) {
    if (/case/i.test(job.adText ?? job.details ?? '')) ped.push('the case method, in which I have trained through an FDP at BIT Mesra');
    answered.add('pedagogy');
  }
  // Only when the ad asks about teaching methods: the letter stays short otherwise.
  if (has('pedagogy')) p3 += ` My teaching follows ${join(ped)}.`;
  if (has('communication')) {
    p3 += ' Classes of this size have made clear, structured communication central to my teaching.';
    answered.add('communication');
  }

  // 4. Research, angled to the post
  let p4: string;
  if (top === 'hr' || top === 'management' || top === 'strategy') {
    p4 = `My research examines corporate governance and women’s leadership, drawing on both Indian and Western management thought. Recent work includes ${P.hrPaper}.`;
  } else if (top === 'analytics' || top === 'economics') {
    p4 = `My research on corporate governance and women’s leadership uses both quantitative and qualitative methods, and I work with ${P.software}.`;
    answered.add('software');
    answered.add('researchMethods');
  } else {
    p4 = `My research focuses on corporate governance and women’s leadership, which complements teaching in ${top === 'accounting' ? 'accounting, auditing and company law' : 'corporate finance and company law'}.`;
  }
  p4 += ` I have published ${P.publications}, and presented my work at ${P.conferences}.`;
  answered.add('publications');
  if (has('conferences')) answered.add('conferences');
  if (has('supervision') || top === 'hr') {
    p4 += ` ${P.phdScholar}.`;
    if (has('supervision')) answered.add('supervision');
  }
  if (has('researchMethods') && !answered.has('researchMethods')) {
    p4 += ` I am trained in quantitative and qualitative research methods and work with ${P.software}.`;
    answered.add('researchMethods');
    if (has('software')) answered.add('software');
  } else if (has('software') && !answered.has('software')) {
    p4 += ` I work with ${P.software}.`;
    answered.add('software');
  }
  const swMissing = a.softwareAsked.filter((s) => !/spss|smartpls|nvivo|excel/i.test(s));
  if (swMissing.length) warnings.push(`The ad mentions ${join(swMissing)}, which is not on her CV.`);

  // 5. Contribution beyond the classroom, chosen by what the ad stresses
  const extra: string[] = [];
  if (has('accreditation') || has('curriculum')) {
    extra.push('I map course outcomes to programme outcomes, set question papers using Bloom’s taxonomy and evaluate students on outcome attainment, which supports NAAC and NBA documentation');
    if (has('accreditation')) answered.add('accreditation');
    if (has('curriculum')) {
      extra.push('I design course material, lesson plans and experiential activities for my courses');
      answered.add('curriculum');
    }
  }
  if (has('mentoring')) {
    extra.push('I mentor students and guide undergraduate and postgraduate projects and dissertations');
    answered.add('mentoring');
  }
  if (has('events') || has('admin')) {
    extra.push(P.club);
    if (has('events')) answered.add('events');
    if (has('admin')) answered.add('admin');
  }
  if (has('examination')) {
    extra.push('I have served as an external examiner for viva-voce and project examinations');
    answered.add('examination');
  }
  if (has('fdp')) {
    extra.push(`I have attended ${P.fdps}`);
    answered.add('fdp');
  }
  if (!extra.length) extra.push(P.club, 'I mentor students and guide their projects and dissertations');
  const p5 = `Beyond teaching, ${extra.slice(0, 2).map((e, i) => (i === 0 || /^I\b/.test(e) ? e : e.charAt(0).toLowerCase() + e.slice(1))).join('; ')}.`;

  // 6. Close
  const noc = a.government || /proper channel|no objection|\bnoc\b/i.test(job.adText ?? job.details ?? '');
  if (has('commitment')) answered.add('commitment');
  if (has('walkIn')) answered.add('walkIn');
  const p6 =
    (has('walkIn')
      ? 'I would be glad to attend the walk-in interview on the date notified.'
      : 'I would be grateful for an opportunity to appear before the Selection Committee.') +
    (has('commitment') ? ' I would bring to the department the same commitment to students and to research that has shaped my work so far.' : '') +
    (noc ? ' As I am in service, I will forward my application through proper channel and obtain a No Objection Certificate from my employer as required.' : '') +
    ' My curriculum vitae is enclosed for your consideration.';

  // Gaps and other checks
  const gaps = GAPS.filter(has).map((r) => REQ_LABEL[r]);
  if (has('indexed')) warnings.push('The ad asks for Scopus/ABDC-indexed publications; hers are UGC CARE and peer-reviewed, so the letter does not claim indexing.');
  if (has('statements')) warnings.push('The ad may ask for extra documents (teaching/research statement, references). Check and attach them.');
  if (a.level === 'associate' || a.level === 'professor') warnings.push(`This looks like a ${a.level === 'associate' ? 'Associate Professor' : 'Professor'} post, which needs more years than she has.`);
  if (has('logistics')) warnings.push('The ad mentions paperwork (application form, hard copy, photograph, fee or postal copy). Check the notice for what to send besides this email.');
  if (a.contract) warnings.push('The ad mentions contract/guest/temporary terms. Check the pay before applying.');

  const contactLine = [contact.phone && `Phone: ${contact.phone}`, contact.email && `Email: ${contact.email}`].filter(Boolean).join(' | ');
  const place = job.location ?? '';
  const letter = [
    `Date: ${fmtDate(now)}`,
    '',
    ['To', addressee(inst, job, a), inst, place].filter(Boolean).join('\n'),
    '',
    `Subject: Application for the post of ${post}${advt}`,
    '',
    'Respected Sir/Madam,',
    '',
    p1, '', p2, '', p3, '', p4, '', p5, '', p6,
    '',
    'Yours sincerely,',
    '',
    [P.name, P.post, `${P.employer}, ${P.employerPlace}`, contactLine].filter(Boolean).join('\n'),
  ].join('\n');

  const subject = `Application for the post of ${post}${job.advtNo ? ` - Advt. No. ${job.advtNo}` : ''} - ${P.name}`;
  const emailBody = [
    'Respected Sir/Madam,',
    '',
    `Please find attached my cover letter and curriculum vitae for the post of ${post} at ${inst}${advt}. I would be grateful if my application is considered.`,
    '',
    'With regards,',
    P.name,
    `${P.post}, ${P.employer}`,
    contactLine,
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();

  return {
    subject,
    emailBody,
    letter,
    analysis: a,
    answered: [...answered].filter(has).map((r) => REQ_LABEL[r]),
    gaps,
    warnings,
  };
}
