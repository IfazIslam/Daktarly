import { collection, doc, getDoc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, Timestamp, where } from "firebase/firestore";
import { auth, db } from "./firebase";
import { displayName, getSession, parseISO } from "./auth";
import type { Doctor, Slot } from "./doctorsData";

// Appointments work by session: a doctor sees up to `capacity` patients in a morning, afternoon or evening
// session. Each booking gets the next token number of that session (1, 2, 3 ...), which is the patient's
// place in the queue. Stored in Firestore:
//   sessions/{doctorId}_{date}_{slot}        { issued, active, ... }  how many tokens were given / are still active
//   appointments/{random id}                 one document per booking (it holds the token)
// A booking changes both in one transaction, so two patients can never get the same token.

export const CANCEL_HOURS = 2; // a patient can cancel or reschedule up to this long before the session starts
export const BOOK_DAYS_AHEAD = 10; // how far ahead a patient can book (max 10 days in advance)

export const sessionWindows: Record<Slot, { name: string; time: string; hour: number }> = {
  morning: { name: "Morning", time: "9:00 am to 12:00 pm", hour: 9 },
  afternoon: { name: "Afternoon", time: "2:00 pm to 5:00 pm", hour: 14 },
  evening: { name: "Evening", time: "6:00 pm to 9:00 pm", hour: 18 },
};

export type Status = "booked" | "cancelled" | "completed" | "no-show";

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  clinicId: string;
  hospital: string;
  area: string;
  date: string; // YYYY-MM-DD
  session: Slot;
  sessionId: string;
  token: number;
  fee: number;
  status: Status;
  startsAt: Date;
  visit: string; // set by the doctor's assistant: waiting, checked-in, done, no-show or rejected
  checkedInAt: number; // milliseconds, 0 when not checked in
  checkedOutAt: number;
  durationSec: number; // the time with the doctor, from check in to check out
  patientType: string; // "new" or "follow-up"
  feeCharged: number;
}

// An expected problem with a clear message for the patient (a full session, too late to cancel, ...).
export class BookingError extends Error {}

export const sessionIdOf = (doctorId: string, date: string, slot: Slot): string => `${doctorId}_${date}_${slot}`;

export const sessionStart = (date: string, slot: Slot): Date => {
  const d = parseISO(date) ?? new Date(0);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), sessionWindows[slot].hour);
};

export const formatDay = (date: string): string =>
  (parseISO(date) ?? new Date(0)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// "Tuesday, 10 November 2026 · Evening, 6:00 pm to 9:00 pm"
export const whenText = (a: Pick<Appointment, "date" | "session">): string =>
  `${formatDay(a.date)} · ${sessionWindows[a.session].name}, ${sessionWindows[a.session].time}`;

// The doctor's assistant has finished with this booking (seen, did not come, or rejected).
export const isFinished = (a: Appointment): boolean => ["done", "no-show", "rejected"].includes(a.visit);

export const isUpcoming = (a: Appointment, now = new Date()): boolean => a.status === "booked" && !isFinished(a) && a.startsAt.getTime() > now.getTime();

// Can the patient still cancel or reschedule? Only until CANCEL_HOURS before the session starts.
export const canChange = (a: Appointment, now = new Date()): boolean =>
  a.status === "booked" && !isFinished(a) && a.startsAt.getTime() - CANCEL_HOURS * 3600 * 1000 > now.getTime();

const toDate = (v: unknown): Date =>
  v && typeof (v as { toDate?: unknown }).toDate === "function" ? (v as Timestamp).toDate() : new Date(0);

const toAppointment = (id: string, d: Record<string, unknown>): Appointment => {
  const s = (k: string): string => (typeof d[k] === "string" ? (d[k] as string) : "");
  const n = (k: string): number => (typeof d[k] === "number" ? (d[k] as number) : 0);
  return {
    id,
    patientId: s("patientId"),
    patientName: s("patientName"),
    doctorId: s("doctorId"),
    doctorName: s("doctorName"),
    specialty: s("specialty"),
    clinicId: s("clinicId"),
    hospital: s("hospital"),
    area: s("area"),
    date: s("date"),
    session: (s("session") || "morning") as Slot,
    sessionId: s("sessionId"),
    token: n("token"),
    fee: n("fee"),
    status: (s("status") || "booked") as Status,
    startsAt: toDate(d.startsAt),
    visit: s("visit") === "in-session" ? "checked-in" : s("visit") || "waiting",
    checkedInAt: toDate(d.checkedInAt).getTime(),
    checkedOutAt: toDate(d.checkedOutAt).getTime(),
    durationSec: n("durationSec"),
    patientType: s("patientType"),
    feeCharged: n("feeCharged"),
  };
};

// "12 min 30 s", "45 s"
export const formatDuration = (sec: number): string => {
  const m = Math.floor(sec / 60);
  const r = Math.round(sec % 60);
  return m > 0 ? `${m} min${r ? ` ${r} s` : ""}` : `${r} s`;
};

// Follows one appointment live (for example when the doctor's assistant checks the patient in).
export const watchAppointment = (id: string, onChange: (a: Appointment) => void): (() => void) => {
  if (!db) return () => undefined;
  return onSnapshot(
    doc(db, "appointments", id),
    (snap) => {
      if (snap.exists()) onChange(toAppointment(snap.id, snap.data()));
    },
    () => undefined,
  );
};

const store = (): NonNullable<typeof db> => {
  if (!db) throw new BookingError("Appointments are not available right now.");
  return db;
};

// All of the signed-in patient's appointments, soonest first.
export const myAppointments = async (): Promise<Appointment[]> => {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid) return [];
  const snap = await getDocs(query(collection(db, "appointments"), where("patientId", "==", uid)));
  return snap.docs.map((x) => toAppointment(x.id, x.data())).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
};

