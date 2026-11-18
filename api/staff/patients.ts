import { db } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { HttpError, route } from "../_lib/http.js";
import { inOrder, toRow } from "../_lib/queue.js";

// POST /api/staff/patients   { date: "YYYY-MM-DD" }  or  { all: true }   ->   { ok: true, rows: [...] }
// The signed-in doctor's own bookings for one day, or all of them (for the dashboard). Cancelled bookings are
// left out. The panel normally listens to the database directly; this is its backup when it cannot.

export default route(async (body, _ip, req) => {
  const { staff } = await requireDoctor(req.headers.authorization);
  const doctorId = typeof staff.doctorId === "string" ? staff.doctorId : "";
  if (!doctorId) return { ok: true, rows: [] };

  // { sync: true } recounts the finished visits and saves the total on the doctor's public page, so visits
  // from before the counter existed are included. It runs once whenever a doctor opens the panel.
  if (body.sync === true) {
    const finished = await db().collection("appointments").where("doctorId", "==", doctorId).where("visit", "==", "done").get();
    await db().collection("doctors").doc(doctorId).set({ treated: finished.size }, { merge: true });
    return { ok: true, rows: [] };
  }

  let query = db().collection("appointments").where("doctorId", "==", doctorId);
  if (body.all !== true) {
    const date = typeof body.date === "string" ? body.date : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError("That date could not be read.", 400);
    query = query.where("date", "==", date);
  }
  const snap = await query.limit(3000).get();
  const rows = snap.docs
    .filter((d) => d.data().status !== "cancelled")
    .map((d) => toRow(d.id, d.data()))
    .sort(inOrder);
  return { ok: true, rows };
});
