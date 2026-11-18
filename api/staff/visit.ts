import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { app, db } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { patientYourTurnEmail, sendMail } from "../_lib/email.js";
import { HttpError, route } from "../_lib/http.js";
import { siteUrl } from "../_lib/applications.js";
import { daysBetween, inOrder, isActive, toRow } from "../_lib/queue.js";

// POST /api/staff/visit   { id, visit }   ->   { ok: true, patientType?, feeCharged? }
// Moves a patient along. Only the patient first in line may be changed, and only in these steps:
//   waiting    ->  checked-in (the timer starts), no-show (did not come) or rejected
//   checked-in ->  done (check out: the timer stops) or back to waiting
// A doctor can only change bookings made with their own page. The booking's own status is never touched.

const VISITS = ["waiting", "checked-in", "done", "no-show", "rejected"];
const MOVES: Record<string, string[]> = { waiting: ["checked-in", "no-show", "rejected"], "checked-in": ["done", "waiting"] };

export default route(async (body, _ip, req) => {
  const { staff } = await requireDoctor(req.headers.authorization);
  const id = typeof body.id === "string" ? body.id : "";
  const to = typeof body.visit === "string" ? body.visit : "";
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !VISITS.includes(to)) throw new HttpError("That request could not be read.", 400);
  const doctorId = typeof staff.doctorId === "string" ? staff.doctorId : "";

  const store = db();
  const ref = store.collection("appointments").doc(id);
  const snap = await ref.get();
  const data = snap.data();
  if (!snap.exists || !data || !doctorId || data.doctorId !== doctorId) throw new HttpError("That booking was not found.", 404);
  if (data.status === "cancelled") throw new HttpError("This booking was cancelled by the patient.", 409);
  const row = toRow(id, data);

  // Only the first patient in line (sessions in order, then token) can be changed.
  const day = await store.collection("appointments").where("doctorId", "==", doctorId).where("date", "==", row.date).get();
  const queue = day.docs
    .filter((d) => d.data().status !== "cancelled")
    .map((d) => toRow(d.id, d.data()))
    .filter(isActive)
    .sort(inOrder);
  if (queue[0]?.id !== id) throw new HttpError("Only the patient first in line can be updated.", 409);
  if (!MOVES[row.visit]?.includes(to)) throw new HttpError("That change is not possible for this patient.", 409);

  const now = Timestamp.now();
  const update: Record<string, unknown> = { visit: to, visitUpdatedAt: now };
  let patientType = "";
  let feeCharged = 0;

  if (to === "checked-in") {
    // A patient who finished a visit with this doctor within the follow-up window pays the follow-up fee.
    const doctor = (await store.collection("doctors").doc(doctorId).get()).data() ?? {};
    const windowDays = typeof doctor.followUpDays === "number" && doctor.followUpDays > 0 ? doctor.followUpDays : 15;
    const standard = typeof data.fee === "number" ? data.fee : typeof doctor.fee === "number" ? doctor.fee : 0;
    const followUpFee = typeof doctor.feeFollowUp === "number" ? doctor.feeFollowUp : 0;
    const earlier = await store.collection("appointments").where("doctorId", "==", doctorId).where("visit", "==", "done").get();
    const seenRecently = earlier.docs.some((d) => {
      const r = toRow(d.id, d.data());
      const gap = daysBetween(r.date, row.date);
      return r.patientId === row.patientId && gap >= 0 && gap <= windowDays;
    });
    // Keep the public "patients treated" number on the doctor's page in step with the finished visits.
    await store.collection("doctors").doc(doctorId).set({ treated: earlier.size }, { merge: true });
    patientType = seenRecently ? "follow-up" : "new";
    feeCharged = seenRecently && followUpFee > 0 ? followUpFee : standard;
    Object.assign(update, { checkedInAt: now, checkedOutAt: FieldValue.delete(), durationSec: FieldValue.delete(), patientType, feeCharged });
  } else if (to === "done") {
    const seconds = row.checkedInAt ? Math.max(0, Math.round((now.toMillis() - row.checkedInAt) / 1000)) : 0;
    Object.assign(update, { checkedOutAt: now, durationSec: seconds });
  } else if (to === "waiting") {
    Object.assign(update, { checkedInAt: FieldValue.delete(), checkedOutAt: FieldValue.delete(), durationSec: FieldValue.delete(), patientType: FieldValue.delete(), feeCharged: FieldValue.delete() });
  }
  await ref.update(update);
  if (to === "done") {
    const finished = await store.collection("appointments").where("doctorId", "==", doctorId).where("visit", "==", "done").get();
    await store.collection("doctors").doc(doctorId).set({ treated: finished.size }, { merge: true });
  }

  // Email the patient who is now next in line, so they know it is their turn.
  // This happens when the patient ahead leaves the queue (done, no-show or rejected), not at check-in.
  // A failed email never blocks the doctor.
  if (to === "done" || to === "no-show" || to === "rejected") {
    try {
      const after = await store.collection("appointments").where("doctorId", "==", doctorId).where("date", "==", row.date).get();
      const next = after.docs
        .filter((d) => d.data().status !== "cancelled")
        .map((d) => toRow(d.id, d.data()))
        .filter(isActive)
        .sort(inOrder)[0];
      if (next && next.visit === "waiting" && next.patientId) {
        const email = (await getAuth(app()).getUser(next.patientId)).email;
        const doctorName = typeof data.doctorName === "string" ? data.doctorName : "your doctor";
        if (email) await sendMail({ to: email, ...patientYourTurnEmail(next.name, doctorName, next.token, `${siteUrl(req)}/#/appointment/${next.id}`) });
      }
    } catch (e) {
      console.warn("Your-turn email not sent:", e);
    }
  }
  return { ok: true, patientType, feeCharged };
});
