import { getAuth } from "firebase-admin/auth";
import { app, db, getDeps } from "../_lib/deps.js";
import { HttpError, route } from "../_lib/http.js";
import { USERNAME_PATTERN, normaliseUsername, passwordProblem } from "../_lib/applications.js";

// POST /api/staff/claim   { username, password }   ->   { ok: true }
// The first log in of an approved doctor or hospital: they choose their password. It works once per account;
// after that the normal log in (username and password) is used.

export default route(async (body, ip) => {
  const hour = Math.floor(Date.now() / 3_600_000);
  await getDeps().limit(`staffclaim-${ip}-${hour}`, 20, "Too many attempts. Please try again later.");

  const username = normaliseUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(problem, 400);
  const notReady = new HttpError("This username cannot be set up. Check it was copied exactly, or log in if you already chose a password.", 400);
  if (!USERNAME_PATTERN.test(username)) throw notReady;

  const store = db();
  const found = await store.collection("staff").where("usernameLower", "==", username).limit(1).get();
  if (found.empty) throw notReady;
  const ref = found.docs[0].ref;

  // Take the one-time right to set the password.
  const uid = await store.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.mustSetPassword !== true) throw notReady;
    tx.update(ref, { mustSetPassword: false });
    return snap.id;
  });

  try {
    await getAuth(app()).updateUser(uid, { password, emailVerified: true });
  } catch (e) {
    await ref.update({ mustSetPassword: true }).catch(() => undefined);
    throw e;
  }
  return { ok: true };
});
