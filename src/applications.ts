import { auth } from "./firebase";

// Talks to the server routes for doctor and hospital applications (api/applications/) and staff log in
// (api/staff/). On Vercel the site and the API share one address; with only `npm run dev`, set VITE_API_URL.

export class ApplyError extends Error {}

const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

const post = async <T extends { ok: true }>(path: string, data: Record<string, unknown>, signedIn = false): Promise<T> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signedIn) {
    const user = auth?.currentUser;
    if (!user) throw new ApplyError("Please log in first.");
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { method: "POST", headers, body: JSON.stringify(data) });
  } catch {
    throw new ApplyError("We could not reach Daktarly's server. Please check your connection and try again.");
  }
  const json = (await response.json().catch(() => null)) as (Partial<T> & { error?: string }) | null;
  if (response.ok && json?.ok === true) return json as T;
  if (!json || response.status === 404 || response.status === 405 || response.ok) {
    throw new ApplyError("The server part is not running here. Deploy to Vercel, or set VITE_API_URL in .env to your deployed site.");
  }
  if ([400, 401, 403, 404, 409, 429].includes(response.status) && json.error) throw new ApplyError(json.error);
  console.error("Request failed:", path, response.status, json.error);
  throw new ApplyError("Something went wrong. Please try again in a moment.");
};

// ---------- Applying ----------

export interface ApplicationForm {
  kind: "doctor" | "hospital";
  name: string;
  contact: string;
  email: string;
  phone: string;
  area: string;
  regno: string;
  message: string;
  specialty: string;
  degrees: string;
  years: string;
  places: string;
  address: string;
  doctorCount: string;
  website: string;
  confirm: boolean;
  documents: Record<string, string[]>; // slot id -> uploaded file links
}

export const submitApplication = (form: ApplicationForm): Promise<{ ok: true }> => post("/api/applications/submit", { ...form });

// ---------- Review (administrators) ----------

export interface ReviewApplication {
  id: string;
  status: "pending" | "deciding" | "approved" | "rejected";
  kind: "doctor" | "hospital";
  name: string;
  contact: string;
  email: string;
  phone: string;
  area: string;
  regno: string;
  message: string;
  extra: [string, string][];
  documents: { label: string; urls: string[] }[];
  reason: string;
  createdAt: number | null;
  decidedAt: number | null;
}

export const fetchApplication = async (id: string): Promise<ReviewApplication> =>
  (await post<{ ok: true; application: ReviewApplication }>("/api/applications/get", { id }, true)).application;

export const decideApplication = (id: string, decision: "approve" | "reject", reason = ""): Promise<{ ok: true; status: string }> =>
  post("/api/applications/decide", { id, decision, reason }, true);

// ---------- Staff log in (approved doctors and hospitals) ----------

export type StaffState = "needs-password" | "ready" | "unknown";

export const staffStatus = async (username: string): Promise<StaffState> =>
  (await post<{ ok: true; state: StaffState }>("/api/staff/status", { username })).state;

export const staffClaim = (username: string, password: string): Promise<{ ok: true }> => post("/api/staff/claim", { username, password });

// ---------- Doctor profile (approved doctors) ----------

export interface DoctorProfileForm {
  name: string;
  phone?: string;
  specialty: string;
  degrees: string;
  experience: number;
  about: string;
  bio: string;
  treats: string[];
  hospital: string;
  area: string;
  fee: number;
  feeFollowUp: number;
  followUpDays: number;
  days: number[];
  slots: string[];
  capacity: number;
  photo: string; // a Cloudinary link, or "" for no photo
  cover?: string;
}

// Saves the doctor's own profile and publishes it to patients. The server ties it to the signed-in doctor.
export const saveDoctorProfile = (profile: DoctorProfileForm): Promise<{ ok: true; doctorId: string }> =>
  post("/api/staff/profile", { ...profile }, true);

// ---------- The doctor's queue ----------

export type Visit = "waiting" | "checked-in" | "done" | "no-show" | "rejected";

// One booking as the doctor's panel sees it.
export interface QueueRow {
  id: string;
  token: number;
  name: string;
  patientId: string;
  session: string;
  date: string;
  visit: Visit;
  checkedInAt: number; // milliseconds, 0 when not checked in
  checkedOutAt: number;
  durationSec: number;
  patientType: string; // "new" or "follow-up" once checked in
  feeCharged: number;
}

