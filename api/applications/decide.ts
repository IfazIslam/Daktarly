import { getAuth } from "firebase-admin/auth";
import { Timestamp } from "firebase-admin/firestore";
import { app, db } from "../_lib/deps.js";
import { requireSuperAdmin } from "../_lib/admin.js";
import { applicationApprovedEmail, applicationRejectedEmail, sendMail } from "../_lib/email.js";
import { HttpError, route } from "../_lib/http.js";
import { makeUsername, siteUrl, staffEmail, throwawayPassword } from "../_lib/applications.js";
import type { Application } from "../_lib/applications.js";

// POST /api/applications/decide   { id, decision: "approve" | "reject", reason? }   ->   { ok: true, status }
// Administrators only. Approve creates the doctor or hospital admin account and emails its username
// (never a password: the person chooses it on their first log in). Reject emails the reason.

const ID = /^[A-Za-z0-9]{10,40}$/;
const STUCK_MS = 2 * 60 * 1000; // a decision that began but never finished can be retried after this

export default route(
  async (body, _ip, req) => {
    const admin = await requireSuperAdmin(req.headers.authorization);
    const id = String(body.id ?? "");
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : null;
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
    if (!ID.test(id) || !decision) throw new HttpError("That request could not be read.", 400);
    if (decision === "reject" && reason.length < 5) throw new HttpError("Please write a short reason, so the applicant knows what to fix.", 400);

    const store = db();
    const ref = store.collection("applications").doc(id);

    // Take the application so two clicks (or two administrators) cannot decide it twice.
    const a = await store.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpError("That application was not found.", 404);
      const d = snap.data() as Application & { status: string; decidingAt?: { toMillis(): number } };
      const stuck = d.status === "deciding" && Date.now() - (d.decidingAt?.toMillis() ?? 0) > STUCK_MS;
      if (d.status !== "pending" && !stuck) throw new HttpError(`This application was already ${d.status === "deciding" ? "being decided" : d.status}.`, 409);
      tx.update(ref, { status: "deciding", decidingAt: Timestamp.now() });
      return d;
    });

    const site = siteUrl(req);
    const back = (): Promise<unknown> => ref.update({ status: "pending" }).catch(() => undefined);

    if (decision === "reject") {
      try {
        await sendMail({ to: a.email, ...applicationRejectedEmail(a.contact, reason, `${site}/#/partners/apply`) });
      } catch (e) {
        await back();
        throw e;
      }
      await ref.update({ status: "rejected", reason, decidedAt: Timestamp.now(), decidedBy: admin.email });
      return { ok: true, status: "rejected" };
    }

    // Approve: a unique username, an account nobody knows the password of, and the staff record.
    let uid = "";
    try {
      let username = makeUsername(a.kind);
      for (let i = 0; i < 5 && !(await store.collection("staff").where("usernameLower", "==", username).limit(1).get()).empty; i++) {
        username = makeUsername(a.kind);
      }
      const user = await getAuth(app()).createUser({ email: staffEmail(username), password: throwawayPassword(), displayName: a.name, emailVerified: true });
      uid = user.uid;
      await store.collection("staff").doc(uid).set({
        uid,
        username,
        usernameLower: username,
        kind: a.kind,
        role: a.kind === "doctor" ? "doctor_admin" : "hospital_admin",
        name: a.name,
        contact: a.contact,
        email: a.email,
        phone: a.phone,
        applicationId: id,
        mustSetPassword: true,
        createdAt: Timestamp.now(),
      });
      // If this email fails, the account is removed below so the administrator can simply press Accept again.
      await sendMail({ to: a.email, ...applicationApprovedEmail(a.contact, username, `${site}/#/stafflogin`) });
    } catch (e) {
      if (uid) {
        await store.collection("staff").doc(uid).delete().catch(() => undefined);
        await getAuth(app()).deleteUser(uid).catch(() => undefined);
      }
      await back();
      throw e;
    }
    await ref.update({ status: "approved", decidedAt: Timestamp.now(), decidedBy: admin.email, staffUid: uid });
    return { ok: true, status: "approved" };
  },
  { maxBody: 5_000 },
);
