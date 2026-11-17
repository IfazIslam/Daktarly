import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { fetchRows } from "./applications";
import type { QueueRow, Visit } from "./applications";

// The doctor's bookings, kept live. The panel listens to the database directly, so a change (a patient booking,
// a check in) appears in a moment. If the database does not allow that (for example the new rules are not published
// yet), it quietly falls back to asking the server every few seconds.

const VISITS: Visit[] = ["waiting", "checked-in", "done", "no-show", "rejected"];

const when = (v: unknown): number => {
  const t = v as { toMillis?: () => number } | null | undefined;
  return typeof t?.toMillis === "function" ? t.toMillis() : 0;
};

export const SESSION_ORDER = ["morning", "afternoon", "evening"];
export const inOrder = (a: QueueRow, b: QueueRow): number => SESSION_ORDER.indexOf(a.session) - SESSION_ORDER.indexOf(b.session) || a.token - b.token;
export const isActive = (r: QueueRow): boolean => r.visit === "waiting" || r.visit === "checked-in";

const rowFrom = (id: string, d: Record<string, unknown>): QueueRow => {
  const raw = typeof d.visit === "string" ? d.visit : "waiting";
  const visit = (raw === "in-session" ? "checked-in" : VISITS.includes(raw as Visit) ? raw : "waiting") as Visit;
  return {
    id,
    token: typeof d.token === "number" ? d.token : 0,
    name: typeof d.patientName === "string" ? d.patientName : "Patient",
    patientId: typeof d.patientId === "string" ? d.patientId : "",
    session: typeof d.session === "string" ? d.session : "morning",
    date: typeof d.date === "string" ? d.date : "",
    visit,
    checkedInAt: when(d.checkedInAt),
    checkedOutAt: when(d.checkedOutAt),
    durationSec: typeof d.durationSec === "number" ? d.durationSec : 0,
    patientType: typeof d.patientType === "string" ? d.patientType : "",
    feeCharged: typeof d.feeCharged === "number" ? d.feeCharged : 0,
  };
};

// `date` is one day (YYYY-MM-DD), or null for everything. Returns a function that stops listening.
export const subscribeRows = (doctorId: string, date: string | null, onRows: (rows: QueueRow[]) => void): (() => void) => {
  let stopped = false;
  let unsubscribe: (() => void) | null = null;
  let poll = 0;

  const startPolling = (): void => {
    if (stopped || poll) return;
    const tick = async (): Promise<void> => {
      try {
        const rows = await fetchRows(date);
        if (!stopped) onRows(rows.sort(inOrder));
      } catch {
        /* try again on the next tick */
      }
    };
    void tick();
    poll = window.setInterval(() => void tick(), 4000);
  };

  if (db) {
    try {
      const base = collection(db, "appointments");
      const q = date ? query(base, where("doctorId", "==", doctorId), where("date", "==", date)) : query(base, where("doctorId", "==", doctorId));
      unsubscribe = onSnapshot(
        q,
        (snap) => {
          if (stopped) return;
          const rows = snap.docs
            .filter((d) => d.data().status !== "cancelled")
            .map((d) => rowFrom(d.id, d.data()))
            .sort(inOrder);
          onRows(rows);
        },
        () => {
          unsubscribe?.();
          unsubscribe = null;
          startPolling();
        },
      );
    } catch {
      startPolling();
    }
  } else {
    startPolling();
  }

  return () => {
    stopped = true;
    unsubscribe?.();
    window.clearInterval(poll);
  };
};

// ---------- Kept while the doctor moves between tabs ----------
// Each tab used to start its own listener and wait for it, which made every switch slow. One listener per kind of
// data now stays on, and each tab paints from what it already holds, then follows any change.

export interface Hub {
  key: string;
  ready: boolean; // the first data has arrived
  stop: (() => void) | null;
  rows: QueueRow[];
  subs: Set<(rows: QueueRow[]) => void>;
}

export const newHub = (): Hub => ({ key: "", ready: false, stop: null, rows: [], subs: new Set() });

// Starts listening unless a listener for the same `key` is already running.
export const keepLive = (hub: Hub, key: string, doctorId: string, date: string | null): void => {
  if (hub.key === key && hub.stop) return;
  hub.stop?.();
  hub.key = key;
  hub.ready = false;
  hub.rows = [];
  hub.stop = subscribeRows(doctorId, date, (rows) => {
    hub.rows = rows;
    hub.ready = true;
    hub.subs.forEach((f) => f(rows));
  });
};

export const dropHub = (hub: Hub): void => {
  hub.stop?.();
  Object.assign(hub, newHub());
};
