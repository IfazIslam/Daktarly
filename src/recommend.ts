import type { Catalog } from "./catalog";
import type { Clinic } from "./clinicsData";
import type { Doctor } from "./doctorsData";
import { ageFromDob } from "./auth";
import type { Profile } from "./auth";
import { questions } from "./health";

// Turns a patient's health answers into recommended doctors and hospitals.
// It points to the kind of doctor that fits the answers. It does not diagnose anything.

export interface Recommendation {
  focus: string[]; // the answers that mattered most, in plain words
  specialties: { name: string; score: number; reasons: string[] }[];
  doctors: { doctor: Doctor; why: string[] }[];
  hospitals: { clinic: Clinic; doctors: Doctor[] }[];
}

const MAX_SPECIALTIES = 3;
const DOCTORS_PER_SPECIALTY = 2;
const MAX_DOCTORS = 6;
const MAX_HOSPITALS = 3;

const GENERAL = "General Medicine";

// The wording of an answer, as the patient saw it.
const labelOf = (questionId: string, key: string): string =>
  questions.find((q) => q.id === questionId)?.options.find((o) => o.key === key)?.label ?? key;

const specialtyOf = (questionId: string, key: string): string | undefined =>
  questions.find((q) => q.id === questionId)?.options.find((o) => o.key === key)?.specialty;

export const recommend = (profile: Profile, catalog: Catalog): Recommendation | null => {
  const h = profile.health;
  if (!h) return null;

  const scores = new Map<string, { scaled: number; fixed: number; reasons: string[] }>();
  const add = (specialty: string, points: number, reason: string, scaled: boolean): void => {
    const entry = scores.get(specialty) ?? { scaled: 0, fixed: 0, reasons: [] };
    if (scaled) entry.scaled += points;
    else entry.fixed += points;
    if (!entry.reasons.includes(reason)) entry.reasons.push(reason);
    scores.set(specialty, entry);
  };

  // What the patient usually gets sick with (2 points) and long-term conditions (3 points).
  for (const key of h.problems) {
    const specialty = specialtyOf("problems", key);
    if (!specialty) continue;
    // "Women's health" only counts for patients who are not male.
    if (specialty === "Gynecology" && profile.sex === "Male") continue;
    add(specialty, 2, labelOf("problems", key), true);
  }
  for (const key of h.conditions) {
    const specialty = specialtyOf("conditions", key);
    if (specialty) add(specialty, 3, labelOf("conditions", key), true);
  }

  // Problems that are serious or long-lasting count for more.
  const impact = h.impact === "severe" ? 1.5 : h.impact === "moderate" ? 1.25 : 1;
  const duration = h.duration === "long" || h.duration === "half-year" ? 1.15 : 1;
  const scale = impact * duration;

  // Getting sick often points to a general doctor who can look at the whole picture.
  if (h.frequency === "daily" || h.frequency === "weekly") add(GENERAL, 2, "You get sick often", false);
  else if (h.frequency === "monthly") add(GENERAL, 1, "You get sick often", false);

  if (h.tobacco === "daily") {
    add("Cardiology", 1, "Tobacco use", false);
    add(GENERAL, 1, "Tobacco use", false);
  }

  // Children are best seen by a children's doctor.
  const age = ageFromDob(profile.dob);
  if (age !== null && age < 16) add("Pediatrics", 6, "Child health", false);

  // Nothing stands out: a general doctor for a regular check-up.
  if (scores.size === 0) add(GENERAL, 1, "A regular check-up", false);

  const specialties = [...scores.entries()]
    .map(([name, s]) => ({ name, score: s.scaled * scale + s.fixed, reasons: s.reasons }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, MAX_SPECIALTIES);

  const best = (list: Doctor[]): Doctor[] => [...list].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);

  // The best rated doctors of each recommended specialty, most relevant specialty first.
  const doctors: Recommendation["doctors"] = [];
  for (const s of specialties) {
    for (const doctor of best(catalog.doctors.filter((d) => d.specialty === s.name)).slice(0, DOCTORS_PER_SPECIALTY)) {
      doctors.push({ doctor, why: s.reasons });
    }
  }

  // Hospitals ranked by how many recommended doctors they have, and how relevant and highly rated those are.
  const weight = new Map(specialties.map((s) => [s.name, s.score]));
  const hospitals = catalog.clinics
    .map((clinic) => {
      const matching = best(catalog.doctors.filter((d) => d.clinicId === clinic.id && weight.has(d.specialty)));
      const score = matching.reduce((sum, d) => sum + (weight.get(d.specialty) ?? 0) * d.rating, 0);
      return { clinic, doctors: matching, score };
    })
    .filter((x) => x.doctors.length > 0)
    .sort((a, b) => b.score - a.score || a.clinic.name.localeCompare(b.clinic.name))
    .slice(0, MAX_HOSPITALS)
    .map(({ clinic, doctors: matching }) => ({ clinic, doctors: matching }));

  const focus = [...new Set(specialties.flatMap((s) => s.reasons))].slice(0, 4);

  return { focus, specialties, doctors: doctors.slice(0, MAX_DOCTORS), hospitals };
};