export const getAppointment = async (id: string): Promise<Appointment | null> => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, "appointments", id));
    return snap.exists() ? toAppointment(snap.id, snap.data()) : null;
  } catch {
    return null; // someone else's appointment: the rules do not let us read it
  }
};

// Seats still free in each of the doctor's sessions on a date.
export const seatsLeft = async (doctor: Doctor, date: string): Promise<Partial<Record<Slot, number>>> => {
  const database = store();
  const result: Partial<Record<Slot, number>> = {};
  await Promise.all(
    doctor.slots.map(async (slot) => {
      const snap = await getDoc(doc(database, "sessions", sessionIdOf(doctor.id, date, slot)));
      const active = snap.exists() ? Number(snap.data().active) || 0 : 0;
      result[slot] = Math.max(0, doctor.capacity - active);
    }),
  );
  return result;
};

// Books a session and gives the next token. With `from`, the old appointment is cancelled in the same step
// (rescheduling), so the patient never loses their place without getting a new one.
export const bookAppointment = async (doctor: Doctor, date: string, slot: Slot, from?: Appointment): Promise<Appointment> => {
  const database = store();
  const profile = getSession();
  const user = auth?.currentUser;
  if (!user || !profile) throw new BookingError("Please log in to book an appointment.");
  if (!doctor.days.includes((parseISO(date) ?? new Date(0)).getDay()) || !doctor.slots.includes(slot)) {
    throw new BookingError("The doctor does not sit at that time.");
  }
  const startsAt = sessionStart(date, slot);
  if (startsAt.getTime() <= Date.now()) throw new BookingError("That session has already started. Please choose another.");
  if (from && !canChange(from)) throw new BookingError(`An appointment can only be changed up to ${CANCEL_HOURS} hours before it starts.`);

  const sid = sessionIdOf(doctor.id, date, slot);
  if (from && from.sessionId === sid) throw new BookingError("That is the same session. Please choose a different date or time.");

  const mine = await myAppointments();
  if (mine.some((a) => a.status === "booked" && !isFinished(a) && a.sessionId === sid)) {
    throw new BookingError("You already have an appointment in this session.");
  }

  const sessionRef = doc(database, "sessions", sid);
  const newRef = doc(collection(database, "appointments")); // a new random id, nothing is written yet
  const id = newRef.id;
  let token = 0;

  await runTransaction(database, async (tx) => {
    // All reads first, then the writes.
    const session = await tx.get(sessionRef);
    const oldRef = from ? doc(database, "appointments", from.id) : null;
    const oldSessionRef = from ? doc(database, "sessions", from.sessionId) : null;
    const old = oldRef ? await tx.get(oldRef) : null;
    const oldSession = oldSessionRef ? await tx.get(oldSessionRef) : null;
    if (old && (!old.exists() || old.data().status !== "booked")) throw new BookingError("The old appointment is no longer active.");

    const issued = session.exists() ? Number(session.data().issued) || 0 : 0;
    const active = session.exists() ? Number(session.data().active) || 0 : 0;
    if (active >= doctor.capacity) throw new BookingError("Sorry, that session is full. Please choose another.");

    token = issued + 1;
    tx.set(newRef, {
      patientId: user.uid,
      patientName: displayName(profile),
      doctorId: doctor.id,
      doctorName: doctor.name,
      specialty: doctor.specialty,
      clinicId: doctor.clinicId,
      hospital: doctor.hospital,
      area: doctor.area,
      date,
      session: slot,
      sessionId: sid,
      token,
      fee: doctor.fee,
      status: "booked",
      startsAt: Timestamp.fromDate(startsAt),
      createdAt: serverTimestamp(),
      ...(from ? { rescheduledFrom: from.id } : {}),
    });
    if (session.exists()) tx.update(sessionRef, { issued: token, active: active + 1, lastApptId: id });
    else tx.set(sessionRef, { doctorId: doctor.id, date, slot, issued: 1, active: 1, lastApptId: id });

    if (oldRef && oldSessionRef && oldSession) {
      tx.update(oldRef, { status: "cancelled", cancelledAt: serverTimestamp(), rescheduledTo: id });
      tx.update(oldSessionRef, { active: Math.max(0, (Number(oldSession.data()?.active) || 1) - 1), lastCancelId: from!.id });
    }
  });

  return {
    id,
    patientId: user.uid,
    patientName: displayName(profile),
    doctorId: doctor.id,
    doctorName: doctor.name,
    specialty: doctor.specialty,
    clinicId: doctor.clinicId,
    hospital: doctor.hospital,
    area: doctor.area,
    date,
    session: slot,
    sessionId: sid,
    token,
    fee: doctor.fee,
    status: "booked",
    startsAt,
    visit: "waiting",
    checkedInAt: 0,
    checkedOutAt: 0,
    durationSec: 0,
    patientType: "",
    feeCharged: 0,
  };
};

export const cancelAppointment = async (a: Appointment): Promise<void> => {
  const database = store();
  if (!canChange(a)) throw new BookingError(`An appointment can only be cancelled up to ${CANCEL_HOURS} hours before it starts.`);
  const appointmentRef = doc(database, "appointments", a.id);
  const sessionRef = doc(database, "sessions", a.sessionId);
  await runTransaction(database, async (tx) => {
    const appointment = await tx.get(appointmentRef);
    const session = await tx.get(sessionRef);
    if (!appointment.exists() || appointment.data().status !== "booked") throw new BookingError("This appointment is already cancelled.");
    tx.update(appointmentRef, { status: "cancelled", cancelledAt: serverTimestamp() });
    tx.update(sessionRef, { active: Math.max(0, (Number(session.data()?.active) || 1) - 1), lastCancelId: a.id });
  });
};
