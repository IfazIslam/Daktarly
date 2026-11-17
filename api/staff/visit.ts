import { Timestamp } from "firebase-admin/firestore";
import { db } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { HttpError, route } from "../_lib/http.js";

// POST /api/staff/visit   { id, visit }   ->   { ok: true }
// Moves one of the doctor's patients along: waiting, checked-in, in-session, done or no-show.
// A doctor can only change bookings made with their own page; the booking's status is never touched.

const VISITS = ["waiting", "checked-in", "in-session", "done", "no-show"];

export default route(async (body, _ip, req) => {
  const { staff } = await requireDoctor(req.headers.authorization);
  const id = typeof body.id === "string" ? body.id : "";
  const visit = typeof body.visit === "string" ? body.visit : "";
  if (!/^[A-Za-z0-9]{10,40}$/.test(id) || !VISITS.includes(visit)) throw new HttpError("That request could not be read.", 400);

  const ref = db().collection("appointments").doc(id);
  const snap = await ref.get();
  const a = snap.data();
  if (!snap.exists || !a || a.doctorId !== staff.doctorId) throw new HttpError("That booking was not found.", 404);
  if (a.status === "cancelled") throw new HttpError("This booking was cancelled by the patient.", 409);
  await ref.update({ visit, visitUpdatedAt: Timestamp.now() });
  return { ok: true };
});
