// Her applications after "Applied": stage, dates, notes, and a copy of the
// job so it stays visible after the ad drops off the jobs list.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Job } from './config';

export const STAGES = ['applied', 'shortlisted', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  interview: 'Interview / demo',
  offer: 'Offer',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn',
};

export type Application = {
  jobId: string;
  job: Job;
  stage: Stage;
  history: { stage: Stage; date: string }[];
  notes: string;
  interviewDate?: string | null;
};

const KEY = 'applications';
const CHECK_KEY = 'doc-checklists';
const today = () => new Date().toISOString().slice(0, 10);

export async function loadApplications(): Promise<Record<string, Application>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    return {};
  }
}
const save = (a: Record<string, Application>) => AsyncStorage.setItem(KEY, JSON.stringify(a));

export async function startApplication(all: Record<string, Application>, job: Job) {
  if (all[job.id]) return all;
  // Keep the job without the bulky ad text.
  const { adText: _a, details: _d, ...slim } = job;
  const next = { ...all, [job.id]: { jobId: job.id, job: slim as Job, stage: 'applied' as Stage, history: [{ stage: 'applied' as Stage, date: today() }], notes: '' } };
  await save(next);
  return next;
}

export async function updateApplication(all: Record<string, Application>, id: string, patch: Partial<Pick<Application, 'stage' | 'notes' | 'interviewDate'>>) {
  const cur = all[id];
  if (!cur) return all;
  const history = patch.stage && patch.stage !== cur.stage ? [...cur.history, { stage: patch.stage, date: today() }] : cur.history;
  const next = { ...all, [id]: { ...cur, ...patch, history } };
  await save(next);
  return next;
}

export async function removeApplication(all: Record<string, Application>, id: string) {
  const next = { ...all };
  delete next[id];
  await save(next);
  return next;
}

export const appliedOn = (a: Application) => a.history[0]?.date ?? today();
export const daysSince = (d: string) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);

// No word for 5 weeks after applying: worth a polite follow-up.
export const needsFollowUp = (a: Application) => a.stage === 'applied' && daysSince(appliedOn(a)) >= 35;

// Ticked documents per job.
export async function loadChecklists(): Promise<Record<string, string[]>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(CHECK_KEY)) ?? '{}');
  } catch {
    return {};
  }
}
export const saveChecklists = (c: Record<string, string[]>) => AsyncStorage.setItem(CHECK_KEY, JSON.stringify(c));
