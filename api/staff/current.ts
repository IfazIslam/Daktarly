import { db } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { route } from "../_lib/http.js";
import { toRow } from "../_lib/queue.js";

// POST /api/staff/current   {}   ->   { ok: true, patient: null | {...} }
// A short profile of the patient who is checked in right now, and only that patient: name, photo, age, sex and
// the health answers (allergies, smoking, long-term conditions, medicines and so on). Nothing about the
// patient's other doctors or appointments is ever returned.

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 30) : []);
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

export default route(async (_body, _ip, req) => {
  const { staff } = await requireDoctor(req.headers.authorization);
  const doctorId = typeof staff.doctorId === "string" ? staff.doctorId : "";
  if (!doctorId) return { ok: true, patient: null };

  const store = db();
  const snap = await store.collection("appointments").where("doctorId", "==", doctorId).where("visit", "in", ["checked-in", "in-session"]).get();
  const now = snap.docs
    .filter((d) => d.data().status !== "cancelled")
    .map((d) => toRow(d.id, d.data()))
    .sort((a, b) => a.checkedInAt - b.checkedInAt)[0];
  if (!now) return { ok: true, patient: null };

  const u = (await store.collection("users").doc(now.patientId).get()).data() ?? {};
  const h = (u.health && typeof u.health === "object" ? u.health : {}) as Record<string, unknown>;
  const dob = text(u.dob, 10);
  const born = Date.parse(dob);
  const age = Number.isFinite(born) ? Math.max(0, Math.floor((Date.now() - born) / 31_557_600_000)) : null;
  return {
    ok: true,
    patient: {
      appointmentId: now.id,
      token: now.token,
      name: now.name,
      photo: text(u.photo, 600),
      age,
      sex: text(u.sex, 30),
      checkedInAt: now.checkedInAt,
      patientType: now.patientType,
      feeCharged: now.feeCharged,
      health: {
        frequency: text(h.frequency, 40),
        problems: list(h.problems),
        conditions: list(h.conditions),
        duration: text(h.duration, 40),
        impact: text(h.impact, 40),
        medicines: text(h.medicines, 500),
        allergies: list(h.allergies),
        tobacco: text(h.tobacco, 40),
      },
    },
  };
});
