import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { DocumentReference } from "firebase-admin/firestore";
import { db, getDeps } from "./deps.js";
import { requireDoctor } from "./admin.js";
import { HttpError } from "./http.js";
import { doctorInviteEmail, sendMail } from "./email.js";

// The link between a doctor and a hospital. A hospital invites a doctor who is already on Daktarly, and the doctor
// says yes or no. Only a yes puts the doctor on the hospital's list. All of it lives behind POST /api/staff/profile
// (so the project stays within Vercel's free limit of 12 functions):
//
// Doctor side
//   doctor-invites         ->  { invites, current }   the invitations waiting for this doctor, and the hospital they are with now
//   doctor-invite-decide   ->  { id, decision: "accept" | "decline" }
//   doctor-leave           ->  the doctor leaves their hospital (their own page stays)
// Hospital side (see hospital.ts): hospital-find, hospital-invite, hospital-invite-cancel, and Remove.
//
// An invitation is one document in `invites`, named <clinicId>__<doctorId>. Only the server reads or writes it.

const bad = (message: string): HttpError => new HttpError(message, 400);
const INVITE_ID = /^[a-z0-9][a-z0-9-]{0,80}__[a-z0-9][a-z0-9-]{0,60}$/;

export const inviteId = (clinicId: string, doctorId: string): string => `${clinicId}__${doctorId}`;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// What patients can search for: specialty, what the doctor treats, name, hospital and area.
const keywordsOf = (d: Record<string, unknown>): string[] =>
  [...new Set([str(d.specialty), ...arr(d.treats), str(d.name), str(d.hospital), str(d.area)].filter(Boolean).map((k) => k.toLowerCase()))];

// Takes a doctor off a hospital, and puts back the place they practised before they joined it.
export const unlinkDoctor = async (ref: DocumentReference): Promise<void> => {
  const snap = await ref.get();
  const d = (snap.data() ?? {}) as Record<string, unknown>;
  const next = { ...d, hospital: str(d.previousHospital) || "Independent practice", area: str(d.previousArea) || str(d.area) };
  await ref.update({
    clinicId: "",
    hospital: next.hospital,
    area: next.area,
    keywords: keywordsOf(next),
    previousHospital: FieldValue.delete(),
    previousArea: FieldValue.delete(),
    updatedAt: Timestamp.now(),
  });
};

export const doctorLinkAction = async (body: Record<string, unknown>, authorization: unknown): Promise<Record<string, unknown>> => {
  const { uid, staff } = await requireDoctor(authorization);
  await getDeps().limit(`doctorlink-${uid}-${Math.floor(Date.now() / 3_600_000)}`, 60, "Too many changes. Please try again later.");
  const store = db();
  const doctorId = str(staff.doctorId);
  const scope = String(body.scope);
  if (!doctorId) throw bad("Please save your profile first. Hospitals can invite you after that.");
  const doctorRef = store.collection("doctors").doc(doctorId);

  if (scope === "doctor-invites") {
    const found = await store.collection("invites").where("doctorId", "==", doctorId).where("status", "==", "pending").get();
    const doctor = (await doctorRef.get()).data() ?? {};
    const clinicId = str(doctor.clinicId);
    return {
      ok: true,
      invites: found.docs
        .map((i) => {
          const x = i.data();
          return { id: i.id, clinicId: str(x.clinicId), clinicName: str(x.clinicName), kind: x.kind === "Clinic" ? "Clinic" : "Hospital", area: str(x.area), createdAt: x.createdAt?.toMillis?.() ?? 0 };
        })
        .sort((a, b) => b.createdAt - a.createdAt),
      current: clinicId ? { clinicId, clinicName: str(doctor.hospital) } : null,
    };
  }

  if (scope === "doctor-invite-decide") {
    const id = str(body.id);
    const decision = body.decision === "accept" ? "accept" : body.decision === "decline" ? "decline" : null;
    if (!INVITE_ID.test(id) || !decision) throw bad("That request could not be read.");
    const ref = store.collection("invites").doc(id);
    await store.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const inv = snap.data();
      // The invitation must be this doctor's own, and still waiting.
      if (!snap.exists || !inv || inv.doctorId !== doctorId) throw new HttpError("That invitation was not found.", 404);
      if (inv.status !== "pending") throw new HttpError("This invitation is no longer open. The hospital may have cancelled it.", 409);
      if (decision === "decline") {
        tx.update(ref, { status: "declined", decidedAt: Timestamp.now() });
        return;
      }
      const clinicSnap = await tx.get(store.collection("clinics").doc(str(inv.clinicId)));
      const doctorSnap = await tx.get(doctorRef);
      if (!clinicSnap.exists) throw new HttpError("That hospital is no longer on Daktarly.", 404);
      if (!doctorSnap.exists) throw new HttpError("Your profile was not found.", 404);
      const clinic = clinicSnap.data() as Record<string, unknown>;
      const d = doctorSnap.data() as Record<string, unknown>;
      const alreadyLinked = str(d.clinicId) !== "";
      const next = { ...d, hospital: str(clinic.name), area: str(clinic.area) };
      tx.update(doctorRef, {
        clinicId: str(inv.clinicId),
        hospital: next.hospital,
        area: next.area,
        keywords: keywordsOf(next),
        // Remember the place they practised before, so it comes back if they leave. (Moving from one hospital to another keeps the first.)
        previousHospital: alreadyLinked ? str(d.previousHospital) : str(d.hospital),
        previousArea: alreadyLinked ? str(d.previousArea) : str(d.area),
        updatedAt: Timestamp.now(),
      });
      tx.update(ref, { status: "accepted", decidedAt: Timestamp.now() });
    });
    return { ok: true };
  }

  if (scope === "doctor-leave") {
    const snap = await doctorRef.get();
    if (!snap.exists || !str(snap.data()?.clinicId)) throw bad("You are not listed under a hospital.");
    await unlinkDoctor(doctorRef);
    return { ok: true };
  }

  throw bad("That request could not be read.");
};

// Called by hospital.ts: sends the invitation email to the doctor.
export const sendInvite = async (to: string, doctorName: string, clinicName: string, area: string, url: string): Promise<void> => {
  await sendMail({ to, ...doctorInviteEmail(doctorName, clinicName, area, url) });
};
