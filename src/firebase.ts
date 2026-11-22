import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import type { Auth } from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
import type { Firestore } from "firebase/firestore";

// The Firebase settings come from the private ".env" file (see ".env.example"), not from the source code,
// so they are not committed to GitHub. They are still sent to the browser when the site runs: that is how
// Firebase web apps work. What actually protects the data is the Firestore rules (firestore.rules).
const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every(Boolean);

const app = firebaseConfigured ? initializeApp(config) : null;

export const auth: Auth | null = app ? getAuth(app) : null;
export const db: Firestore | null = app
  ? initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    })
  : null;
