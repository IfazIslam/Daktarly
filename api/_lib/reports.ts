import { Timestamp } from "firebase-admin/firestore";
import { db, getDeps } from "./deps.js";
import { requireDoctor, requirePatient, requireSuperAdmin } from "./admin.js";
import { HttpError } from "./http.js";
import { adminInbox } from "./applications.js";
import { doctorReportedEmail, sendMail } from "./email.js";

// Patients reporting doctors. Everything lives behind POST /api/staff/profile (so the project stays within Vercel's
// free limit of 12 functions), with these scopes:
//
// Patient side
//   report-status        { doctorId }                  ->  { eligible, reason, nextAt }   can I report this doctor now?
//   report-submit        { doctorId, reasons, note }   ->  { ok }
// Doctor side (the doctor sees the topics only, never the patient or the patient's note)
//   report-doctor-list                                 ->  { reports, unseen }
//   report-doctor-seen                                 ->  marks every report as read
// Daktarly administrator
//   report-admin-list    { doctorId }                  ->  the reports (with notes), the count and the current suspension
//   report-admin-act     { doctorId, action }          ->  "warn" (1 day suspension) or "ban30" (30 day suspension)
//
// Removing a doctor for good is the existing "Remove" of the administrator's List of doctors.
//
// Rules: a patient can report a doctor only if that doctor checked them in, and one doctor only once every 3 days.
// When a doctor's total reaches REPORT_ALERT_AT (and every REPORT_ALERT_AT after that) the administrator gets an email.
// Reports, counts and the log are only ever read and written here, by the server (Firestore rules keep them closed).

export const REPORT_ALERT_AT = 3; // testing value; raise it (for example to 10) when the site goes live
export const REPORT_COOLDOWN_DAYS = 3;

const DAY = 86_400_000;
const CHECKED = ["checked-in", "in-session", "done"];
const DOC_ID = /^[A-Za-z0-9_-]{1,80}$/;

// What the patient picks, and the wording the doctor reads (written so it fits after "You have been reported for").
export const REASONS: Record<string, { label: string; doctor: string }> = {
  rude: { label: "Rude or disrespectful behaviour", doctor: "rude or disrespectful behaviour towards a patient" },
  dismissive: { label: "Did not listen to my concerns", doctor: "not listening to a patient's concerns" },
  rushed: { label: "Rushed or careless examination", doctor: "a rushed or careless examination" },
  fee: { label: "Charged more than the listed fee", doctor: "charging more than the fee listed on Daktarly" },
  privacy: { label: "Did not respect my privacy", doctor: "not respecting a patient's privacy" },
  inappropriate: { label: "Inappropriate behaviour or comments", doctor: "inappropriate behaviour or comments" },
  unprofessional: { label: "Unprofessional conduct", doctor: "unprofessional conduct" },
  other: { label: "Something else", doctor: "other misbehaviour" },
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const millis = (v: unknown): number => {
  const t = v as { toMillis?: () => number } | null | undefined;
  return typeof t?.toMillis === "function" ? t.toMillis() : 0;
};
const dayText = (ms: number): string => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
const cleanNote = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, 500) : "";

const doctorIdOf = (body: Record<string, unknown>): string => {
  const id = str(body.doctorId);
  if (!DOC_ID.test(id)) throw new HttpError("That request could not be read.", 400);
  return id;
};

// True when this patient was checked in by this doctor at least once (and did not cancel that booking).
const wasCheckedIn = async (uid: string, doctorId: string): Promise<boolean> => {
  const found = await db().collection("appointments").where("patientId", "==", uid).where("doctorId", "==", doctorId).get();
  return found.docs.some((d) => d.data().status !== "cancelled" && CHECKED.includes(str(d.data().visit)));
};

const lastReportAt = async (uid: string, doctorId: string): Promise<number> => {
  const found = await db().collection("reports").where("patientId", "==", uid).where("doctorId", "==", doctorId).get();
  return found.docs.reduce((latest, d) => Math.max(latest, millis(d.data().createdAt)), 0);
};

