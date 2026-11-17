import { db } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { HttpError, route } from "../_lib/http.js";

// POST /api/staff/patients   { date: "YYYY-MM-DD" }   ->   { ok: true, patients: [...] }
// The signed-in doctor's own bookings for one day, with where each patient is in the visit
// (waiting, checked-in, in-session, done, no-show). Cancelled bookings are left out.

const ORDER = ["morning", "afternoon", "evening"];

export default route(async (body, _ip, req) => {
  const { staff } = await requireDoctor(req.headers.authorization);
  const date = typeof body.date === "string" ? body.date : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError("That date could not be read.", 400);
  const doctorId = typeof staff.doctorId === "string" ? staff.doctorId : "";
  if (!doctorId) return { ok: true, patients: [] };

  const snap = await db().collection("appointments").where("doctorId", "==", doctorId).where("date", "==", date).get();
  const patients = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown> & { id: string })
    .filter((a) => a.status !== "cancelled")
    .map((a) => ({
      id: a.id,
      token: typeof a.token === "number" ? a.token : 0,
      name: typeof a.patientName === "string" ? a.patientName : "Patient",
      session: typeof a.session === "string" ? a.session : "morning",
      visit: typeof a.visit === "string" ? a.visit : "waiting",
    }))
    .sort((a, b) => ORDER.indexOf(a.session) - ORDER.indexOf(b.session) || a.token - b.token);
  return { ok: true, patients };
});
