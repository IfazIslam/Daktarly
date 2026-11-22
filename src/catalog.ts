import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { doctors as sampleDoctors, getDoctorPhone } from "./doctorsData";
import type { Doctor, Slot } from "./doctorsData";
import { clinics as sampleClinics } from "./clinicsData";
import type { Clinic } from "./clinicsData";

// Doctors and clinics come from Firestore ("doctors" and "clinics" collections, filled by `npm run seed`).
// Anyone can read them (see firestore.rules) but nobody can change them from the website.
// If the database is empty or cannot be reached, the sample data in doctorsData.ts and clinicsData.ts is used,
// so the site keeps working.

export interface Catalog {
  doctors: Doctor[];
  clinics: Clinic[];
  source: "database" | "sample";
}

const slotKeys: Slot[] = ["morning", "afternoon", "evening"];

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const toDoctor = (id: string, d: Record<string, unknown>): Doctor => ({
  id,
  clinicId: str(d.clinicId),
  name: str(d.name, "Doctor"),
  phone: getDoctorPhone(id, str(d.phone) || undefined),
  specialty: str(d.specialty),
  hospital: str(d.hospital),
  area: str(d.area),
  rating: num(d.rating),
  reviews: num(d.reviews),
  fee: num(d.fee),
  feeFollowUp: num(d.feeFollowUp) || undefined,
  followUpDays: num(d.followUpDays) || undefined,
  days: Array.isArray(d.days) ? d.days.filter((x): x is number => typeof x === "number") : [],
  slots: strings(d.slots).filter((x): x is Slot => (slotKeys as string[]).includes(x)),
  capacity: num(d.capacity, 20),
  degrees: str(d.degrees),
  experience: num(d.experience),
  about: str(d.about),
  bio: str(d.bio),
  treats: strings(d.treats),
  keywords: strings(d.keywords),
  photo: str(d.photo) || undefined,
  treated: num(d.treated),
});

const toClinic = (id: string, d: Record<string, unknown>): Clinic => ({
  id,
  name: str(d.name, "Hospital"),
  kind: d.kind === "Clinic" ? "Clinic" : "Hospital",
  area: str(d.area),
  address: str(d.address),
  phone: str(d.phone),
  hours: strings(d.hours),
  about: str(d.about),
  photo: str(d.photo) || undefined,
  services: strings(d.services),
  treatments: strings(d.treatments),
  advancements: strings(d.advancements),
  limitations: strings(d.limitations),
});

let cached: Promise<Catalog> | null = null;
let cachedAt = 0;
let memoryCatalog: Catalog | null = null;

// The rating and review count on a doctor's card come from the patients' reviews, so they are always the real
// average of what patients wrote. A doctor with no reviews keeps the number stored on the doctor.
const withReviewRatings = async (doctors: Doctor[]): Promise<void> => {
  if (!db) return;
  try {
    const snap = await getDocs(query(collection(db, "reviews"), where("targetType", "==", "doctor")));
    const totals = new Map<string, { sum: number; count: number }>();
    for (const x of snap.docs) {
      const r = x.data();
      if (typeof r.targetId !== "string" || typeof r.rating !== "number") continue;
      const t = totals.get(r.targetId) ?? { sum: 0, count: 0 };
      t.sum += r.rating;
      t.count += 1;
      totals.set(r.targetId, t);
    }
    for (const doctor of doctors) {
      const t = totals.get(doctor.id);
      if (t?.count) {
        doctor.rating = t.sum / t.count;
        doctor.reviews = t.count;
      }
    }
  } catch (e) {
    console.warn("Could not read the doctors' review ratings:", e);
  }
};

const fetchCatalog = async (): Promise<Catalog> => {
  if (!db) return { doctors: sampleDoctors, clinics: sampleClinics, source: "sample" };
  try {
    const [d, c] = await Promise.all([getDocs(collection(db, "doctors")), getDocs(collection(db, "clinics"))]);
    // Whatever is in the database is what the site shows, even if it is empty: real doctors only, never made-up ones.
    // (The samples are only for when the database cannot be reached at all.)
    // A doctor warned or banned by Daktarly is hidden until the suspension ends (suspendedUntil is set by the server).
    const suspended = (data: Record<string, unknown>): boolean => ((data.suspendedUntil as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0) > Date.now();
    const doctors = d.docs.filter((x) => !suspended(x.data())).map((x) => toDoctor(x.id, x.data()));
    await withReviewRatings(doctors);
    return {
      doctors,
      clinics: c.docs.map((x) => toClinic(x.id, x.data())),
      source: "database",
    };
  } catch (e) {
    console.warn("Using the sample doctors and clinics:", e);
    return { doctors: sampleDoctors, clinics: sampleClinics, source: "sample" };
  }
};

// A copy of the doctors and hospitals is kept in this browser, so repeat visits show them at once while a fresh
// copy is fetched in the background. (Only public data is kept: never appointments or personal details.)
const SAVED_KEY = "daktarly.catalog.v1";
const SAVED_MINUTES = 5;

const readSaved = (): Catalog | null => {
  if (memoryCatalog) return memoryCatalog;
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { at: number; data: Catalog };
    if (Date.now() - saved.at < SAVED_MINUTES * 60000 && saved.data.doctors?.length) {
      memoryCatalog = saved.data;
      return saved.data;
    }
    return null;
  } catch {
    return null;
  }
};

const save = (catalog: Catalog): void => {
  if (catalog.source !== "database") return; // the sample fallback is not worth keeping
  memoryCatalog = catalog;
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify({ at: Date.now(), data: catalog }));
  } catch {
    /* storage is full or unavailable */
  }
};

export const getCachedCatalog = (): Catalog | null => memoryCatalog || readSaved();

export const loadCatalog = (): Promise<Catalog> => {
  if (cached) {
    // Kept for this visit, but looked at again in the background now and then so new doctors show up.
    if (Date.now() - cachedAt > 120000) {
      cachedAt = Date.now();
      void fetchCatalog().then((fresh) => {
        save(fresh);
        if (fresh.source === "database") {
          cached = Promise.resolve(fresh);
          memoryCatalog = fresh;
        }
      });
    }
    return cached;
  }
  cachedAt = Date.now();
  const saved = readSaved();
  if (saved) {
    memoryCatalog = saved;
    cached = Promise.resolve(saved);
    // Refresh behind the scenes: pages opened later in this visit use the fresh copy.
    void fetchCatalog().then((fresh) => {
      save(fresh);
      if (fresh.source === "database") {
        cached = Promise.resolve(fresh);
        memoryCatalog = fresh;
      }
    });
    return cached;
  }
  cached = fetchCatalog().then((fresh) => {
    save(fresh);
    memoryCatalog = fresh;
    return fresh;
  });
  return cached;
};

export const doctorsAt = (catalog: Catalog, clinicId: string): Doctor[] =>
  catalog.doctors.filter((d) => d.clinicId === clinicId).sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);

// Forgets the kept copy, so the next page shows fresh data (used after a review is posted or deleted).
export const refreshCatalog = (): void => {
  cached = null;
  try {
    localStorage.removeItem(SAVED_KEY);
  } catch {
    /* storage unavailable */
  }
};
