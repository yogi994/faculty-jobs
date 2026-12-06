// Google sign-in on the phone, for reading resumes from her Drive folder.
import { GoogleSignin, isCancelledResponse, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { DRIVE_SCOPE, GOOGLE_WEB_CLIENT_ID } from './config';

export const googleConfigured = !!GOOGLE_WEB_CLIENT_ID;
let configured = false;
function setup() {
  if (configured || !googleConfigured) return;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, scopes: [DRIVE_SCOPE] });
  configured = true;
}

// A Drive access token. Without `interactive` it only works if she has signed
// in before (no screen is shown); with it, Google's account picker opens.
export async function driveToken(interactive: boolean): Promise<string | null> {
  if (!googleConfigured) return null;
  setup();
  try {
    if (GoogleSignin.hasPreviousSignIn()) {
      const silent = await GoogleSignin.signInSilently();
      if (silent.type === 'success') return (await GoogleSignin.getTokens()).accessToken;
    }
    if (!interactive) return null;
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (isCancelledResponse(res) || !isSuccessResponse(res)) return null;
    if (!res.data.scopes?.includes(DRIVE_SCOPE)) {
      const more = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!more || !isSuccessResponse(more)) return null;
    }
    return (await GoogleSignin.getTokens()).accessToken;
  } catch (e) {
    if (interactive) throw e;
    return null;
  }
}

export function googleEmail(): string | null {
  if (!googleConfigured) return null;
  setup();
  return GoogleSignin.getCurrentUser()?.user.email ?? null;
}

export async function googleSignOut() {
  if (!googleConfigured) return;
  setup();
  await GoogleSignin.signOut();
}

// The phone app attaches files through its own mail composer; no Gmail access needed.
export async function gmailToken(_interactive: boolean): Promise<string | null> {
  return null;
}
export function forgetGmailToken() {}
