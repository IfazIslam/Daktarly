import { getAuth } from "firebase-admin/auth";
import { app, db } from "./deps.js";
import { HttpError } from "./http.js";
import { superAdminEmails } from "./applications.js";

// Only the Daktarly administrators (the emails in SUPER_ADMIN_EMAILS, with a verified email address) may review
// applications. The check happens here on the server, from the signed Firebase login token, never in the browser.
export const requireSuperAdmin = async (authorization: unknown): Promise<{ uid: string; email: string }> => {
  const token = /^Bearer\s+(.+)$/i.exec(String(authorization ?? ""))?.[1];
  if (!token) throw new HttpError("Please log in as a Daktarly administrator.", 401);
  let decoded;
  try {
    decoded = await getAuth(app()).verifyIdToken(token);
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code.startsWith("auth/")) throw new HttpError("Your login has expired. Please log in again.", 401);
    throw e;
  }
  const email = (decoded.email ?? "").toLowerCase();
  if (!email || !superAdminEmails().includes(email)) throw new HttpError("This page is only for Daktarly administrators.", 403);
  if (!decoded.email_verified) throw new HttpError("Please verify your email address first (check your inbox for the verification link), then log in again.", 403);
  return { uid: decoded.uid, email };
};

// A signed-in approved hospital or clinic admin: a staff record of kind "hospital".
export const requireHospital = async (authorization: unknown): Promise<{ uid: string; staff: Record<string, unknown> }> => {
  const token = /^Bearer\s+(.+)$/i.exec(String(authorization ?? ""))?.[1];
  if (!token) throw new HttpError("Please log in first.", 401);
  let uid = "";
  try {
    uid = (await getAuth(app()).verifyIdToken(token)).uid;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code.startsWith("auth/")) throw new HttpError("Your login has expired. Please log in again.", 401);
    throw e;
  }
  const snap = await db().collection("staff").doc(uid).get();
  if (!snap.exists || snap.data()?.kind !== "hospital") throw new HttpError("This page is only for approved hospitals and clinics.", 403);
  return { uid, staff: snap.data() as Record<string, unknown> };
};

// A signed-in approved doctor: the token must belong to an account that has a staff record of kind "doctor".
// A doctor who was warned or banned by an administrator is refused here until the suspension ends, unless the
// caller only needs to read their own reports (allowBanned).
export const requireDoctor = async (
  authorization: unknown,
  options: { allowBanned?: boolean } = {},
): Promise<{ uid: string; staff: Record<string, unknown> }> => {
  const token = /^Bearer\s+(.+)$/i.exec(String(authorization ?? ""))?.[1];
  if (!token) throw new HttpError("Please log in first.", 401);
  let uid = "";
  try {
    uid = (await getAuth(app()).verifyIdToken(token)).uid;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code.startsWith("auth/")) throw new HttpError("Your login has expired. Please log in again.", 401);
    throw e;
  }
  const snap = await db().collection("staff").doc(uid).get();
  if (!snap.exists || snap.data()?.kind !== "doctor") throw new HttpError("This page is only for approved doctors.", 403);
  const until = (snap.data()?.bannedUntil as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  if (!options.allowBanned && until > Date.now()) {
    const day = new Date(until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
    throw new HttpError(`Your doctor account is suspended until ${day}.`, 403);
  }
  return { uid, staff: snap.data() as Record<string, unknown> };
};

// A signed-in patient: a Firebase login that has a patient profile (users/{uid}), never a doctor or hospital login.
export const requirePatient = async (authorization: unknown): Promise<{ uid: string; profile: Record<string, unknown> }> => {
  const token = /^Bearer\s+(.+)$/i.exec(String(authorization ?? ""))?.[1];
  if (!token) throw new HttpError("Please log in first.", 401);
  let uid = "";
  try {
    uid = (await getAuth(app()).verifyIdToken(token)).uid;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code.startsWith("auth/")) throw new HttpError("Your login has expired. Please log in again.", 401);
    throw e;
  }
  const snap = await db().collection("users").doc(uid).get();
  if (!snap.exists) throw new HttpError("Only patients can report a doctor.", 403);
  return { uid, profile: snap.data() as Record<string, unknown> };
};
