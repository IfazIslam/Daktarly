import { getAuth } from "firebase-admin/auth";
import { app, db } from "../_lib/deps.js";
import { requireSuperAdmin } from "../_lib/admin.js";
import { documentList, extraDetails } from "../_lib/applications.js";
import type { Application } from "../_lib/applications.js";
import { HttpError, route } from "../_lib/http.js";

// POST /api/applications/get   { id }   ->   { ok: true, application }      (administrators only)

const ID = /^[A-Za-z0-9]{10,40}$/;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const DOC_ID = /^[A-Za-z0-9_-]{1,80}$/;

// Also used by the administrator's "List of doctors" page (same administrator check, same function):
//   { action: "whoami" }                       ->  { ok: true, admin: true }   (403 for everyone else)
//   { action: "list" }                         ->  { ok: true, doctors: [...], clinics: [...] }
//   { action: "remove", kind, id }             ->  { ok: true }   deletes the page, and a doctor's staff login
export default route(async (body, _ip, req) => {
  await requireSuperAdmin(req.headers.authorization);

  if (body.action === "whoami") return { ok: true, admin: true };

  if (body.action === "list") {
    const [d, c, r] = await Promise.all([db().collection("doctors").get(), db().collection("clinics").get(), db().collection("reportStats").get()]);
    const reported = new Map(r.docs.map((x) => [x.id, Number(x.data().count) || 0]));
    return {
      ok: true,
      doctors: d.docs.map((x) => ({ id: x.id, name: str(x.data().name), specialty: str(x.data().specialty), hospital: str(x.data().hospital), area: str(x.data().area), photo: str(x.data().photo), reports: reported.get(x.id) ?? 0 })),
      clinics: c.docs.map((x) => ({ id: x.id, name: str(x.data().name), kind: str(x.data().kind), area: str(x.data().area) })),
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
      // The doctor's admin login goes too, so they cannot log in or bring the page back. Only accounts made for
      // staff (a made-up address) are ever deleted, never a patient's account.
      const staff = await store.collection("staff").where("doctorId", "==", target).get();
      for (const s of staff.docs) {
        await s.ref.delete();
        try {
          const user = await getAuth(app()).getUser(s.id);
          if ((user.email ?? "").endsWith("@staff.daktarly.invalid")) await getAuth(app()).deleteUser(s.id);
        } catch {
          /* the login was already gone */
        }
      }
    }
    if (kind === "clinic") {
      // Doctors the hospital added itself go with it, and so does the hospital's admin login.
      const added = await store.collection("doctors").where("clinicId", "==", target).get();
      for (const d of added.docs) if (typeof d.data().addedBy === "string" && d.data().addedBy) await d.ref.delete();
      const staff = await store.collection("staff").where("clinicId", "==", target).get();
      for (const s of staff.docs) {
        await s.ref.delete();
        try {
          const user = await getAuth(app()).getUser(s.id);
          if ((user.email ?? "").endsWith("@staff.daktarly.invalid")) await getAuth(app()).deleteUser(s.id);
        } catch {
          /* the login was already gone */
        }
      }
    }
    await ref.delete();
    if (kind === "doctor") {
      // A removed doctor's reports go with them (they are private notes about that doctor).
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
});
