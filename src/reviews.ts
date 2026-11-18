import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { auth, db } from "./firebase";
import { displayName, getSession } from "./auth";
import type { Appointment } from "./booking";

// Reviews of doctors and hospitals. Only a patient with a past appointment can write one (the Firestore rules
// check this too), so every review comes from a real visit. One review per appointment and target.

export type Target = "doctor" | "clinic";

export interface Review {
  id: string;
  targetType: Target;
  targetId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface Summary {
  average: number;
  count: number;
}

export const MAX_COMMENT = 1000;

const toDate = (v: unknown): Date =>
  v && typeof (v as { toDate?: unknown }).toDate === "function" ? (v as { toDate: () => Date }).toDate() : new Date();

const toReview = (id: string, d: Record<string, unknown>): Review => ({
  id,
  targetType: d.targetType === "clinic" ? "clinic" : "doctor",
  targetId: typeof d.targetId === "string" ? d.targetId : "",
  authorId: typeof d.authorId === "string" ? d.authorId : "",
  authorName: typeof d.authorName === "string" ? d.authorName : "Patient",
  rating: typeof d.rating === "number" ? d.rating : 0,
  comment: typeof d.comment === "string" ? d.comment : "",
  createdAt: toDate(d.createdAt),
});

export const summarise = (reviews: Review[]): Summary => ({
  count: reviews.length,
  average: reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0,
});

// Newest first. Two equal filters only, so Firestore needs no extra index.
export const loadReviews = async (type: Target, id: string): Promise<Review[]> => {
  if (!db) return [];
  const snap = await getDocs(query(collection(db, "reviews"), where("targetType", "==", type), where("targetId", "==", id)));
  return snap.docs.map((x) => toReview(x.id, x.data())).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

// The signed-in patient's own reviews first, everyone else's after them, newest first.
export const pinMine = (reviews: Review[], uid: string | undefined): Review[] =>
  uid ? [...reviews.filter((r) => r.authorId === uid), ...reviews.filter((r) => r.authorId !== uid)] : reviews;

// Average rating of every hospital that has reviews, for the hospital list.
export const loadClinicSummaries = async (): Promise<Map<string, Summary>> => {
  const result = new Map<string, Summary>();
  if (!db) return result;
  const snap = await getDocs(query(collection(db, "reviews"), where("targetType", "==", "clinic")));
  const byClinic = new Map<string, Review[]>();
  for (const x of snap.docs) {
    const r = toReview(x.id, x.data());
    byClinic.set(r.targetId, [...(byClinic.get(r.targetId) ?? []), r]);
  }
  for (const [id, list] of byClinic) result.set(id, summarise(list));
  return result;
};

export const reviewId = (appointmentId: string, type: Target): string => `${appointmentId}_${type}`;

// The patient's uncancelled appointment at which they were checked in by this doctor (or a doctor of this
// hospital), and that they have not reviewed yet, or null. No check-in, no review.
export const eligibleVisit = (type: Target, targetId: string, appointments: Appointment[], existing: Review[], _now = new Date()): Appointment | null => {
  const mine = new Set(existing.filter((r) => r.authorId === auth?.currentUser?.uid).map((r) => r.id));
  return (
    appointments.find(
      (a) =>
        a.status !== "cancelled" &&
        (a.visit === "checked-in" || a.visit === "done") &&
        (type === "doctor" ? a.doctorId === targetId : a.clinicId === targetId) &&
        !mine.has(reviewId(a.id, type)),
    ) ?? null
  );
};

export const postReview = async (type: Target, targetId: string, visit: Appointment, rating: number, comment: string): Promise<void> => {
  const profile = getSession();
  const uid = auth?.currentUser?.uid;
  if (!db || !profile || !uid) throw new Error("Please log in to write a review.");
  // Only the first name and the first letter of the last name are shown.
  const name = `${profile.firstName}${profile.lastName ? ` ${profile.lastName[0]}.` : ""}`;
  await setDoc(doc(db, "reviews", reviewId(visit.id, type)), {
    targetType: type,
    targetId,
    authorId: uid,
    authorName: name || displayName(profile),
    appointmentId: visit.id,
    rating,
    comment: comment.trim(),
    createdAt: serverTimestamp(),
  });
};

export const deleteReview = async (id: string): Promise<void> => {
  if (!db) return;
  await deleteDoc(doc(db, "reviews", id));
};
