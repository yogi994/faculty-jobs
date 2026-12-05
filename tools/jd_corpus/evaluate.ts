// Runs the cover-letter rules over the job-ad corpus and reports how well they
// cover what real ads ask for.   node tools/jd_corpus/evaluate.ts [--samples N]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REQ_LABEL, REQ_RX, ruleCoverLetter, type Req } from '../../app/src/ruleLetter.ts';

const DIR = join(import.meta.dirname, '../../data/jd-corpus');
type Ad = { id: string; source: string; url: string; title: string; org: string; location: string | null; text: string };
const ads: Ad[] = [];
const seen = new Set<string>();
for (const f of readdirSync(DIR).filter((f) => f.endsWith('.jsonl'))) {
  for (const line of readFileSync(join(DIR, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const ad = JSON.parse(line) as Ad;
    if (!seen.has(ad.id)) (seen.add(ad.id), ads.push(ad));
  }
}
const N = ads.length;
const pct = (n: number) => `${((100 * n) / N).toFixed(0)}%`.padStart(4);

const reqCount = new Map<string, number>();
const areaCount = new Map<string, number>();
const warnCount = new Map<string, number>();
let coverSum = 0;
const words: number[] = [];
const problems: string[] = [];
const results = ads.map((ad) => {
  const job = { id: ad.id, title: ad.title, org: ad.org, location: ad.location ?? undefined, adText: ad.text, url: ad.url };
  const r = ruleCoverLetter(job, { phone: '+91-XXXXXXXXXX', email: 'name@example.com' }, new Date('2026-12-05'));
  for (const q of r.analysis.reqs) reqCount.set(q, (reqCount.get(q) ?? 0) + 1);
  areaCount.set(r.analysis.areas[0], (areaCount.get(r.analysis.areas[0]) ?? 0) + 1);
  for (const w of r.warnings) {
    const k = w.replace(/\d+/g, 'N').slice(0, 60);
    warnCount.set(k, (warnCount.get(k) ?? 0) + 1);
  }
  const asked = r.analysis.reqs.filter((q) => !['statements', 'logistics'].includes(q)).length;
  const cov = asked ? r.answered.length / asked : 1;
  coverSum += Math.min(cov, 1);
  const body = r.letter.split('Respected Sir/Madam,')[1]?.split('Yours sincerely')[0] ?? '';
  const wc = body.split(/\s+/).filter(Boolean).length;
  words.push(wc);
  if (/undefined|null|NaN|\[|\]|your institution/.test(r.letter)) problems.push(`${ad.id}: placeholder/undefined in letter`);
  if (wc < 250 || wc > 600) problems.push(`${ad.id}: ${wc} words`);
  return { ad, r, cov };
});

// Requirement-like sentences no rule recognises: where the rules may be missing something.
const CUE = /\b(should|must|required|requirement|desirable|preferred|essential|eligib|candidates? (?:with|having)|responsib|expected to|ability to|knowledge of|experience in)\b/i;
const unmatched = new Map<string, number>();
const STOP = new Set('the and for with of to in a an or be as by on at is are will should must have has from that this their any all candidates candidate required preferred desirable essential experience ability knowledge eligible eligibility apply post posts position positions also can who which other per'.split(' '));
for (const { ad } of results) {
  for (const s of ad.text.split(/(?<=[.;:\n])\s+/)) {
    if (!CUE.test(s) || s.length > 300) continue;
    if ((Object.keys(REQ_RX) as Req[]).some((q) => REQ_RX[q].test(s))) continue;
    const toks = s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
    for (let i = 0; i < toks.length - 1; i++) {
      const bg = `${toks[i]} ${toks[i + 1]}`;
      unmatched.set(bg, (unmatched.get(bg) ?? 0) + 1);
    }
  }
}

const sorted = <K,>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
words.sort((a, b) => a - b);
const out: string[] = [];
out.push(`# Cover-letter rules vs ${N} real job ads`, '');
out.push(`Sources: ${[...new Set(ads.map((a) => a.source))].map((s) => `${s} ${ads.filter((a) => a.source === s).length}`).join(', ')}`, '');
out.push(`Average share of each ad's requirements the letter answers: ${((100 * coverSum) / N).toFixed(1)}%`);
out.push(`Letter body length: median ${words[Math.floor(N / 2)]} words (min ${words[0]}, max ${words[N - 1]})`, '');
out.push('## How often ads ask for each thing', '');
for (const [q, n] of sorted(reqCount)) out.push(`- ${REQ_LABEL[q as Req].padEnd(36)} ${pct(n)}  (${n})`);
out.push('', '## Main subject area detected', '');
for (const [a, n] of sorted(areaCount)) out.push(`- ${a.padEnd(12)} ${pct(n)}  (${n})`);
out.push('', '## Warnings raised', '');
for (const [w, n] of sorted(warnCount)) out.push(`- ${pct(n)} ${w}…`);
out.push('', '## Requirement-like phrases no rule matches (top 40)', '');
out.push(sorted(unmatched).slice(0, 40).map(([b, n]) => `${b} (${n})`).join(', '));
out.push('', `## Problems (${problems.length})`, '', ...problems.slice(0, 30));
writeFileSync(join(DIR, 'report.md'), out.join('\n') + '\n');
console.log(out.join('\n'));

const samples = Number(process.argv[process.argv.indexOf('--samples') + 1]) || 0;
if (samples) {
  const pick = results.filter((_, i) => i % Math.max(1, Math.floor(N / samples)) === 0).slice(0, samples);
  writeFileSync(
    join(DIR, 'samples.md'),
    pick.map(({ ad, r, cov }) => `## ${ad.title}\n${ad.url}\n\nAreas: ${r.analysis.areas.slice(0, 3).join(', ')} · answered ${(cov * 100).toFixed(0)}% · gaps: ${r.gaps.join(', ') || 'none'}\nWarnings: ${r.warnings.join(' / ') || 'none'}\n\n\`\`\`\n${r.letter}\n\`\`\`\n`).join('\n'),
  );
  console.log(`\nWrote ${pick.length} sample letters to data/jd-corpus/samples.md`);
}
