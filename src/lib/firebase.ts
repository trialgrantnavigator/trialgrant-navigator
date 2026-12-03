import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  ReCaptchaEnterpriseProvider,
  getToken,
  initializeAppCheck,
  type AppCheck,
} from 'firebase/app-check';
import type { Firestore } from 'firebase/firestore';
import { settleWithin } from './settleWithin';

const REQUIRED_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export class FirebaseConfigError extends Error {}

/** True once .env carries a complete web config. */
export function isFirebaseConfigured(): boolean {
  return REQUIRED_KEYS.every((key) => Boolean(import.meta.env[key]));
}

/**
 * Initialized lazily rather than at module load: the repo ships without a
 * populated .env, and an eager init would crash the app before the developer
 * has filled one in.
 */
export function getFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApp();

  const missing = REQUIRED_KEYS.filter((key) => !import.meta.env[key]);
  if (missing.length > 0) {
    throw new FirebaseConfigError(
      `Missing Firebase config in .env: ${missing.join(', ')}. Copy .env.example to .env and fill in values.`,
    );
  }

  return initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  });
}

/**
 * Firestore is loaded on first use, not with the page: with its re2js
 * dependency it was ~420 KB of the ~1 MB first download (measured
 * 2026-10-07), and nothing on screen needs it before the first search or
 * the Impact page. The reference read starts right after the app mounts,
 * so it is still ready by the time anyone searches.
 */
export async function getDb(): Promise<Firestore> {
  const { getFirestore } = await import('firebase/firestore');
  return getFirestore(getFirebaseApp());
}

let appCheck: AppCheck | null = null;

const DEBUG_TOKEN_QUERY_PARAM = 'appcheck_debug';
const DEBUG_TOKEN_STORAGE_KEY = 'tgn_appcheck_debug_token';

/**
 * Lets a specific, manually-provisioned automated tester (e.g. a browser
 * agent doing a real-AI test pass) bypass reCAPTCHA attestation, without
 * weakening App Check for anyone else. This is Firebase's own supported
 * mechanism (`self.FIREBASE_APPCHECK_DEBUG_TOKEN`), not a bypass this app
 * invented -- it only does anything if the value also happens to match a
 * token an operator registered in the Firebase Console's App Check debug
 * token list, which is the actual, revocable secret. Deleting that
 * registration in the console turns this back off instantly, no redeploy.
 *
 * Read from the URL once (so an automated agent can start from one link)
 * and mirrored into sessionStorage so it survives a same-tab reload that
 * drops the query string, without persisting anywhere this app's data ever
 * leaves the browser for.
 */
function resolveDebugToken(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get(DEBUG_TOKEN_QUERY_PARAM);
    if (fromUrl) {
      sessionStorage.setItem(DEBUG_TOKEN_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(DEBUG_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * App Check attests that a request comes from the real web app rather than a
 * script hitting the endpoint directly (§5.1). It identifies the *app*, never
 * the user, so it does not compromise the anonymous, no-accounts design.
 */
export function initAppCheck(): void {
  const siteKey = import.meta.env.VITE_APP_CHECK_SITE_KEY;
  if (!siteKey || appCheck) return;

  const debugToken = resolveDebugToken();
  if (debugToken) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken;
  }

  try {
    appCheck = initializeAppCheck(getFirebaseApp(), {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Attestation being unavailable must not break the page — the proxy will
    // refuse the model call and the pipeline degrades to local ranking.
    appCheck = null;
  }
}

/** A token normally arrives in well under a second, or straight from cache. */
const APP_CHECK_TOKEN_TIMEOUT_MS = 8_000;

/**
 * True while a token request that outlived the timeout is still pending. One
 * search asks for a token three or four times in sequence; without this, a
 * stuck request would cost the full timeout on every one of them. Cleared
 * the moment that request settles, so a slow but recovering connection gets
 * tokens again.
 */
let tokenRequestStuck = false;

export async function getAppCheckToken(): Promise<string | null> {
  if (!appCheck || tokenRequestStuck) return null;

  // getToken has no limit of its own and can fail to settle at all (seen in
  // Mac Safari, 2026-10-03), which held every search on its first step
  // indefinitely. No token is a case the proxy and pipeline already handle:
  // the server refuses, and the search degrades to the local ranker with its
  // visible notice. See settleWithin.ts.
  let settled = false;
  const request = getToken(appCheck, false)
    .then((result) => result.token)
    .finally(() => {
      settled = true;
      tokenRequestStuck = false;
    });
  const token = await settleWithin<string | null>(request, APP_CHECK_TOKEN_TIMEOUT_MS, null, 'App Check token');
  if (!settled) tokenRequestStuck = true;
  return token;
}
