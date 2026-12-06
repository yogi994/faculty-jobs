// Phone reminders before deadlines of jobs she saved or applied to:
// 7 and 2 days before the last date, 2 days before a hard-copy date, and the
// day before an interview. Rescheduled whenever her lists change.
import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform } from 'react-native';
import { deadlines } from './adFacts';
import type { Job } from './config';

const PREFIX = 'deadline-';
const CHANNEL = 'deadlines';

type Item = { job: Job; interviewDate?: string | null };

const at9 = (isoDate: string, daysBefore: number) => {
  const d = new Date(`${isoDate}T09:00:00`);
  d.setDate(d.getDate() - daysBefore);
  return d;
};

export async function scheduleDeadlineReminders(items: Item[]) {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Application deadlines', importance: AndroidImportance.HIGH });
    }
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(existing.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    const now = Date.now();
    for (const { job, interviewDate } of items) {
      const d = deadlines(job);
      const name = job.org && job.org !== job.title ? job.org : job.title;
      const plan: [string, Date, string][] = [];
      if (d.lastDate) {
        plan.push([`${PREFIX}${job.id}-7`, at9(d.lastDate, 7), `Last date in 7 days: ${name}`]);
        plan.push([`${PREFIX}${job.id}-2`, at9(d.lastDate, 2), `Last date in 2 days: ${name}`]);
      }
      if (d.hardCopy) plan.push([`${PREFIX}${job.id}-hc`, at9(d.hardCopy, 2), `Hard copy must reach in 2 days: ${name}`]);
      const iv = interviewDate ?? d.interview;
      if (iv) plan.push([`${PREFIX}${job.id}-iv`, at9(iv, 1), `Interview tomorrow: ${name}`]);
      for (const [identifier, date, title] of plan) {
        if (date.getTime() <= now) continue;
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: { title, body: job.title, ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}) },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date, ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}) },
        });
      }
    }
  } catch {
    // Reminders are a convenience; never block the app on them.
  }
}
