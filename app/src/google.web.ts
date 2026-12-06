// Google sign-in in the browser (Google Identity Services token flow), for
// reading resumes from her Drive folder. The token lasts an hour and is kept
// in this tab's session storage; after that she taps "Connect" again.
import { DRIVE_SCOPE, GMAIL_SCOPE, GOOGLE_WEB_CLIENT_ID } from './config';

export const googleConfigured = !!GOOGLE_WEB_CLIENT_ID;
const KEY = 'drive-token';

type Saved = { token: string; expires: number; email?: string; scope?: string };
const saved = (): Saved | null => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null;
    return s && s.expires > Date.now() + 60_000 ? s : null;
  } catch {
    return null;
  }
};

declare global {
  interface Window {
    google?: any;
  }
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Google sign-in.'));
    document.head.appendChild(s);
  });
}

async function requestToken(): Promise<string | null> {
  await loadGis();
  const resp = await new Promise<any>((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_WEB_CLIENT_ID,
      scope: `${DRIVE_SCOPE} ${GMAIL_SCOPE} email`,
      callback: resolve,
      error_callback: (e: any) => reject(new Error(e?.message ?? 'Google sign-in was closed.')),
    });
    client.requestAccessToken();
  });
  if (!resp?.access_token) return null;
  let email: string | undefined;
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${resp.access_token}` } });
    email = (await r.json()).email;
  } catch {}
  sessionStorage.setItem(KEY, JSON.stringify({ token: resp.access_token, expires: Date.now() + Number(resp.expires_in ?? 3600) * 1000, email, scope: resp.scope }));
  return resp.access_token;
}

// Must be called from a tap when `interactive` (browsers block pop-ups otherwise).
export async function driveToken(interactive: boolean): Promise<string | null> {
  if (!googleConfigured) return null;
  const s = saved();
  if (s) return s.token;
  return interactive ? requestToken() : null;
}

// A token that may save Gmail drafts. Asks again if the current sign-in
// predates that permission or she unticked it.
export async function gmailToken(interactive: boolean): Promise<string | null> {
  if (!googleConfigured) return null;
  const s = saved();
  if (s?.scope?.includes(GMAIL_SCOPE)) return s.token;
  if (!interactive) return null;
  const t = await requestToken();
  return saved()?.scope?.includes(GMAIL_SCOPE) ? t : null;
}

export function forgetGmailToken() {
  sessionStorage.removeItem(KEY);
}

export function googleEmail(): string | null {
  return saved()?.email ?? null;
}

export async function googleSignOut() {
  const s = saved();
  sessionStorage.removeItem(KEY);
  if (s && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(s.token, () => {});
}
