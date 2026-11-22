import { Timestamp } from "firebase-admin/firestore";
import { db, getDeps } from "../_lib/deps.js";
import { requireDoctor } from "../_lib/admin.js";
import { HttpError, route } from "../_lib/http.js";
import { hospitalAction } from "../_lib/hospital.js";
import { doctorLinkAction } from "../_lib/doctorLink.js";
import { reportAction } from "../_lib/reports.js";
import { siteUrl } from "../_lib/applications.js";

// POST /api/staff/profile   { name, specialty, degrees, experience, about, bio, treats, hospital, area, fee,
//                             feeFollowUp, followUpDays, days, slots, capacity, photo }   ->   { ok: true, doctorId }
// An approved doctor saves their profile. Saving it creates (or updates) their public doctor page, which is
// what patients see. The doctor can only ever change their own page: it is tied to their login, never to an id
// sent by the browser.

const SLOTS = ["morning", "afternoon", "evening"];
const bad = (message: string): HttpError => new HttpError(message, 400);

const text = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max) : "";

const whole = (v: unknown, min: number, max: number, what: string): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`Please check ${what}.`);
  return n;
};

const list = (v: unknown, each: number, most: number): string[] => {
  const raw = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,\n]/) : [];
  const out: string[] = [];
  for (const item of raw) {
    const t = text(item, each);
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.slice(0, most);
};

const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30) || "doctor";

export default route(
  async (body, _ip, req) => {
    // Hospital and clinic admins use this same route for their own page and the doctors they add.
    if (typeof body.scope === "string" && body.scope.startsWith("hospital-")) return hospitalAction(body, req.headers.authorization, siteUrl(req));
    // Patients reporting doctors, the doctor reading their reports, the administrator acting on them (see reports.ts).
    if (typeof body.scope === "string" && body.scope.startsWith("report-")) return reportAction(body, req.headers.authorization, siteUrl(req));
    if (typeof body.scope === "string" && body.scope === "doctor-cover-save") {
      const { uid, staff } = await requireDoctor(req.headers.authorization);
      const hour = Math.floor(Date.now() / 3_600_000);
      await getDeps().limit(`staffprofile-${uid}-${hour}`, 60, "Too many saves. Please try again later.");
      const cover = typeof body.cover === "string" ? body.cover.trim() : "";
      const cloud = process.env.VITE_CLOUDINARY_CLOUD_NAME;
      if (cover && (cover.length > 500 || !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/.test(cover) || (cloud && !cover.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`)))) {
        throw bad("That cover photo could not be accepted.");
      }
      if (staff.doctorId) {
        await db().collection("doctors").doc(String(staff.doctorId)).set({ cover, updatedAt: Timestamp.now() }, { merge: true });
      }
      return { ok: true, cover };
    }
    // A doctor answering a hospital's invitation, or leaving a hospital (see doctorLink.ts).
    if (typeof body.scope === "string" && body.scope.startsWith("doctor-")) return doctorLinkAction(body, req.headers.authorization);
    const { uid, staff } = await requireDoctor(req.headers.authorization);
    const hour = Math.floor(Date.now() / 3_600_000);
    await getDeps().limit(`staffprofile-${uid}-${hour}`, 60, "Too many saves. Please try again later.");

    const name = text(body.name, 120);
    const phone = typeof body.phone === "string" ? text(body.phone, 30) : undefined;
    const specialty = text(body.specialty, 80);
    const degrees = text(body.degrees, 200);
    const store = db();
    const doctorId = typeof staff.doctorId === "string" && staff.doctorId ? staff.doctorId : `${slug(name)}-${uid.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
    const ref = store.collection("doctors").doc(doctorId);
    const existing = await ref.get();
    // A doctor who joined a hospital by invitation keeps that hospital until they (or the hospital) end it.
    // Saving the profile never moves them: the hospital's name and area come from the hospital, not this form.
    const was = existing.data() ?? {};
    const linkedTo = typeof was.clinicId === "string" ? was.clinicId : "";
    const hospital = linkedTo ? text(was.hospital, 120) : text(body.hospital, 120);
    const area = linkedTo ? text(was.area, 60) : text(body.area, 60);
    if (!name) throw bad("Please enter your name.");
    if (!specialty) throw bad("Please enter your specialty.");
    if (!degrees) throw bad("Please enter your degrees, for example MBBS, FCPS.");
    if (!hospital) throw bad("Please enter the hospital or chamber where you see patients.");
    if (!area) throw bad("Please choose your area.");

    const experience = whole(body.experience, 0, 70, "your years of experience");
    const fee = whole(body.fee, 0, 100000, "your consultation fee");
    const capacity = whole(body.capacity ?? 20, 1, 100, "the number of patients per session");
    const feeFollowUp = whole(body.feeFollowUp ?? 0, 0, 100000, "your follow-up fee");
    const followUpDays = whole(body.followUpDays ?? 15, 1, 90, "the follow-up period in days");

    const days = [...new Set(Array.isArray(body.days) ? body.days.map(Number) : [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (!days.length) throw bad("Please choose at least one day you see patients.");
    const slots = SLOTS.filter((s) => Array.isArray(body.slots) && body.slots.includes(s));
    if (!slots.length) throw bad("Please choose at least one session: morning, afternoon or evening.");

    const about = text(body.about, 240);
    const bio = typeof body.bio === "string" ? body.bio.replace(/\r/g, "").trim().slice(0, 1500) : "";
    const treats = list(body.treats, 40, 12);

    // The photo is optional. If there is one it must be a picture in this site's own Cloudinary account.
    const photo = typeof body.photo === "string" ? body.photo.trim() : "";
    const cloud = process.env.VITE_CLOUDINARY_CLOUD_NAME;
    if (photo && (photo.length > 500 || !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/.test(photo) || (cloud && !photo.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`)))) {
      throw bad("That photo could not be accepted. Please choose it again.");
    }

    const cover = typeof body.cover === "string" ? body.cover.trim() : "";
    if (cover && (cover.length > 500 || !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/.test(cover) || (cloud && !cover.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`)))) {
      throw bad("That cover photo could not be accepted. Please choose it again.");
    }

    const keywords = [...new Set([specialty, ...treats, name, hospital, area].map((k) => k.toLowerCase()))];
    const data: Record<string, unknown> = {
      clinicId: linkedTo,
      name,
      specialty,
      hospital,
      area,
      fee,
      feeFollowUp,
      followUpDays,
      days,
      slots,
      capacity,
      degrees,
      experience,
      about,
      bio,
      treats,
      keywords,
      photo,
      staffUid: uid,
      updatedAt: Timestamp.now(),
    };
    if (phone !== undefined) {
      data.phone = phone;
    } else if (typeof was.phone === "string") {
      data.phone = was.phone;
    } else if (typeof staff.phone === "string") {
      data.phone = staff.phone;
    }
    if (cover) data.cover = cover;
    if (!existing.exists) Object.assign(data, { rating: 0, reviews: 0, createdAt: Timestamp.now() });
    await ref.set(data, { merge: true });
    const staffUpdates: Record<string, unknown> = { doctorId, profileDone: true, profileUpdatedAt: Timestamp.now() };
    if (phone !== undefined) staffUpdates.phone = phone;
    await store.collection("staff").doc(uid).update(staffUpdates);
    return { ok: true, doctorId };
  },
  { maxBody: 20_000 },
);
