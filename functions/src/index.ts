import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import type { DocumentReference } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { configure, docUrl, verifyDocument } from "./links";
import { credentialsEmail, makeMailer, ownerEmail, receivedEmail, rejectionEmail } from "./mail";
import type { DocLink, Mailer, Message } from "./mail";
import { approvedPage, messagePage, rejectedPage, reviewPage } from "./pages";
import { ResetError, confirmReset, requestReset } from "./passwordReset";
import type { ResetRecord, ResetStore } from "./passwordReset";
import { newPasscode, newToken, sha256, tokenMatches } from "./security";
import { ValidationError, parseApplication } from "./validate";
import type { Application } from "./validate";

initializeApp();

// ---------- Settings (see functions/.env.example and PARTNER_APPROVAL.md) ----------
const REGION = "asia-south1";
const OWNER_EMAIL = defineString("OWNER_EMAIL", { default: "" }); // set in functions/.env (kept out of git)
const MAIL_USER = defineString("MAIL_USER", { default: "" }); // set in functions/.env (kept out of git)
const SITE_URL = defineString("SITE_URL", { default: "http://localhost:5173" });
const CLOUD_NAME = defineString("CLOUDINARY_CLOUD_NAME", { default: "girbejji" });
const CLOUD_KEY = defineString("CLOUDINARY_API_KEY", { default: "" });
const MAIL_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");
const CLOUD_SECRET = defineSecret("CLOUDINARY_API_SECRET");

const DAY = 24 * 60 * 60 * 1000;
const LINK_DAYS = 14; // how long the review link works

const db = () => getFirestore();
const mailer = (): Mailer => makeMailer(MAIL_USER.value(), MAIL_PASSWORD.value());
const setupCloudinary = (): void => configure({ cloudName: CLOUD_NAME.value(), apiKey: CLOUD_KEY.value(), apiSecret: CLOUD_SECRET.value() });
const reviewBase = (): string => `https://${REGION}-${process.env.GCLOUD_PROJECT ?? "daktarly"}.cloudfunctions.net/review`;
const loginUrl = (): string => `${SITE_URL.value().replace(/\/$/, "")}/#/login`;

// ---------- Limits: stops one person from flooding your inbox ----------
const hit = async (key: string, max: number, message: string): Promise<void> => {
  await db().runTransaction(async (tx) => {
    const ref = db().collection("limits").doc(key);
    const snap = await tx.get(ref);
    const n = snap.exists ? Number(snap.data()?.count) || 0 : 0;
    if (n >= max) throw new HttpsError("resource-exhausted", message);
    tx.set(ref, { count: n + 1, expiresAt: Timestamp.fromMillis(Date.now() + 2 * DAY) });
  });
};

// ---------- 1. A visitor sends an application ----------
export const submitApplication = onCall({ region: REGION, secrets: [MAIL_PASSWORD, CLOUD_SECRET], maxInstances: 10 }, async (request) => {
  const raw = request.data as Record<string, unknown> | null;

  // A hidden form field that real people never fill in. Bots do: they get a fake "thank you" and nothing happens.
  if (raw && typeof raw === "object" && raw.website2) return { ok: true, reference: "--------" };

  let input: Application;
  try {
    input = parseApplication(raw);
  } catch (e) {
    if (e instanceof ValidationError) throw new HttpsError("invalid-argument", e.message);
    throw e;
  }

  const day = new Date().toISOString().slice(0, 10);
  const ip = request.rawRequest?.ip ?? "unknown";
  await hit(`ip_${sha256(ip).slice(0, 24)}_${day}`, 10, "Too many applications from this connection today. Please try again tomorrow.");
  await hit(`email_${sha256(input.email).slice(0, 24)}_${day}`, 3, "Too many applications for this email today. Please try again tomorrow.");
  await hit(`all_${day}`, 300, "We are receiving too many applications right now. Please try again later.");

  const waiting = await db().collection("applications").where("email", "==", input.email).where("status", "==", "pending").limit(1).get();
  if (!waiting.empty) throw new HttpsError("already-exists", "You already have an application waiting for review. We will email you as soon as it is decided.");

  // Every document must really exist in Cloudinary.
  setupCloudinary();
  try {
    input.documents = await Promise.all(input.documents.map(verifyDocument));
  } catch (e) {
    console.warn("A document could not be verified:", e);
    throw new HttpsError("invalid-argument", "A document could not be verified. Please upload your documents again.");
  }

  const token = newToken();
  const ref = db().collection("applications").doc();
  const reference = ref.id.slice(0, 8).toUpperCase();
  await ref.set({
    ...input,
    status: "pending",
    reference,
    tokenHash: sha256(token), // the token itself is only in the email to you
    expiresAt: Timestamp.fromMillis(Date.now() + LINK_DAYS * DAY),
    createdAt: FieldValue.serverTimestamp(),
  });

  const mail = mailer();
  const links: DocLink[] = input.documents.map((doc) => ({ doc, url: docUrl(doc) }));
  const url = `${reviewBase()}?id=${ref.id}&t=${token}`;
  try {
    await mail.send({ to: OWNER_EMAIL.value(), ...ownerEmail(input, reference, links, url) });
  } catch (e) {
    // Nobody was told, so do not keep the application: the applicant can simply try again.
    console.error("Could not email the owner:", e);
    await ref.delete();
    throw new HttpsError("unavailable", "We could not send your application just now. Please try again in a few minutes.");
  }
  try {
    await mail.send({ to: input.email, ...receivedEmail(input, reference) });
  } catch (e) {
    console.warn("Could not send the confirmation to the applicant:", e); // not fatal: you already have the application
  }
  return { ok: true, reference };
});

