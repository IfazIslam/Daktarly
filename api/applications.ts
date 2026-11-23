import { getAuth } from "firebase-admin/auth";
import { Timestamp } from "firebase-admin/firestore";
import { app, db, getDeps } from "./_lib/deps.js";
import { requireSuperAdmin } from "./_lib/admin.js";
import {
  applicationApprovedEmail,
  applicationReceivedEmail,
  applicationRejectedEmail,
  applicationReviewEmail,
  sendMail,
} from "./_lib/email.js";
import { HttpError, route } from "./_lib/http.js";
import {
  adminInbox,
  cleanApplication,
  documentList,
  extraDetails,
  makeUsername,
  siteUrl,
  staffEmail,
  throwawayPassword,
} from "./_lib/applications.js";
import type { Application } from "./_lib/applications.js";

const ID = /^[A-Za-z0-9]{10,40}$/;
const DOC_ID = /^[A-Za-z0-9_-]{1,80}$/;
const STUCK_MS = 2 * 60 * 1000;

const str = (v: unknown): string => (typeof v === "string" ? v : "");

// POST /api/applications
// Consolidates submit, get/list/remove, and decide routes into a single Serverless Function to stay well within Vercel limits.
export default route(
  async (body, ip, req) => {
    const url = req.url || "";
    const isSubmit = url.includes("/submit") || body.action === "submit" || (Boolean(body.kind) && Boolean(body.documents) && !body.decision);
    const isDecide = url.includes("/decide") || body.action === "decide" || body.decision === "approve" || body.decision === "reject";

    // 1. Submit an application
    if (isSubmit) {
      const hour = Math.floor(Date.now() / 3_600_000);
      await getDeps().limit(`apply-${ip}-${hour}`, 6, "Too many applications from this connection. Please try again later.");

      const input = cleanApplication(body);
      const store = db();

      const waiting = await store.collection("applications").where("email", "==", input.email).where("status", "==", "pending").limit(1).get();
      if (!waiting.empty) throw new HttpError("An application with this email is already waiting to be checked. We will email you the result.", 409);
      const existing = await store.collection("staff").where("email", "==", input.email).limit(1).get();
      if (!existing.empty) throw new HttpError("This email already belongs to an approved Daktarly doctor or hospital account.", 409);

      const ref = store.collection("applications").doc();
      await ref.set({ ...input, status: "pending", createdAt: Timestamp.now() });

      try {
        const reviewUrl = `${siteUrl(req)}/#/review/${ref.id}`;
        await sendMail({
          to: adminInbox(),
          ...applicationReviewEmail({
            kind: input.kind,
            name: input.name,
            contact: input.contact,
            email: input.email,
            phone: input.phone,
            area: input.area,
            regno: input.regno,
            message: input.message,
            extra: extraDetails(input),
            documents: documentList(input),
            reviewUrl,
          }),
        });
      } catch (e) {
        await ref.delete().catch(() => undefined);
        throw e;
      }

      await sendMail({ to: input.email, ...applicationReceivedEmail(input.contact) }).catch((e) => console.error("Receipt email failed:", e));
      return { ok: true };
    }

    // 2. Decide an application (approve or reject)
    if (isDecide) {
      const admin = await requireSuperAdmin(req.headers.authorization);
      const id = String(body.id ?? "");
      const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : null;
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
      if (!ID.test(id) || !decision) throw new HttpError("That request could not be read.", 400);
      if (decision === "reject" && reason.length < 5) throw new HttpError("Please write a short reason, so the applicant knows what to fix.", 400);

      const store = db();
      const ref = store.collection("applications").doc(id);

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
    }

    // 3. Get / List / Remove (Super admin)
    await requireSuperAdmin(req.headers.authorization);

    if (body.action === "whoami") return { ok: true, admin: true };

    if (body.action === "list") {
      const [d, c, r, staffSnap] = await Promise.all([
        db().collection("doctors").get(),
        db().collection("clinics").get(),
        db().collection("reportStats").get(),
        db().collection("staff").get(),
      ]);
      const reported = new Map(r.docs.map((x) => [x.id, Number(x.data().count) || 0]));
      const staffPhoneMap = new Map<string, string>();
      const docIdToStaffPhoneMap = new Map<string, string>();
      staffSnap.docs.forEach((s) => {
        const p = typeof s.data().phone === "string" ? (s.data().phone as string).trim() : "";
        if (p) {
          staffPhoneMap.set(s.id, p);
          const docId = typeof s.data().doctorId === "string" ? (s.data().doctorId as string).trim() : "";
          if (docId) docIdToStaffPhoneMap.set(docId, p);
        }
      });
      return {
        ok: true,
        doctors: d.docs.map((x) => {
          const docData = x.data();
          const staffUid = str(docData.staffUid);
          const p = str(docData.phone) || (staffUid ? staffPhoneMap.get(staffUid) : "") || docIdToStaffPhoneMap.get(x.id) || "";
          if (p && (!docData.phone || docData.phone !== p)) {
            x.ref.update({ phone: p }).catch(() => undefined);
          }
          return {
            id: x.id,
            name: str(docData.name),
            phone: p,
            specialty: str(docData.specialty),
            hospital: str(docData.hospital),
            area: str(docData.area),
            photo: str(docData.photo),
            reports: reported.get(x.id) ?? 0,
          };
        }),
        clinics: c.docs.map((x) => {
          const clinicData = x.data();
          const addedBy = str(clinicData.addedBy);
          const p = str(clinicData.phone) || (addedBy ? staffPhoneMap.get(addedBy) : "") || "";
          return {
            id: x.id,
            name: str(clinicData.name),
            phone: p,
            kind: str(clinicData.kind),
            area: str(clinicData.area),
          };
        }),
      };
    }

    if (body.action === "remove") {
      const kind = body.kind === "clinic" ? "clinic" : body.kind === "doctor" ? "doctor" : "";
      const target = str(body.id);
      if (!kind || !DOC_ID.test(target)) throw new HttpError("That request could not be read.", 400);
      const store = db();
      const ref = store.collection(kind === "doctor" ? "doctors" : "clinics").doc(target);
      if (!(await ref.get()).exists) throw new HttpError("That entry was not found. It may already be removed.", 404);
      if (kind === "doctor") {
        const staff = await store.collection("staff").where("doctorId", "==", target).get();
        for (const s of staff.docs) {
          await s.ref.delete();
          try {
            const user = await getAuth(app()).getUser(s.id);
            if ((user.email ?? "").endsWith("@staff.daktarly.invalid")) await getAuth(app()).deleteUser(s.id);
          } catch {
            /* login was gone */
          }
        }
      }
      if (kind === "clinic") {
        const added = await store.collection("doctors").where("clinicId", "==", target).get();
        for (const d of added.docs) if (typeof d.data().addedBy === "string" && d.data().addedBy) await d.ref.delete();
        const staff = await store.collection("staff").where("clinicId", "==", target).get();
        for (const s of staff.docs) {
          await s.ref.delete();
          try {
            const user = await getAuth(app()).getUser(s.id);
            if ((user.email ?? "").endsWith("@staff.daktarly.invalid")) await getAuth(app()).deleteUser(s.id);
          } catch {
            /* login was gone */
          }
        }
      }
      await ref.delete();
      if (kind === "doctor") {
        const gone = await store.collection("reports").where("doctorId", "==", target).get();
        for (const g of gone.docs) await g.ref.delete();
        await store.collection("reportStats").doc(target).delete();
      }
      return { ok: true };
    }

    const id = String(body.id ?? "");
    if (!ID.test(id)) throw new HttpError("That application link is not valid.", 400);

    const snap = await db().collection("applications").doc(id).get();
    if (!snap.exists) throw new HttpError("That application was not found.", 404);
    const d = snap.data() as Application & { status: string; reason?: string; createdAt?: { toMillis(): number }; decidedAt?: { toMillis(): number } };

    return {
      ok: true,
      application: {
        id,
        status: d.status,
        kind: d.kind,
        name: d.name,
        contact: d.contact,
        email: d.email,
        phone: d.phone,
        area: d.area,
        regno: d.regno,
        message: d.message,
        extra: extraDetails(d),
        documents: documentList(d),
        reason: d.reason ?? "",
        createdAt: d.createdAt?.toMillis() ?? null,
        decidedAt: d.decidedAt?.toMillis() ?? null,
      },
    };
  },
  { maxBody: 40_000 },
);