const moderationOf = async (doctorId: string): Promise<{ until: number; kind: string }> => {
  const staff = await db().collection("staff").where("doctorId", "==", doctorId).limit(1).get();
  const d = staff.docs[0]?.data() ?? {};
  return { until: millis(d.bannedUntil), kind: str(d.banKind) };
};

const sendAlertIfDue = async (doctorId: string, doctorName: string, count: number, alerted: number, siteBase: string): Promise<void> => {
  const due = Math.floor(count / REPORT_ALERT_AT) * REPORT_ALERT_AT;
  if (due < REPORT_ALERT_AT || due <= alerted) return;
  const store = db();
  const all = await store.collection("reports").where("doctorId", "==", doctorId).get();
  const reports = all.docs
    .map((d) => ({ at: millis(d.data().createdAt), reasons: (Array.isArray(d.data().reasons) ? d.data().reasons : []).map((k: string) => REASONS[k]?.label ?? k), note: str(d.data().note) }))
    .sort((a, b) => b.at - a.at)
    .map((r) => ({ date: dayText(r.at), reasons: r.reasons, note: r.note }));
  await sendMail({
    to: adminInbox(),
    ...doctorReportedEmail({ doctorName, count, threshold: REPORT_ALERT_AT, profileUrl: `${siteBase}/#/doctor/${doctorId}`, reports }),
  });
  await store.collection("reportStats").doc(doctorId).set({ alerted: due }, { merge: true });
};