// ---------- 2. You open the link in the email and decide ----------
const securityHeaders = (res: { set: (k: string, v: string) => unknown }): void => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer"); // the address contains the secret token
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'");
};

interface Loaded {
  ref: DocumentReference;
  app: Application;
  status: string;
  expired: boolean;
}

const load = async (id: string, token: string): Promise<Loaded | null> => {
  if (!/^[A-Za-z0-9]{20}$/.test(id)) return null;
  const ref = db().collection("applications").doc(id);
  const snap = await ref.get();
  const data = snap.data();
  if (!snap.exists || !data || !tokenMatches(token, data.tokenHash)) return null;
  const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : 0;
  return { ref, app: data as unknown as Application, status: String(data.status), expired: Date.now() > expiresAt };
};

// Takes the application so that two clicks at once cannot approve it twice.
const claim = (ref: DocumentReference): Promise<boolean> =>
  db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.status !== "pending") return false;
    tx.update(ref, { status: "processing" });
    return true;
  });

const personName = (a: Application): { firstName: string; lastName: string } => {
  const full = (a.kind === "doctor" ? a.name.replace(/^dr\.?\s+/i, "") : a.contact).trim();
  const [firstName = "", ...rest] = full.split(/\s+/).filter(Boolean);
  return { firstName: firstName || "Partner", lastName: rest.join(" ") };
};

class AccountExists extends Error {}

