import Anthropic from '@anthropic-ai/sdk';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Job } from './config';
import { isWeb, makeLetterPdf, noticeBlock, readBase64 } from './platform';
import { scoreSheet, tableFor } from './apiScore';
import { institutionName, PROFILE } from './ruleLetter';
import { loadScoreInputs, Resume, resumeFile } from './resumes';

export type CoverLetter = {
  jobId: string;
  resumeId: string;
  to: string;
  subject: string;
  emailBody: string; // short note that goes in the email itself
  letter: string; // the cover letter, attached as a PDF
  createdAt: string;
  template?: number; // letter format it was written with; older drafts are offered a rewrite
};

// Bump when the letter format changes (2 = the shorter, ~240-word letter).
export const LETTER_FORMAT = 2;

const KEY = 'cover-letters';

export async function loadLetters(): Promise<Record<string, CoverLetter>> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    return v ? JSON.parse(v) : {};
  } catch {
    return {};
  }
}

export async function saveLetter(l: CoverLetter) {
  const all = await loadLetters();
  all[l.jobId] = l;
  await AsyncStorage.setItem(KEY, JSON.stringify(all));
}

// The job's official notice, when the ad links to a PDF. University sites often
// fail (bad certificates, timeouts); the letter is then written from the ad details.
function noticeUrl(job: Job): string | null {
  return job.notices?.[0]?.url ?? (/\.pdf(\?|$)/i.test(job.url) ? job.url : null);
}

const SYSTEM = `You write cover letters for an Indian academic applying for faculty posts (mainly Assistant Professor in Commerce and Management).

Write from the attached resume only. Never invent publications, degrees, awards, courses, dates, numbers or experience that the resume does not state. If the job asks for something the resume does not show, do not claim it; lean on what is genuinely relevant instead.

The letter:
- Formal Indian academic register, first person, addressed to the appropriate authority (e.g. "The Registrar" or "The Chairperson, Selection Committee") at the institution, with the post and advertisement number in a subject line when known.
- 230-280 words (it is the email body and is read on a phone), four short paragraphs of at most 70 words each; leave paper titles, conference names and course lists beyond two or three to the attached CV: the post applied for; qualifications and eligibility (PhD, NET/JRF and anything the notice specifically requires); teaching experience matched to the subjects the post needs; research matched to the department's areas; a short close offering to attend an interview.
- Plain text with blank lines between paragraphs. No markdown, no bullet points, no placeholders like [Date] — leave the date out entirely. End with "Yours sincerely," and the candidate's name and contact details as given in the resume.

Also write an email subject line ("Application for the post of ... - Advt. No. ..." when an advertisement number is known) and a 3-4 sentence email body that says the cover letter and CV are attached, signed with the candidate's name.`;

function jobDetails(job: Job): string {
  const lines = [
    `Post / title: ${job.title}`,
    job.org && `Institution: ${job.org}`,
    job.institution?.name && job.institution.name !== job.org && `Institution (full name): ${job.institution.name}`,
    job.location && `Location: ${job.location}`,
    job.region && `Region: ${job.region}`,
    job.advtNo && `Advertisement number: ${job.advtNo}`,
    job.qualification && `Qualification asked: ${job.qualification}`,
    job.lastDate && `Last date: ${job.lastDate}`,
    job.seats?.subjects.length && `Subjects with posts: ${job.seats.subjects.map((s) => s.subject).join(', ')}`,
    job.summary && `Ad text: ${job.summary}`,
    `Ad link: ${job.url}`,
  ];
  return lines.filter(Boolean).join('\n');
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string' },
    email_body: { type: 'string' },
    letter: { type: 'string' },
  },
  required: ['subject', 'email_body', 'letter'],
  additionalProperties: false,
} as const;

export class CoverLetterError extends Error {}

