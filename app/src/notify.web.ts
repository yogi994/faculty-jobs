import { Job } from './config';

// The web version has no background checks or phone notifications; the
// "new since your last visit" banner covers it when the page is opened.
export async function markSeen(_jobs: Job[]) {}

export async function setUpNotifications(): Promise<boolean> {
  return true;
}
