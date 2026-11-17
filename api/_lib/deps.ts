import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { sendMail } from "./email.js";
import { RateLimitError } from "./passwordReset.js";
import type { Deps, ResetRecord } from "./passwordReset.js";

// The real pieces the password reset needs: Firebase (accounts and a small database) and Gmail.
// Tests replace them with fakes through setDeps().

const DAY_MS = 24 * 60 * 60 * 1000;

export const app = () => {
  const existing = getApps()[0];
  if (existing) return existing;
  const key = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!key) throw new Error("The server setting FIREBASE_SERVICE_ACCOUNT is missing. Add it in Vercel > Settings > Environment Variables.");
  return initializeApp({ credential: cert(JSON.parse(key)) });
};

export const db = () => getFirestore(app());

const realDeps = (): Deps => ({
  store: {
    get: async (key) => {
      const snap = await db().collection("passwordResets").doc(key).get();
      return snap.exists ? (snap.data() as ResetRecord) : null;
    },
    set: async (key, record) => {
      // deleteAt lets Firestore remove old records by itself (turn on a TTL policy for passwordResets.deleteAt).
      await db().collection("passwordResets").doc(key).set({ ...record, deleteAt: Timestamp.fromMillis(record.expiresAt + DAY_MS) });
    },
    delete: async (key) => {
      await db().collection("passwordResets").doc(key).delete();
    },
    // Counts one guess in one step, so parallel guesses cannot beat the limit.
    attempt: (key, now, maxAttempts) =>
      db().runTransaction(async (tx) => {
        const ref = db().collection("passwordResets").doc(key);
        const snap = await tx.get(ref);
        const data = snap.data() as ResetRecord | undefined;
        if (!snap.exists || !data || now > data.expiresAt || data.attempts >= maxAttempts) return null;
        tx.update(ref, { attempts: data.attempts + 1 });
        return { ...data, attempts: data.attempts + 1 };
      }),
  },
  auth: {
    findUid: async (email) => {
      try {
        return (await getAuth(app()).getUserByEmail(email)).uid;
      } catch (e) {
        if ((e as { code?: string }).code === "auth/user-not-found") return null;
        throw e;
      }
    },
    setPassword: async (uid, password) => {
      await getAuth(app()).updateUser(uid, { password, emailVerified: true });
      await getAuth(app()).revokeRefreshTokens(uid); // signs out every device that still has the old password
    },
  },
  send: (to, message) => sendMail({ to, ...message }),
  limit: async (key, max, message) => {
    await db().runTransaction(async (tx) => {
      const ref = db().collection("limits").doc(key);
      const snap = await tx.get(ref);
      const n = snap.exists ? Number(snap.data()?.count) || 0 : 0;
      if (n >= max) throw new RateLimitError(message);
      tx.set(ref, { count: n + 1, expiresAt: Timestamp.fromMillis(Date.now() + 2 * DAY_MS) });
    });
  },
});

let deps: Deps | null = null;
export const getDeps = (): Deps => (deps ??= realDeps());
export const setDeps = (d: Deps | null): void => {
  deps = d;
};
