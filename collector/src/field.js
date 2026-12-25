// Is a post in her subject? Decided from the title, then from the parts of the
// ad that name the subject (department, discipline, specialisation), and only
// then from the ad as a whole.
//   yours   - commerce / finance / accounting, or a management area
//   other   - the ad names other subjects and none of hers
//   unclear - the ad doesn't say, or couldn't be read

export const CORE = /commerce|accounting|accountancy|\bfinance\b|financial (?!economics|support|assistance|year|aid|crunch|institution)|corporate governance|company law|\bm\.?\s?com\b|\bb\.?\s?com\b|taxation(?! law)|auditing/i;
export const MGMT = /management|business administration|\bbusiness\b|\bmba\b|\bbba\b(?!\s*-?\s*ll)|\bpgdm\b/i;
export const ADJACENT = /human resources?|\bhrm?\b|organi[sz]ational behaviou?r|\bstrategy\b|strategic|marketing|business analytics|entrepreneurship|banking|insurance/i;
export const OTHER = /computer|\bcse\b|\bbca\b|\bmca\b|engineering|\bb\.?\s?tech\b|\bm\.?\s?tech\b|mathematic|actuarial|statistics|fashion|\bdesign\b|animation|\bvfx\b|\blaws?\b|\bll\.?[bm]\b|legal|pharma|nurs(?:e|ing)|physio|paramedic|\bmmlt\b|\bbpt\b|medical|child health|physics|chemistry|botany|zoology|biology|bio-?tech|\bbse\b|life science|environmental|geography|english|hindi|sanskrit|urdu|tamil|language|psychology|sociology|philosophy|history|political|economics|hotel|tourism|journalism|mass comm|media|\bfilm\b|data science|data mining|data structures|data analytics|artificial intelligence|\bai\b|cyber|block ?chain|information technology|agricultur|food|fabric|home science|human development|childhood|\bb\.\s?el\.?\s?ed|\bb\.\s?ed\b|education of training|architecture|planning|structural|visual arts|fine arts|performing arts|performance studies|\bmusic\b|\bdance\b|\byoga\b|physical education|phy\.? ?ed|sports (?:science|sciences|physio\w*|coaching|management|psychology)|defen[cs]e|combat|health informatics|healthcare informatics|public health|plantar/i;

const ONE_SUBJECT = /paramedical|nursing|pharmacy|medical|\blaw\b|journalism|architecture|haridev joshi|\bhju\b|child health/i;

// Phrases that contain "management", "commerce" etc. without naming a subject.
const NOISE = [
  /for the disciplines? of arts,[^.]{0,220}/gi, // general rules reprinted in every DU notice
  /\b(?:institutes?|college|academy) of [\w ,&]{0,40}?management(?: (?:and|&) \w+)?/gi, // names of institutions
  /technology,? entrepreneurship (?:and|&) management/gi,
  /\b(?:learning|database|classroom|class|laboratory|lab|information|health information|data|time|hostel|event|disaster|water|waste|resource|natural resources?|facility|project|construction|lms|institute|content|hotel|hospital|health) management\b(?: systems?)?/gi,
  /management (?:systems?|proceedings|committee|of (?:the )?(?:resources|critical|trust|college|institute))/gi,
  /self[- ]+financ\w*/gi,
  /policy planning|infrastructure planning|lesson plan\w*|curriculum (?:design|planning|development)|design(?:ing)? (?:and|&) (?:deliver|develop)\w*|instructional design/gi,
  /computer (?:operator|literacy|skills|knowledge)|social media|learning (?:design|content)/gi,
  /communication skills?|english (?:language )?(?:proficiency|communication)/gi,
];

// Listing sites wrap the ad in menus, tags and links to other ads.
export function adBody(text) {
  let t = (text ?? '').replace(/[\s\u200b]+/g, ' ');
  // Some links lead to a handbook or a staff page, not to an ad.
  if (/hostel rules|student handbook|faculty members? ?(?:list|directory)/i.test(t.slice(0, 1500))) return '';
  const cut = [/📣 ?OFFICIAL SOURCE/i, /View Official Notification/i, /\bTags[A-Z]/, /Save this job and get/i, /Important Links Link Details/i, /Previous article/i, /Related Jobs/i];
  for (const re of cut) {
    const i = t.search(re);
    if (i > 200) t = t.slice(0, i);
  }
  // Category links before the first sentence of the post.
  if (/^.{0,400}?(?:Teaching jobs|Jobs by Location)/i.test(t)) t = t.replace(/^.{0,600}?(?:Teaching jobs|Jobs by Location)(?=\s?[A-Z])/i, '');
  const tick = t.search(/🏢 ?NAME OF THE INSTITUTION/i);
  if (tick > 0) t = t.slice(tick);
  return t;
}
const clean = (t) => NOISE.reduce((s, re) => s.replace(re, ' '), t);

