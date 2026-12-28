import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

export function isFirebaseAdminConfigured() {
  return Boolean(env.firebase.projectId && env.firebase.clientEmail && env.firebase.privateKey);
}

function getFirebaseAdminApp() {
  if (!isFirebaseAdminConfigured()) {
    throw new ApiError(
      503,
      'Firebase Google Authentication is awaiting server configuration (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).'
    );
  }
  const existing = getApps().find((a) => a.name === 'micro360-auth');
  if (existing) return existing;
  return initializeApp(
    {
      credential: cert({
        projectId: env.firebase.projectId,
        clientEmail: env.firebase.clientEmail,
        privateKey: env.firebase.privateKey,
      }),
    },
    'micro360-auth'
  );
}

export async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    throw new ApiError(400, 'Firebase ID token is required.');
  }
  const app = getFirebaseAdminApp();
  try {
    const decoded = await getAuth(app).verifyIdToken(idToken, true);
    if (!decoded.email) {
      throw new ApiError(400, 'Verified Google account does not expose an email address.');
    }
    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: decoded.name || '',
      picture: decoded.picture || null,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired Firebase Google credential.');
  }
}