const approve = async (id: string, ref: DocumentReference, a: Application): Promise<string> => {
  const auth = getAuth();
  const passcode = newPasscode();
  let uid = "";
  try {
    try {
      await auth.getUserByEmail(a.email);
      throw new AccountExists();
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
    }

    const role = a.kind === "doctor" ? "doctor" : "clinic_admin";
    const name = personName(a);
    const user = await auth.createUser({ email: a.email, password: passcode, displayName: `${name.firstName} ${name.lastName}`.trim(), emailVerified: true });
    uid = user.uid;
    await auth.setCustomUserClaims(uid, { role });
    await db().collection("users").doc(uid).set({
      firstName: name.firstName,
      lastName: name.lastName,
      email: a.email,
      dob: "",
      sex: "",
      photo: "",
      health: {},
      role,
      mustChangePassword: true, // they choose their own password at the first login
      applicationId: id,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await ref.update({ status: "approved", uid, decidedAt: FieldValue.serverTimestamp(), tokenHash: FieldValue.delete() });
  } catch (e) {
    // Undo whatever was done, so the application can be approved again.
    if (uid) {
      await auth.deleteUser(uid).catch(() => undefined);
      await db().collection("users").doc(uid).delete().catch(() => undefined);
    }
    await ref.update({ status: "pending" }).catch(() => undefined);
    throw e;
  }
  return passcode;
};

export const review = onRequest({ region: REGION, secrets: [MAIL_PASSWORD, CLOUD_SECRET], maxInstances: 5 }, async (req, res) => {
  securityHeaders(res);
  res.type("html");
  const body = (req.method === "POST" ? req.body : req.query) as Record<string, unknown>;
  const id = String(body?.id ?? "");
  const token = String(body?.t ?? "");

  if (req.method !== "GET" && req.method !== "POST") {
    res.status(405).send(messagePage("Not allowed", "This page can only be opened from the email."));
    return;
  }
  const found = await load(id, token);
  if (!found) {
    res.status(404).send(messagePage("Link not valid", "This link is not valid, or the application was already decided."));
    return;
  }
  if (found.expired) {
    res.status(410).send(messagePage("Link expired", "This link has expired. Ask the applicant to apply again."));
    return;
  }
  if (found.status !== "pending") {
    res.status(409).send(messagePage("Already being handled", "This application is already being processed. Please wait a moment and check your email."));
    return;
  }

  // Opening the link only shows the page. Email programs sometimes open links by themselves,
  // so nothing is decided until you press a button here.
  if (req.method === "GET") {
    setupCloudinary();
    const links: DocLink[] = (found.app.documents ?? []).map((doc) => ({ doc, url: docUrl(doc) }));
    const reference = String((found.app as unknown as { reference?: string }).reference ?? id.slice(0, 8).toUpperCase());
    res.status(200).send(reviewPage(found.app, reference, links, id, token, reviewBase()));
    return;
  }

  const action = String(body.action ?? "");
  if (action !== "approve" && action !== "reject") {
    res.status(400).send(messagePage("Choose an action", "Please press Approve or Reject."));
    return;
  }
  if (!(await claim(found.ref))) {
    res.status(409).send(messagePage("Already being handled", "This application was already decided."));
    return;
  }

  const mail = mailer();
  if (action === "reject") {
    const reason = String(body.reason ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 300);
    await found.ref.update({ status: "rejected", reason, decidedAt: FieldValue.serverTimestamp(), tokenHash: FieldValue.delete() });
    let emailed = true;
    try {
      await mail.send({ to: found.app.email, ...rejectionEmail(found.app, reason) });
    } catch (e) {
      console.error("Could not email the rejection:", e);
      emailed = false;
    }
    res.status(200).send(rejectedPage(found.app, emailed));
    return;
  }

  try {
    const passcode = await approve(id, found.ref, found.app);
    let emailed = true;
    try {
      await mail.send({ to: found.app.email, ...credentialsEmail(found.app, passcode, loginUrl()) });
    } catch (e) {
      console.error("Could not email the login details:", e);
      emailed = false;
    }
    // The passcode is never stored. If the email failed, it is shown once on this page so you can pass it on.
    res.status(200).send(approvedPage(found.app, emailed, emailed ? "" : passcode));
  } catch (e) {
    if (e instanceof AccountExists) {
      res.status(409).send(messagePage("Account already exists", `An account with ${found.app.email} already exists, so nothing was created. Open the Firebase console to handle it, or ask the applicant to use another email.`));
      return;
    }
    console.error("Approval failed:", e);
    res.status(500).send(messagePage("Something went wrong", "The account could not be created. Nothing was changed. Please open the link again and try once more."));
  }
});

// ---------- 3. Forgot password: a 6-digit code by email ----------
const DAY_MS = 24 * 60 * 60 * 1000;

const resetStore: ResetStore = {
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
  attempt: (key, now, maxAttempts) =>
    db().runTransaction(async (tx) => {
      const ref = db().collection("passwordResets").doc(key);
      const snap = await tx.get(ref);
      const data = snap.data() as ResetRecord | undefined;
      if (!snap.exists || !data || now > data.expiresAt || data.attempts >= maxAttempts) return null;
      tx.update(ref, { attempts: data.attempts + 1 });
      return { ...data, attempts: data.attempts + 1 };
    }),
};

const resetDeps = () => ({
  store: resetStore,
  auth: {
    findUid: async (email: string): Promise<string | null> => {
      try {
        return (await getAuth().getUserByEmail(email)).uid;
      } catch (e) {
        if ((e as { code?: string }).code === "auth/user-not-found") return null;
        throw e;
      }
    },
    setPassword: async (uid: string, password: string): Promise<void> => {
      await getAuth().updateUser(uid, { password, emailVerified: true });
      await getAuth().revokeRefreshTokens(uid); // signs out every device that still has the old password
    },
  },
  send: (to: string, message: Omit<Message, "to">) => mailer().send({ to, ...message }),
  limit: hit,
});

const asHttpsError = (e: unknown): never => {
  if (e instanceof ResetError) throw new HttpsError(e.kind, e.message);
  throw e;
};

export const requestPasswordReset = onCall({ region: REGION, secrets: [MAIL_PASSWORD], maxInstances: 10 }, async (request) => {
  const data = (request.data ?? {}) as { email?: unknown };
  try {
    return { ok: true, ...(await requestReset(data.email, request.rawRequest?.ip ?? "unknown", resetDeps())) };
  } catch (e) {
    return asHttpsError(e);
  }
});

export const confirmPasswordReset = onCall({ region: REGION, maxInstances: 10 }, async (request) => {
  const data = (request.data ?? {}) as { email?: unknown; code?: unknown; password?: unknown };
  try {
    await confirmReset(data.email, data.code, data.password, request.rawRequest?.ip ?? "unknown", resetDeps());
    return { ok: true };
  } catch (e) {
    return asHttpsError(e);
  }
});
