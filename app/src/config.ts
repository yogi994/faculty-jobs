// Where the collector publishes the jobs list (updated every few hours).
export const JOBS_URL =
  process.env.EXPO_PUBLIC_JOBS_URL ?? 'https://raw.githubusercontent.com/yogi994/faculty-jobs/main/data/jobs.json';

// Google sign-in for reading resumes from her Google Drive folder.
// OAuth client IDs are public identifiers, not secrets. The web client ID is
// used by both the web app and Android (Android also needs its own client,
// registered with the app's package name and signing fingerprint).
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
// Web only: lets the site save the email as a Gmail draft with the PDFs attached
// (a web page can't attach files to a mail link). It can't send or read mail.
export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.compose';

export const REGIONS = ['Delhi', 'Haryana', 'Rajasthan', 'UP-NCR'] as const;
export type Region = (typeof REGIONS)[number];

export type Job = {
  id: string;
  title: string;
  org: string;
  url: string;
  region: Region;
  source: string;
  postedAt: string | null;
  lastDate: string | null;
  firstSeen: string;
  qualification?: string;
  summary?: string;
  // Full ad text (official notice, LinkedIn description or listing page), for the cover-letter rules.
  adText?: string | null;
  details?: string;
  advtNo?: string;
  subjectMatch: boolean;
  // Is the post in her subject? 'other' posts are listed under Unrelated.
  field?: 'yours' | 'unclear' | 'other';
  preferred: boolean;
  official?: boolean;
  location?: string;
  // Direct ways to apply, when the ad gives them (LinkedIn posts).
  applyUrl?: string | null;
  applyEmail?: string | null;
  // Fit with her CV, 0-100, with the reasons behind it.
  matchScore?: number;
  matchReasons?: { ok: boolean | null; text: string }[];
  // Number of posts, when the ad states it.
  openings?: number | null;
  institution?: Institution | null;
  // Seats for her subjects, and for the whole ad, by reservation category.
  seats?: Seats | null;
  // Official notification PDFs.
  notices?: { url: string; inApp: boolean }[];
};

export type Seats = {
  subjects: { subject: string; posts: number; categories: Record<string, number> | null }[];
  totals: Record<string, number> | null;
  ocr: boolean;
};

export type Reviews = {
  source: string;
  url: string;
  scope: string; // 'Assistant Professors' or 'all staff'
  count: number | null;
  overall: number;
  culture: number | null;
  workLife: number | null;
  jobSecurity: number | null;
  salary: number | null;
  careerGrowth: number | null;
  skillDevelopment: number | null;
  praised: string[];
  criticised: string[];
  likes: string[];
  dislikes: string[];
};

export type Institution = {
  name: string;
  website: string;
  type: 'Government' | 'Private';
  note: string | null;
  reviews: Reviews | null;
};

export type JobsFile = { updatedAt: string; jobs: Job[] };
