import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { sha256 } from "./crypto.js";
import { resetCodeEmail } from "./email.js";
import type { Message } from "./email.js";

// Password reset with a 6-digit code sent by email:
//   1. The person enters their email on the website. We email a code (valid 10 minutes, works once).
//   2. They type the code and a new password. If the code is right, the password is changed.
// Nothing here says whether an email has an account: the answer to "send me a code" is always the same.

// Thrown by the rate limiter when someone asks too often.
export class RateLimitError extends Error {}

export class ResetError extends Error {
  constructor(
    message: string,
    public readonly kind: "invalid-argument" | "failed-precondition" = "invalid-argument",
  ) {
    super(message);
  }
}

export const CODE_MINUTES = 10;
export const COOLDOWN_SECONDS = 60; // how long to wait before asking for another code
const MAX_ATTEMPTS = 5; // wrong guesses allowed before the code stops working

export interface ResetRecord {
  codeHash: string | null; // null when the email has no account (a decoy, so everyone behaves the same)
  salt: string;
  expiresAt: number; // milliseconds
  attempts: number;
  sentAt: number; // milliseconds
}

export interface ResetStore {
  get: (key: string) => Promise<ResetRecord | null>;
  set: (key: string, record: ResetRecord) => Promise<void>;
  delete: (key: string) => Promise<void>;
  // Counts one guess and returns the record, in one step so parallel guesses cannot beat the limit.
  // Returns null if there is no usable code (missing, expired or too many guesses already).
  attempt: (key: string, now: number, maxAttempts: number) => Promise<ResetRecord | null>;
}

export interface AuthAdmin {
  findUid: (email: string) => Promise<string | null>;
  // Sets the new password, marks the email as verified (they just proved they own it) and signs out every device.
  setPassword: (uid: string, password: string) => Promise<void>;
}

export interface Deps {
  store: ResetStore;
  auth: AuthAdmin;
  send: (to: string, message: Omit<Message, "to">) => Promise<void>;
  limit: (key: string, max: number, message: string) => Promise<void>;
  now?: () => number;
  newCode?: () => string;
}

export const normaliseEmail = (raw: unknown): string => String(raw ?? "").trim().toLowerCase().slice(0, 254);

const validEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const passwordProblem = (password: unknown): string =>
  typeof password === "string" && password.length >= 8 && password.length <= 128 && /[A-Za-z]/.test(password) && /\d/.test(password)
    ? ""
    : "Your password needs at least 8 characters, with a letter and a number.";

// The code is stored only as a salted, slow hash, so a copy of the database does not reveal it.
const hashCode = (code: string, salt: string): string => scryptSync(code, salt, 32).toString("hex");

const codeMatches = (code: string, salt: string, storedHash: string): boolean => {
  const a = Buffer.from(hashCode(code, salt), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
};

const sixDigits = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

export const keyFor = (email: string): string => sha256(email);

export const requestReset = async (rawEmail: unknown, ip: string, deps: Deps): Promise<{ cooldown: number }> => {
  const email = normaliseEmail(rawEmail);
  if (!validEmail(email)) throw new ResetError("Please enter a valid email address.");

  const now = (deps.now ?? Date.now)();
  const day = new Date(now).toISOString().slice(0, 10);
  const hour = new Date(now).toISOString().slice(0, 13);
  await deps.limit(`pr_ip_${sha256(ip).slice(0, 24)}_${day}`, 20, "Too many requests from this connection today. Please try again tomorrow.");
  await deps.limit(`pr_email_${sha256(email).slice(0, 24)}_${hour}`, 5, "Too many codes were requested for this email. Please wait an hour and try again.");

  const key = keyFor(email);
  const existing = await deps.store.get(key);
  if (existing && now - existing.sentAt < COOLDOWN_SECONDS * 1000) {
    return { cooldown: Math.ceil((COOLDOWN_SECONDS * 1000 - (now - existing.sentAt)) / 1000) };
  }

  const uid = await deps.auth.findUid(email);
  const code = (deps.newCode ?? sixDigits)();
  const salt = randomBytes(16).toString("hex");
  await deps.store.set(key, { codeHash: uid ? hashCode(code, salt) : null, salt, expiresAt: now + CODE_MINUTES * 60000, attempts: 0, sentAt: now });

  if (uid) {
    try {
      await deps.send(email, resetCodeEmail(code, CODE_MINUTES));
    } catch (e) {
      // Do not tell the visitor: that would show the email has an account. It is in the server log.
      console.error("Could not send the password reset code:", e);
    }
  }
  return { cooldown: COOLDOWN_SECONDS };
};

export const confirmReset = async (rawEmail: unknown, rawCode: unknown, password: unknown, ip: string, deps: Deps): Promise<void> => {
  const email = normaliseEmail(rawEmail);
  const code = String(rawCode ?? "").replace(/\s+/g, "");
  if (!validEmail(email)) throw new ResetError("Please enter a valid email address.");
  if (!/^\d{6}$/.test(code)) throw new ResetError("Please enter the 6-digit code from the email.");
  const weak = passwordProblem(password);
  if (weak) throw new ResetError(weak);

  const now = (deps.now ?? Date.now)();
  const day = new Date(now).toISOString().slice(0, 10);
  await deps.limit(`pr_try_${sha256(ip).slice(0, 24)}_${day}`, 60, "Too many attempts from this connection today. Please try again tomorrow.");

  const wrong = new ResetError("That code is wrong or has expired. Please check it, or ask for a new code.");
  const key = keyFor(email);
  const record = await deps.store.attempt(key, now, MAX_ATTEMPTS);
  if (!record || !record.codeHash) throw wrong;
  if (!codeMatches(code, record.salt, record.codeHash)) throw wrong;

  const uid = await deps.auth.findUid(email);
  if (!uid) throw wrong;
  await deps.auth.setPassword(uid, password as string);
  await deps.store.delete(key); // a code works once
};