// The bookings of one day, or all of them (the backup way, when the panel cannot listen to the database).
export const fetchRows = async (date: string | null): Promise<QueueRow[]> =>
  (await post<{ ok: true; rows: QueueRow[] }>("/api/staff/patients", date ? { date } : { all: true }, true)).rows;

// Recounts the doctor's finished visits for the public "Patients treated" number.
export const syncTreated = (): Promise<unknown> => post("/api/staff/patients", { sync: true }, true);

// Check in, check out, did not come, reject. The server only accepts it for the patient first in line.
export const setVisit = (id: string, visit: Visit): Promise<{ ok: true; patientType: string; feeCharged: number }> =>
  post("/api/staff/visit", { id, visit }, true);

export interface CurrentPatient {
  appointmentId: string;
  token: number;
  name: string;
  photo: string;
  age: number | null;
  sex: string;
  checkedInAt: number;
  patientType: string;
  feeCharged: number;
  health: {
    frequency: string;
    problems: string[];
    conditions: string[];
    duration: string;
    impact: string;
    medicines: string;
    allergies: string[];
    tobacco: string;
  };
}

// The patient who is checked in right now (a short profile), or null.
export const fetchCurrentPatient = async (): Promise<CurrentPatient | null> =>
  (await post<{ ok: true; patient: CurrentPatient | null }>("/api/staff/current", {}, true)).patient;


// ---------- Daktarly administrator: List of doctors ----------

export interface AdminDoctor { id: string; name: string; phone?: string; specialty: string; hospital: string; area: string; photo?: string; reports?: number }
export interface AdminClinic { id: string; name: string; phone?: string; kind: string; area: string }

// Asks the server (never decided in the browser) whether this login is a Daktarly administrator.
let adminCheck: { uid: string; answer: Promise<boolean> } | null = null;
export const isSuperAdmin = (): Promise<boolean> => {
  const uid = auth?.currentUser?.uid;
  if (!uid) return Promise.resolve(false);
  const known = adminCheck;
  if (known && known.uid === uid) return known.answer;
  const answer = post("/api/applications/get", { action: "whoami" }, true).then(
    () => true,
    () => {
      // A "no" (or a network hiccup) is remembered only briefly, so the entry can still appear a moment later.
      window.setTimeout(() => {
        if (adminCheck?.answer === answer) adminCheck = null;
      }, 15000);
      return false;
    },
  );
  adminCheck = { uid, answer };
  return answer;
};
export const forgetAdminCheck = (): void => {
  adminCheck = null;
};

export const adminList = (): Promise<{ ok: true; doctors: AdminDoctor[]; clinics: AdminClinic[] }> =>
  post("/api/applications/get", { action: "list" }, true);

export const adminRemove = (kind: "doctor" | "clinic", id: string): Promise<unknown> =>
  post("/api/applications/get", { action: "remove", kind, id }, true);

// ---------- Hospital and clinic admin ----------

export interface HospitalForm {
  name: string;
  kind: "Hospital" | "Clinic";
  area: string;
  address: string;
  phone: string;
  hours: string[];
  about: string;
  services: string[];
  treatments: string[];
  advancements: string[];
  limitations: string[];
  photo: string;
  cover?: string;
}
export interface HospitalDoctor extends DoctorProfileForm { id: string; linked?: boolean; rating?: number; reviews?: number } // linked: joined by invitation

export const hospitalLoad = (): Promise<{ ok: true; defaultName: string; defaultPhone: string; clinic: (HospitalForm & { id: string }) | null; doctors: HospitalDoctor[]; invites: SentInvite[] }> =>
  post("/api/staff/profile", { scope: "hospital-load" }, true);
export const hospitalSave = (form: HospitalForm): Promise<{ ok: true; clinicId: string }> =>
  post("/api/staff/profile", { scope: "hospital-save", ...form }, true);
export const hospitalCoverSave = (cover: string): Promise<{ ok: true; cover: string }> =>
  post("/api/staff/profile", { scope: "hospital-cover-save", cover }, true);
export const doctorCoverSave = (cover: string): Promise<{ ok: true; cover: string }> =>
  post("/api/staff/profile", { scope: "doctor-cover-save", cover }, true);
export const hospitalDoctorSave = (form: DoctorProfileForm, id: string): Promise<{ ok: true; doctorId: string }> =>
  post("/api/staff/profile", { scope: "hospital-doctor-save", ...form, id }, true);
