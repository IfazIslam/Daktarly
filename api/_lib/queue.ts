// The doctor's queue: one booking per patient, in the order they will be seen.
// A booking's "visit" says where the patient is: waiting, checked-in, done, no-show or rejected.

export const SESSION_ORDER = ["morning", "afternoon", "evening"];

export interface Row {
  id: string;
  token: number;
  name: string;
  patientId: string;
  session: string;
  date: string;
  visit: string;
  checkedInAt: number; // milliseconds, 0 when not checked in
  checkedOutAt: number;
  durationSec: number;
  patientType: string; // "new" or "follow-up" once checked in
  feeCharged: number;
}

const millis = (v: unknown): number => {
  const t = v as { toMillis?: () => number } | null | undefined;
  return typeof t?.toMillis === "function" ? t.toMillis() : 0;
};

export const toRow = (id: string, a: Record<string, unknown>): Row => {
  const visitRaw = typeof a.visit === "string" ? a.visit : "waiting";
  return {
    id,
    token: typeof a.token === "number" ? a.token : 0,
    name: typeof a.patientName === "string" ? a.patientName : "Patient",
    patientId: typeof a.patientId === "string" ? a.patientId : "",
    session: typeof a.session === "string" ? a.session : "morning",
    date: typeof a.date === "string" ? a.date : "",
    visit: visitRaw === "in-session" ? "checked-in" : visitRaw, // older name for the same thing
    checkedInAt: millis(a.checkedInAt),
    checkedOutAt: millis(a.checkedOutAt),
    durationSec: typeof a.durationSec === "number" ? a.durationSec : 0,
    patientType: typeof a.patientType === "string" ? a.patientType : "",
    feeCharged: typeof a.feeCharged === "number" ? a.feeCharged : 0,
  };
};

export const inOrder = (a: Row, b: Row): number => SESSION_ORDER.indexOf(a.session) - SESSION_ORDER.indexOf(b.session) || a.token - b.token;
export const isActive = (r: Row): boolean => r.visit === "waiting" || r.visit === "checked-in";

// The whole days between two YYYY-MM-DD dates.
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