export const reportAction = async (body: Record<string, unknown>, authorization: unknown, siteBase: string): Promise<Record<string, unknown>> => {
  const scope = String(body.scope);
  const store = db();

  // ---------- Patient ----------
  if (scope === "report-status" || scope === "report-submit") {
    const { uid, profile } = await requirePatient(authorization);
    const doctorId = doctorIdOf(body);
    const doctor = await store.collection("doctors").doc(doctorId).get();
    if (!doctor.exists) throw new HttpError("This doctor was not found.", 404);

    if (scope === "report-status") {
      if (!(await wasCheckedIn(uid, doctorId))) return { ok: true, eligible: false, reason: "not-checked-in", nextAt: 0 };
      const last = await lastReportAt(uid, doctorId);
      if (last && Date.now() - last < REPORT_COOLDOWN_DAYS * DAY) return { ok: true, eligible: false, reason: "cooldown", nextAt: last + REPORT_COOLDOWN_DAYS * DAY };
      return { ok: true, eligible: true, reason: "", nextAt: 0 };
    }

    await getDeps().limit(`report-${uid}-${Math.floor(Date.now() / 3_600_000)}`, 10, "Too many reports. Please try again later.");
    const reasons = [...new Set(Array.isArray(body.reasons) ? body.reasons.map(String) : [])].filter((k) => k in REASONS);
    if (!reasons.length) throw new HttpError("Please choose at least one reason.", 400);
    if (!(await wasCheckedIn(uid, doctorId))) throw new HttpError("You can only report a doctor who has checked you in.", 403);

    const first = str(profile.firstName);
    const last = str(profile.lastName);
    const patientName = `${first}${last ? ` ${last[0]}.` : ""}`.trim() || "Patient";
    const doctorName = str(doctor.data()?.name) || "Doctor";
    const statsRef = store.collection("reportStats").doc(doctorId);
    const reportRef = store.collection("reports").doc();

    // One step: check the 3 day wait, save the report and count it, so two quick taps cannot both go through.
    const { count, alerted } = await store.runTransaction(async (tx) => {
      const mine = await tx.get(store.collection("reports").where("patientId", "==", uid).where("doctorId", "==", doctorId));
      const latest = mine.docs.reduce((m, d) => Math.max(m, millis(d.data().createdAt)), 0);
      if (latest && Date.now() - latest < REPORT_COOLDOWN_DAYS * DAY) {
        throw new HttpError(`You reported this doctor recently. You can report again on ${dayText(latest + REPORT_COOLDOWN_DAYS * DAY)}.`, 409);
      }
      const stats = await tx.get(statsRef);
      const next = (Number(stats.data()?.count) || 0) + 1;
      tx.set(reportRef, { doctorId, doctorName, patientId: uid, patientName, reasons, note: cleanNote(body.note), createdAt: Timestamp.now(), seen: false });
      tx.set(statsRef, { doctorId, count: next }, { merge: true });
      return { count: next, alerted: Number(stats.data()?.alerted) || 0 };
    });

    // The administrator's email. A failed email never blocks the patient; the next report tries again.
    try {
      await sendAlertIfDue(doctorId, doctorName, count, alerted, siteBase);
    } catch (e) {
      console.warn("Report alert email not sent:", e);
    }
    return { ok: true };
  }

  // ---------- Doctor ----------
  if (scope === "report-doctor-list" || scope === "report-doctor-seen") {
    const { staff } = await requireDoctor(authorization, { allowBanned: true });
    const doctorId = str(staff.doctorId);
    if (!doctorId) return { ok: true, reports: [], unseen: 0 };
    const found = await store.collection("reports").where("doctorId", "==", doctorId).get();
    if (scope === "report-doctor-seen") {
      const batch = store.batch();
      found.docs.filter((d) => d.data().seen !== true).forEach((d) => batch.update(d.ref, { seen: true }));
      await batch.commit();
      return { ok: true };
    }
    const reports = found.docs
      .filter((d) => millis(d.data().createdAt) > Date.now() - DAY)
      .map((d) => ({
        id: d.id,
        at: millis(d.data().createdAt),
        seen: d.data().seen === true,
        reasons: (Array.isArray(d.data().reasons) ? d.data().reasons : []).map((k: string) => REASONS[k]?.doctor).filter(Boolean),
      }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 100);
    return { ok: true, reports, unseen: reports.filter((r) => !r.seen).length };
  }

  // ---------- Administrator ----------
  if (scope === "report-admin-list" || scope === "report-admin-act") {
    const admin = await requireSuperAdmin(authorization);
    const doctorId = doctorIdOf(body);

    if (scope === "report-admin-list") {
      const [found, stats, mod] = await Promise.all([store.collection("reports").where("doctorId", "==", doctorId).get(), store.collection("reportStats").doc(doctorId).get(), moderationOf(doctorId)]);
      const reports = found.docs
        .map((d) => ({
          id: d.id,
          at: millis(d.data().createdAt),
          patientName: str(d.data().patientName),
          note: str(d.data().note),
          reasons: (Array.isArray(d.data().reasons) ? d.data().reasons : []).map((k: string) => REASONS[k]?.label ?? k),
        }))
        .sort((a, b) => b.at - a.at);
      return { ok: true, count: Number(stats.data()?.count) || reports.length, reports, suspendedUntil: mod.until > Date.now() ? mod.until : 0, suspension: mod.until > Date.now() ? mod.kind : "" };
    }

    const action = body.action === "warn" ? "warn" : body.action === "ban30" ? "ban30" : "";
    if (!action) throw new HttpError("That request could not be read.", 400);
    const doctorRef = store.collection("doctors").doc(doctorId);
    if (!(await doctorRef.get()).exists) throw new HttpError("This doctor was not found.", 404);
    const days = action === "warn" ? 1 : 30;
    const until = Timestamp.fromMillis(Date.now() + days * DAY);
    const why =
      action === "warn"
        ? "Daktarly gave you a warning after patients reported your conduct. Your account is suspended for 1 day."
        : "Daktarly banned you for 30 days after patients reported your conduct.";
    const staff = await store.collection("staff").where("doctorId", "==", doctorId).get();
    for (const s of staff.docs) {
      await s.ref.update({ bannedUntil: until, banKind: action === "warn" ? "warning" : "ban30", banReason: why, lastAction: action, lastActionAt: Timestamp.now(), lastActionBy: admin.email });
    }
    // The public page is hidden and booking is closed until the suspension ends (see catalog.ts and firestore.rules).
    await doctorRef.update({ suspendedUntil: until });
    await store.collection("moderationLog").add({ doctorId, action, by: admin.email, at: Timestamp.now(), until });
    return { ok: true, suspendedUntil: until.toMillis() };
  }

  throw new HttpError("That request could not be read.", 400);
};
