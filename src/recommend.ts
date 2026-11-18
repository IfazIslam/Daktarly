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
const MAX_DOCTORS = 6;
const MAX_HOSPITALS = 3;

const GENERAL = "General Medicine";

// ---------- Word-level matching ----------
// A doctor is matched on what they treat, their specialty, keywords, short description, own words, degrees and
// experience, word by word, so "blood pressure" finds "High blood pressure" and "pressure" alone still counts.

const GENERIC = new Set(["high", "low", "problem", "problems", "trouble", "disease", "long", "term", "usually", "and", "or", "the", "of", "a", "an", "with", "in", "your", "get", "sick", "none", "these", "health"]);

// Extra words that mean the same as an answer, so a doctor who writes "hypertension" or "BP" still matches.
const SYNONYMS: Record<string, string[]> = {
  "fever-cold": ["fever", "cold", "flu", "infection", "cough"],
  headache: ["headache", "migraine", "head"],
  stomach: ["stomach", "digestion", "gastric", "gas", "acidity", "ulcer", "liver", "abdominal"],
  skin: ["skin", "hair", "rash", "acne", "eczema", "allergy"],
  breathing: ["cough", "breathing", "asthma", "lung", "chest"],
  pain: ["joint", "back", "muscle", "pain", "bone", "spine", "knee"],
  heart: ["heart", "chest", "palpitation", "cardiac"],
  fatigue: ["tiredness", "weakness", "fatigue", "tired"],
  mood: ["stress", "anxiety", "mood", "depression", "sleep", "insomnia"],
  ent: ["ear", "nose", "throat", "sinus", "tonsil", "hearing"],
  eyes: ["eye", "vision", "cataract"],
  womens: ["women", "pregnancy", "pregnant", "maternity", "period", "gynecology"],
  diabetes: ["diabetes", "sugar", "insulin"],
  "blood-pressure": ["blood", "pressure", "hypertension", "bp"],
  "heart-disease": ["heart", "cardiac", "cardiology", "cholesterol"],
  asthma: ["asthma", "lung", "breathing", "wheeze"],
  thyroid: ["thyroid", "hormone"],
  kidney: ["kidney", "renal", "nephrology"],
  arthritis: ["arthritis", "joint", "rheumatoid"],
  mental: ["depression", "anxiety", "mental", "mood"],
};

// Lower case, letters and digits only, and a simple singular form so "headaches" matches "headache".
const stem = (w: string): string => (w.length > 3 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1)
    .map(stem);

// The same word, or one that starts with the other (for example "cardio" and "cardiology"), at least four letters.
const same = (a: string, b: string): boolean => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
const hits = (terms: string[], pool: string[]): number => terms.filter((t) => pool.some((w) => same(t, w))).length;

interface Answer {
  label: string;
  specialty?: string;
  terms: string[]; // the answer's own words (its label), the strongest signal
  extra: string[]; // synonyms, a weaker signal
  weight: number;
}

