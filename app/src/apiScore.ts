// UGC academic score ("API score sheet") for Assistant Professor shortlisting,
// as in the UGC Regulations 2018, Appendix II: Table 3A (universities) and
// Table 3B (colleges). Values checked against the Gazette text.
// The score is used only to shortlist for interview; selection is on the
// interview alone.

export type ScoreTable = '3A' | '3B';

export type ScoreInputs = {
  graduationPct: number;
  pgPct: number;
  mphilPct: number | null;
  phd: boolean;
  net: 'jrf' | 'net' | 'set' | null;
  papers: number; // in peer-reviewed or UGC-listed journals
  teachingSince: string; // ISO date regular teaching began
  awards: 'national' | 'state' | null; // highest level
};

// From her CV (B.Com 64.94% 2015, M.Com 76% 2017, Ph.D. 2025, NET-JRF 2019,
// two journal papers, teaching at Banasthali since January 2024).
export const DEFAULT_INPUTS: ScoreInputs = {
  graduationPct: 64.94,
  pgPct: 76,
  mphilPct: null,
  phd: true,
  net: 'jrf',
  papers: 2,
  teachingSince: '2024-01-01',
  awards: null,
};

const T = {
  '3A': {
    title: 'Table 3A: Assistant Professor in Universities',
    grad: [[80, 15], [60, 13], [55, 10], [45, 5]],
    pg: [[80, 25], [60, 23], [55, 20]],
    mphil: [[60, 7], [55, 5]],
    phd: 30,
    mphilPhdMax: 30,
    net: { jrf: 7, net: 5, set: 3 },
    perPaper: 2,
    papersMax: 10,
    teachingMax: 10,
  },
  '3B': {
    title: 'Table 3B: Assistant Professor in Colleges',
    grad: [[80, 21], [60, 19], [55, 16], [45, 10]],
    pg: [[80, 25], [60, 23], [55, 20]],
    mphil: [[60, 7], [55, 5]],
    phd: 25,
    mphilPhdMax: 25,
    net: { jrf: 10, net: 8, set: 5 },
    perPaper: 2,
    papersMax: 6,
    teachingMax: 10,
  },
} as const;

const band = (pct: number | null, bands: readonly (readonly [number, number])[]) =>
  pct === null ? 0 : (bands.find(([min]) => pct >= min)?.[1] ?? 0);

export type ScoreRow = { item: string; claim: string; points: number; max: number };

export function yearsSince(iso: string, now = new Date()) {
  return Math.max(0, (now.getTime() - new Date(iso).getTime()) / (365.25 * 86400000));
}

export function academicScore(inp: ScoreInputs, table: ScoreTable, now = new Date()) {
  const t = T[table];
  const years = yearsSince(inp.teachingSince, now);
  const mphil = band(inp.mphilPct, t.mphil);
  const phd = inp.phd ? t.phd : 0;
  const rows: ScoreRow[] = [
    { item: 'Graduation', claim: `${inp.graduationPct}%`, points: band(inp.graduationPct, t.grad), max: t.grad[0][1] },
    { item: 'Post-Graduation', claim: `${inp.pgPct}%`, points: band(inp.pgPct, t.pg), max: t.pg[0][1] },
    { item: 'M.Phil. + Ph.D.', claim: [inp.mphilPct !== null ? `M.Phil. ${inp.mphilPct}%` : null, inp.phd ? 'Ph.D. awarded' : null].filter(Boolean).join(', ') || '—', points: Math.min(mphil + phd, t.mphilPhdMax), max: t.mphilPhdMax },
    { item: 'NET with JRF / NET / SET', claim: inp.net === 'jrf' ? 'NET with JRF' : inp.net === 'net' ? 'NET' : inp.net === 'set' ? 'SET/SLET' : '—', points: inp.net ? t.net[inp.net] : 0, max: t.net.jrf },
    { item: `Research publications (${t.perPaper} per paper in peer-reviewed / UGC-listed journals)`, claim: `${inp.papers} paper${inp.papers === 1 ? '' : 's'}`, points: Math.min(inp.papers * t.perPaper, t.papersMax), max: t.papersMax },
    // Less than a full year counts proportionately.
    { item: 'Teaching / post-doctoral experience (2 per year)', claim: `${years.toFixed(1)} years`, points: Math.min(Math.round(years * 2 * 10) / 10, t.teachingMax), max: t.teachingMax },
    { item: 'Awards (international/national 3, state 2)', claim: inp.awards === 'national' ? 'National/International' : inp.awards === 'state' ? 'State' : '—', points: inp.awards === 'national' ? 3 : inp.awards === 'state' ? 2 : 0, max: 3 },
  ];
  const total = Math.round(rows.reduce((n, r) => n + r.points, 0) * 10) / 10;
  return { title: t.title, rows, total, max: 100 };
}

// Universities use 3A; colleges (incl. DU colleges) use 3B.
export const tableFor = (instName: string): ScoreTable => (/college|mahavidyalaya/i.test(instName) ? '3B' : '3A');

// The sheet as plain text (web PDF) and HTML (phone PDF).
export function scoreSheet(inp: ScoreInputs, table: ScoreTable, name: string, post: string, inst: string, now = new Date()) {
  const s = academicScore(inp, table, now);
  const head = [
    'ACADEMIC SCORE (SELF-ASSESSMENT) FOR SHORTLISTING',
    `UGC Regulations 2018, Appendix II, ${s.title}`,
    '',
    `Name of the candidate: ${name}`,
    `Post applied for: ${post}`,
    `Institution: ${inst}`,
    '',
  ];
  const text = [
    ...head,
    ...s.rows.map((r, i) => `${i + 1}. ${r.item}\n     Claimed: ${r.claim}     Score: ${r.points} / ${r.max}`),
    '',
    `TOTAL SCORE: ${s.total} / ${s.max}`,
    '',
    'I certify that the information above is true; supporting documents are enclosed.',
    '',
    `Date: ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    `Signature: ____________________     (${name})`,
  ].join('\n');
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<html><head><meta charset="utf-8"><style>
    body{font-family:Georgia,serif;font-size:12pt;margin:48px;color:#111}
    h1{font-size:14pt;text-align:center;margin:0}
    p.sub{text-align:center;margin:4px 0 18px}
    table{border-collapse:collapse;width:100%;margin-top:12px}
    td,th{border:1px solid #444;padding:6px 8px;vertical-align:top}
    th{background:#eee}
    td.n{text-align:right;white-space:nowrap}
  </style></head><body>
    <h1>ACADEMIC SCORE (SELF-ASSESSMENT) FOR SHORTLISTING</h1>
    <p class="sub">UGC Regulations 2018, Appendix II, ${esc(s.title)}</p>
    <p>Name of the candidate: <b>${esc(name)}</b><br>Post applied for: ${esc(post)}<br>Institution: ${esc(inst)}</p>
    <table><tr><th>S.No.</th><th>Item</th><th>Claimed</th><th>Score</th></tr>
    ${s.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.item)}</td><td>${esc(r.claim)}</td><td class="n">${r.points} / ${r.max}</td></tr>`).join('')}
    <tr><th colspan="3" style="text-align:right">TOTAL</th><th class="n">${s.total} / ${s.max}</th></tr></table>
    <p style="margin-top:24px">I certify that the information above is true; supporting documents are enclosed.</p>
    <p>Date: ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}<br><br>Signature: ____________________ (${esc(name)})</p>
  </body></html>`;
  return { ...s, text, html };
}