export const hospitalDoctorRemove = (id: string): Promise<unknown> => post("/api/staff/profile", { scope: "hospital-doctor-remove", id }, true);

export interface HospitalPatientRow extends QueueRow {
  doctorId: string;
  doctorName: string;
  specialty?: string;
  clinicId?: string;
  patientPhone?: string;
}

export const hospitalPatientsLoad = (): Promise<{ ok: true; rows: HospitalPatientRow[] }> =>
  post("/api/staff/profile", { scope: "hospital-patients" }, true);

// ---------- Doctors joining a hospital (invitation, then the doctor's answer) ----------

export interface SentInvite { doctorId: string; doctorName: string; createdAt: number }
export interface FoundDoctor { id: string; name: string; specialty: string; degrees: string; experience: number; hospital: string; area: string; about: string; photo: string; invited: boolean }

// Hospital side: search the doctors already on Daktarly, invite one (they get an email), or take an invitation back.
export const hospitalFindDoctors = async (q: string): Promise<FoundDoctor[]> =>
  (await post<{ ok: true; doctors: FoundDoctor[] }>("/api/staff/profile", { scope: "hospital-find", q }, true)).doctors;
export const hospitalInvite = (doctorId: string): Promise<unknown> => post("/api/staff/profile", { scope: "hospital-invite", doctorId }, true);
export const hospitalInviteCancel = (doctorId: string): Promise<unknown> => post("/api/staff/profile", { scope: "hospital-invite-cancel", doctorId }, true);

// Doctor side: the invitations waiting for me, my answer, and leaving a hospital.
export interface ReceivedInvite { id: string; clinicId: string; clinicName: string; kind: "Hospital" | "Clinic"; area: string; createdAt: number }
export const doctorInvites = (): Promise<{ ok: true; invites: ReceivedInvite[]; current: { clinicId: string; clinicName: string } | null }> =>
  post("/api/staff/profile", { scope: "doctor-invites" }, true);
export const doctorInviteDecide = (id: string, decision: "accept" | "decline"): Promise<unknown> =>
  post("/api/staff/profile", { scope: "doctor-invite-decide", id, decision }, true);
export const doctorLeave = (): Promise<unknown> => post("/api/staff/profile", { scope: "doctor-leave" }, true);


// ---------- Reporting a doctor ----------

// Can the signed-in patient report this doctor now? Only a patient this doctor checked in, and once every 3 days.
export interface ReportStatus {
  eligible: boolean;
  reason: "" | "not-checked-in" | "cooldown";
  nextAt: number; // milliseconds: when the patient may report this doctor again
}
export const reportStatus = async (doctorId: string): Promise<ReportStatus> => {
  const r = await post<{ ok: true } & ReportStatus>("/api/staff/profile", { scope: "report-status", doctorId }, true);
  return { eligible: r.eligible, reason: r.reason, nextAt: r.nextAt };
};
export const reportSubmit = (doctorId: string, reasons: string[], note: string): Promise<unknown> =>
  post("/api/staff/profile", { scope: "report-submit", doctorId, reasons, note }, true);

// Doctor side: the topics only. The patient's name and written note never reach the doctor.
export interface DoctorReport { id: string; at: number; seen: boolean; reasons: string[] }
export const doctorReports = async (): Promise<{ reports: DoctorReport[]; unseen: number }> => {
  const r = await post<{ ok: true; reports: DoctorReport[]; unseen: number }>("/api/staff/profile", { scope: "report-doctor-list" }, true);
  return { reports: r.reports, unseen: r.unseen };
};
export const doctorReportsSeen = (): Promise<unknown> => post("/api/staff/profile", { scope: "report-doctor-seen" }, true);

// Administrator side: the full reports (with the patient's note) and the choices.
export interface AdminReport { id: string; at: number; patientName: string; note: string; reasons: string[] }
export interface AdminReports { count: number; reports: AdminReport[]; suspendedUntil: number; suspension: string }
export const adminReports = async (doctorId: string): Promise<AdminReports> => {
  const r = await post<{ ok: true } & AdminReports>("/api/staff/profile", { scope: "report-admin-list", doctorId }, true);
  return { count: r.count, reports: r.reports, suspendedUntil: r.suspendedUntil, suspension: r.suspension };
};
export const adminReportAct = (doctorId: string, action: "warn" | "ban30"): Promise<unknown> =>
  post("/api/staff/profile", { scope: "report-admin-act", doctorId, action }, true);