// How well one doctor fits one answer, and the points that earns.
const fit = (doctor: Doctor, a: Answer): number => {
  const treats = words(doctor.treats.join(" "));
  const field = words(`${doctor.specialty} ${doctor.keywords.join(" ")}`);
  const text = words(`${doctor.about} ${doctor.bio} ${doctor.degrees}`);
  const all = [...new Set([...a.terms, ...a.extra])];
  if (!all.length) return 0;
  const share = (pool: string[]): number => hits(a.terms.length ? a.terms : all, pool) / (a.terms.length || all.length);
  const any = (pool: string[]): number => (hits(all, pool) > 0 ? 1 : 0);
  let points = 0;
  if (a.specialty && doctor.specialty === a.specialty) points += 4;
  // What the doctor treats counts most: every word of the answer is worth the most, a single word still counts.
  points += 6 * share(treats) + (share(treats) === 1 ? 2 : 0) + 1.5 * any(treats);
  points += 3 * share(field) + 1 * any(field);
  points += 1.5 * share(text) + 0.5 * any(text);
  return points;
};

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

  // Every answer the patient chose, with its own words, so each doctor can be matched word by word.
  const answers: Answer[] = [];
  for (const key of h.problems) {
    const specialty = specialtyOf("problems", key);
    if (specialty === "Gynecology" && profile.sex === "Male") continue;
    const label = labelOf("problems", key);
    if (key === "none") continue;
    answers.push({ label, specialty, terms: words(label).filter((w) => !GENERIC.has(w)), extra: (SYNONYMS[key] ?? []).map(stem), weight: 2 * scale });
  }
  for (const key of h.conditions) {
    if (key === "none") continue;
    const label = labelOf("conditions", key);
    answers.push({ label, specialty: specialtyOf("conditions", key), terms: words(label).filter((w) => !GENERIC.has(w)), extra: (SYNONYMS[key] ?? []).map(stem), weight: 3 * scale });
  }
  // The general fallbacks (often sick, tobacco, a child, a check-up) still point to their specialties.
  const fallback = specialties.filter((s) => !answers.some((a) => a.specialty === s.name));

  const ranked = catalog.doctors
    .map((doctor) => {
      let score = 0;
      const why: string[] = [];
      for (const a of answers) {
        const f = fit(doctor, a);
        if (f <= 0) continue;
        score += f * a.weight;
        if (!why.includes(a.label)) why.push(a.label);
      }
      for (const s of fallback) {
        if (doctor.specialty !== s.name) continue;
        score += s.score;
        for (const r of s.reasons) if (!why.includes(r)) why.push(r);
      }
      // Experience and rating only break ties between doctors who fit equally well.
      const tie = Math.min(doctor.experience, 40) / 40 + doctor.rating / 5;
      return { doctor, why, score, tie };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.tie - a.tie || b.doctor.reviews - a.doctor.reviews || a.doctor.name.localeCompare(b.doctor.name));

  const doctors: Recommendation["doctors"] = ranked.slice(0, MAX_DOCTORS).map((x) => ({ doctor: x.doctor, why: x.why }));

  // Hospitals ranked by how well their doctors fit, summed over every matching doctor.
  const hospitals = catalog.clinics
    .map((clinic) => {
      const matching = ranked.filter((x) => x.doctor.clinicId === clinic.id);
      return { clinic, doctors: matching.map((x) => x.doctor), score: matching.reduce((sum, x) => sum + x.score, 0) };
    })
    .filter((x) => x.doctors.length > 0)
    .sort((a, b) => b.score - a.score || a.clinic.name.localeCompare(b.clinic.name))
    .slice(0, MAX_HOSPITALS)
    .map(({ clinic, doctors: matching }) => ({ clinic, doctors: matching }));

  const focus = [...new Set(specialties.flatMap((s) => s.reasons))].slice(0, 4);

  return { focus, specialties, doctors, hospitals };
};

// ---------- Doctors for the chat assistant ----------
// The doctors the assistant may suggest in a conversation: the ones that fit what the patient has just written,
// together with their health answers, best first. The assistant only ever sees (and so only ever names) these.

const CHAT_STOP = new Set(["have", "has", "had", "been", "for", "two", "days", "day", "week", "weeks", "since", "from", "that", "this", "with", "what", "which", "who", "how", "can", "could", "should", "would", "will", "you", "your", "please", "want", "need", "like", "see", "any", "some", "doctor", "doctors", "suggest", "recommend", "good", "best", "find", "show", "tell", "about", "when", "there", "they", "them", "very", "much", "feel", "feeling", "get", "getting", "got", "also", "just", "not", "are", "was", "were", "but", "and", "the", "its", "our", "out", "too", "now", "then", "than", "more", "lot", "bad", "hospital", "clinic", "appointment", "book"]);

export const doctorsForChat = (profile: Profile | null, catalog: Catalog, chatText: string, limit = 12): Doctor[] => {
  const answers: Answer[] = [];
  const h = profile?.health;
  if (profile && h) {
    const impact = h.impact === "severe" ? 1.5 : h.impact === "moderate" ? 1.25 : 1;
    for (const key of h.problems) {
      if (key === "none") continue;
      const specialty = specialtyOf("problems", key);
      if (specialty === "Gynecology" && profile.sex === "Male") continue;
      const label = labelOf("problems", key);
      answers.push({ label, specialty, terms: words(label).filter((w) => !GENERIC.has(w)), extra: (SYNONYMS[key] ?? []).map(stem), weight: 1 * impact });
    }
    for (const key of h.conditions) {
      if (key === "none") continue;
      const label = labelOf("conditions", key);
      answers.push({ label, specialty: specialtyOf("conditions", key), terms: words(label).filter((w) => !GENERIC.has(w)), extra: (SYNONYMS[key] ?? []).map(stem), weight: 1.5 * impact });
    }
  }
  // What the patient wrote counts the most: each of their own words is matched on its own.
  const mine = [...new Set(words(chatText).filter((w) => w.length > 2 && !GENERIC.has(w) && !CHAT_STOP.has(w)))].slice(0, 40);
  for (const w of mine) answers.push({ label: w, terms: [w], extra: [], weight: 4 });

  return catalog.doctors
    .map((doctor) => {
      let score = 0;
      for (const a of answers) score += fit(doctor, a) * a.weight;
      return { doctor, score, tie: Math.min(doctor.experience, 40) / 40 + doctor.rating / 5 };
    })
    .sort((a, b) => b.score - a.score || b.tie - a.tie || a.doctor.name.localeCompare(b.doctor.name))
    .slice(0, limit)
    .map((x) => x.doctor);
};