export async function generateCoverLetter(opts: {
  job: Job;
  resume: Resume;
  apiKey: string;
  notes?: string;
  onStage?: (s: string) => void;
}): Promise<Pick<CoverLetter, 'subject' | 'emailBody' | 'letter'> & { usedNotice: boolean }> {
  const { job, resume, apiKey, notes, onStage } = opts;
  onStage?.('Reading the job notice…');
  const url = noticeUrl(job);
  let notice = url ? await noticeBlock(url, job) : null;
  const resumeB64 = await readBase64(await resumeFile(resume));

  const buildContent = (): Anthropic.Beta.BetaContentBlockParam[] => [
    { type: 'document', title: 'Candidate resume', source: { type: 'base64', media_type: 'application/pdf', data: resumeB64 } },
    ...(notice ? [notice] : []),
    {
      type: 'text',
      text: [
        'Write the cover letter, email subject and email body for this job.',
        '',
        jobDetails(job),
        notice ? '\nThe official notification is attached; follow what it asks for.' : '\nThe official notification could not be downloaded; work from the details above.',
        notes?.trim() ? `\nThe candidate's own notes for this application:\n${notes.trim()}` : '',
      ].join('\n'),
    },
  ];

  onStage?.('Writing the cover letter…');
  // The web version calls the API straight from the browser with her own key,
  // which never leaves her device except in the request to Anthropic.
  const client = new Anthropic({ apiKey, timeout: 5 * 60 * 1000, dangerouslyAllowBrowser: isWeb });
  const send = () =>
    client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // If the main model declines, the API retries on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: buildContent() }],
    });
  let res: Anthropic.Beta.BetaMessage;
  try {
    try {
      res = await send();
    } catch (e) {
      // A notice passed by link that Anthropic couldn't fetch: write without it.
      if (notice && notice.type === 'document' && notice.source.type === 'url' && e instanceof Anthropic.BadRequestError && !/credit|billing|balance/i.test(e.message)) {
        notice = null;
        res = await send();
      } else throw e;
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new CoverLetterError('The API key was rejected. Check it on the Resumes tab.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new CoverLetterError('This API key is not allowed to use the model. Check the key and its workspace.');
    if (e instanceof Anthropic.RateLimitError) throw new CoverLetterError('Too many requests right now. Wait a minute and try again.');
    if (e instanceof Anthropic.BadRequestError) {
      if (/credit|billing|balance/i.test(e.message)) throw new CoverLetterError('The Anthropic account has no credit left. Add credit at console.anthropic.com.');
      throw new CoverLetterError(`The request was refused: ${e.message}`);
    }
    if (e instanceof Anthropic.APIConnectionError) throw new CoverLetterError('No connection to the Claude API. Check the internet and try again.');
    if (e instanceof Anthropic.APIError) throw new CoverLetterError(`Claude API error${e.status ? ` (${e.status})` : ''}: ${e.message}`);
    throw e;
  }

  if (res.stop_reason === 'refusal') throw new CoverLetterError('Claude declined to write this letter. Try again or add notes.');
  if (res.stop_reason === 'max_tokens') throw new CoverLetterError('The letter came back cut off. Try again.');
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let out: { subject: string; email_body: string; letter: string };
  try {
    out = JSON.parse(text);
  } catch {
    throw new CoverLetterError('Could not read the letter from the reply. Try again.');
  }
  return { subject: out.subject.trim(), emailBody: out.email_body.trim(), letter: out.letter.trim(), usedNotice: !!notice };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Renders the approved letter as an A4 PDF named after the institution.
// The letter as an email body: from the salutation on. The date, address
// block and subject line belong to a printed letter; in an email the subject
// line already says it.
export function letterAsEmail(letter: string): string {
  const i = letter.search(/^(Respected|Dear)\b.*$/m);
  return (i > 0 ? letter.slice(i) : letter).trim();
}

export async function letterPdf(letter: string, job: Job): Promise<{ uri: string; name: string }> {
  const paras = letter
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br/>')}</p>`)
    .join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @page { margin: 22mm 20mm; }
    body { font-family: Georgia, 'Times New Roman', serif; font-size: 11.5pt; line-height: 1.45; color: #111; }
    p { margin: 0 0 10pt 0; text-align: justify; }
  </style></head><body>${paras}</body></html>`;
  const org = (job.institution?.name || job.org || 'Application').replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 50);
  const name = `Cover_Letter_${org || 'Application'}.pdf`;
  return { uri: await makeLetterPdf(letter, html, name), name };
}

// The UGC academic score sheet for this job, as a PDF to attach.
export async function scoreSheetPdf(job: Job): Promise<{ uri: string; name: string; total: number; table: string }> {
  const inst = institutionName(job);
  const table = tableFor(inst);
  const sheet = scoreSheet(await loadScoreInputs(), table, PROFILE.name, job.title.length < 90 ? job.title : 'Assistant Professor', inst);
  const org = inst.replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'Application';
  const name = `Academic_Score_Sheet_${org}.pdf`;
  return { uri: await makeLetterPdf(sheet.text, sheet.html, name), name, total: sheet.total, table };
}