const MINE = [CORE, MGMT, ADJACENT];
const mine = (t) => MINE.some((re) => re.test(t));
const first = (re, t) => t.match(re)?.[0].trim().toLowerCase();
const mineWord = (t) => MINE.map((re) => first(re, t)).find(Boolean);
const count = (re, t) => (t.match(new RegExp(re.source, 'gi')) ?? []).length;

// The parts of an ad that say which subject the post is in.
const NAMED = [
  /(?:department|discipline|specialization)[ /]+(?:discipline[ /]+)?specialization\s*:?\s*(.{3,400}?)(?=🎓|qualification|$)/gi,
  /vacanc(?:y|ies) available in departments?:?\s*(.{3,500}?)(?=required qual|the teaching posts|$)/gi,
  /\b(?:department|dept\.?|discipline|field|areas?|subjects?) of (?!the (?:institute|university|college)|interest)(.{3,70})/gi,
  /\b(?:specialisations?|specializations?|speciali[sz]ation areas?|teaching subje(?:c)?ts?|subjects?|subject expertise|disciplines?|departments?|dept\.?|areas?) ?(?::|-|–) ?(?!as per)(.{3,120})/gi,
  /\bfaculty member (?:speciali[sz]ing )?in (.{3,50})/gi,
  /\bspeciali[sz]ing in (.{3,50})/gi,
  /assistant professors?(?:\(s\))?(?: ?\/ ?associate professors?(?: ?\/ ?professors?-?)?)? ?(?:of|in|for its|–|-|:) (?!the (?:university|college))(.{3,80})/gi,
  /\bdepartment (?:vacant position |category )?.{0,60}?\b1\. ?(.{3,60})/gi,
];
function named(t) {
  const out = [];
  for (const re of NAMED) for (const m of t.matchAll(re)) out.push(m[1]);
  return out;
}

// Returns { field, core, reason }.
export function fieldOf({ title, org, text, seats }) {
  const seat = seats?.subjects ?? [];
  if (seat.length) {
    const list = seat.map((x) => `${x.subject} ${x.posts}`).join(', ');
    return { field: 'yours', core: /commerce|financ|account/i.test(list), reason: `Seats in your subject: ${list}` };
  }

  // Title, without the institution's own name.
  const t0 = clean(title.replace(/&#0?38;/g, '&').replace(org && org !== title ? org : '\u0000', ' ').replace(/ at [A-Z].*$/, ' '));
  const isMine = mine(t0);
  const otherInTitle = OTHER.test(t0);
  if (CORE.test(t0)) return { field: 'yours', core: true, reason: 'Commerce / finance / accounting: your teaching area' };
  if (isMine) return { field: 'yours', core: false, reason: `Management area (${mineWord(t0)}): close to your field` };

  const body = clean(adBody(text));
  const parts = named(body);
  const hers = parts.filter(mine);
  // A title such as "Data Analytics" can still sit in a management department.
  if (otherInTitle) {
    if (/\bdepartment ?: ?management/i.test(body)) return { field: 'yours', core: false, reason: `${first(OTHER, t0)}, in a management department: partly your field` };
    return { field: 'other', core: false, reason: `Subject (${first(OTHER, t0)}) is outside commerce/management` };
  }
  if (hers.length) {
    const core = hers.some((p) => CORE.test(p));
    return { field: 'yours', core, reason: core ? 'Ad names commerce / finance / accounting' : `Ad names a management area (${mineWord(hers.join(' '))})` };
  }
  const others = parts.filter((p) => OTHER.test(p));
  if (others.length) return { field: 'other', core: false, reason: `Ad is for another subject (${first(OTHER, others[0])})` };

  // Nothing names the subject outright: what is the ad mostly about?
  const h = MINE.reduce((n, re) => n + count(re, body), 0);
  const o = count(OTHER, body);
  if (h && h >= o) return { field: 'yours', core: CORE.test(body), reason: CORE.test(body) ? 'Ad mentions commerce / finance / accounting' : 'Ad mentions management / business' };
  if (o >= 2 && !h) return { field: 'other', core: false, reason: `Ad is for another subject (${first(OTHER, body)})` };
  // Single-subject institutions (nursing, law, journalism...).
  const school = `${org} ${body.match(/\bschool of [^.,()]{3,40}/i)?.[0] ?? ''}`.match(ONE_SUBJECT)?.[0].toLowerCase();
  if (school) return { field: 'other', core: false, reason: `Institution teaches another subject (${school})` };
  return { field: 'unclear', core: false, reason: 'Subject not stated: check the ad' };
}
