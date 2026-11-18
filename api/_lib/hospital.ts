import { Timestamp } from "firebase-admin/firestore";
import { db, getDeps } from "./deps.js";
import { requireHospital } from "./admin.js";
import { HttpError } from "./http.js";

// Everything a hospital or clinic admin can do, behind POST /api/staff/profile with a `scope`:
//   hospital-load           ->  { clinic, doctors, defaultName, defaultPhone }
//   hospital-save           ->  saves the hospital's own public page          { clinicId }
//   hospital-doctor-save    ->  adds a doctor (no id) or edits one (id)       { doctorId }
//   hospital-doctor-remove  ->  removes one of the hospital's own doctors     { id }
// Everything is tied to the signed-in hospital's login, never to an id sent by the browser: a hospital can only
// change its own page and the doctors it added itself. (It lives inside the profile route so the project stays
// within Vercel's free limit of 12 functions.)

const SLOTS = ["morning", "afternoon", "evening"];
const MAX_DOCTORS = 200;
const DOC_ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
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
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "doctor";

const rand = (): string => Math.random().toString(36).slice(2, 7).padEnd(5, "x");

// A picture is optional; if there is one it must be a picture in this site's own Cloudinary account.
const photoOf = (v: unknown): string => {
  const photo = typeof v === "string" ? v.trim() : "";
  const cloud = process.env.VITE_CLOUDINARY_CLOUD_NAME;
  if (photo && (photo.length > 500 || !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[^\s"'<>]+$/.test(photo) || (cloud && !photo.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`)))) {
    throw bad("That picture could not be accepted. Please choose it again.");
  }
  return photo;
};

export const hospitalAction = async (body: Record<string, unknown>, authorization: unknown): Promise<Record<string, unknown>> => {
  const { uid, staff } = await requireHospital(authorization);
  const hour = Math.floor(Date.now() / 3_600_000);
  await getDeps().limit(`hospitalpanel-${uid}-${hour}`, 200, "Too many changes. Please try again later.");
  const store = db();
  const scope = String(body.scope);
  const clinicId = typeof staff.clinicId === "string" ? staff.clinicId : "";

  const myClinic = async (): Promise<Record<string, unknown> | null> => {
    if (!clinicId) return null;
    const snap = await store.collection("clinics").doc(clinicId).get();
    return snap.exists ? (snap.data() as Record<string, unknown>) : null;
  };

  if (scope === "hospital-load") {
    const clinic = await myClinic();
    const docs = await store.collection("doctors").where("addedBy", "==", uid).get();
    const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    return {
      ok: true,
      defaultName: typeof staff.name === "string" ? staff.name : "",
      defaultPhone: typeof staff.phone === "string" ? staff.phone : "",
      clinic: clinic
        ? {
            id: clinicId,
            name: text(clinic.name, 120),
            kind: clinic.kind === "Clinic" ? "Clinic" : "Hospital",
            area: text(clinic.area, 60),
            address: text(clinic.address, 200),
            phone: text(clinic.phone, 40),
            hours: arr(clinic.hours),
            about: typeof clinic.about === "string" ? clinic.about : "",
            services: arr(clinic.services),
            treatments: arr(clinic.treatments),
            advancements: arr(clinic.advancements),
            limitations: arr(clinic.limitations),
            photo: typeof clinic.photo === "string" ? clinic.photo : "",
          }
        : null,
      doctors: docs.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: text(x.name, 120),
            specialty: text(x.specialty, 80),
            degrees: text(x.degrees, 200),
            experience: typeof x.experience === "number" ? x.experience : 0,
            about: typeof x.about === "string" ? x.about : "",
            bio: typeof x.bio === "string" ? x.bio : "",
            treats: arr(x.treats),
            fee: typeof x.fee === "number" ? x.fee : 0,
            feeFollowUp: typeof x.feeFollowUp === "number" ? x.feeFollowUp : 0,
            followUpDays: typeof x.followUpDays === "number" ? x.followUpDays : 15,
            days: Array.isArray(x.days) ? x.days.filter((n): n is number => typeof n === "number") : [],
            slots: arr(x.slots),
            capacity: typeof x.capacity === "number" ? x.capacity : 20,
            photo: typeof x.photo === "string" ? x.photo : "",
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "en")),
    };
  }

  if (scope === "hospital-save") {
    const name = text(body.name, 120);
    const area = text(body.area, 60);
    const address = text(body.address, 200);
    const phone = text(body.phone, 40);
    if (!name) throw bad("Please enter the name of your hospital or clinic.");
    if (!area) throw bad("Please choose your area.");
    if (!address) throw bad("Please enter your address.");
    if (!phone) throw bad("Please enter a phone number patients can call.");
    const id = clinicId || `${slug(name)}-${rand()}`;
    const ref = store.collection("clinics").doc(id);
    const existing = await ref.get();
    const data: Record<string, unknown> = {
      name,
      kind: body.kind === "Clinic" ? "Clinic" : "Hospital",
      area,
      address,
      phone,
      hours: list(body.hours, 80, 8),
      about: typeof body.about === "string" ? body.about.replace(/\r/g, "").trim().slice(0, 1500) : "",
      services: list(body.services, 80, 24),
      treatments: list(body.treatments, 80, 24),
      advancements: list(body.advancements, 80, 24),
      limitations: list(body.limitations, 120, 12),
      photo: photoOf(body.photo),
      staffUid: uid,
      updatedAt: Timestamp.now(),
    };
    if (!existing.exists) data.createdAt = Timestamp.now();
    await ref.set(data, { merge: true });
    await store.collection("staff").doc(uid).update({ clinicId: id, profileDone: true, profileUpdatedAt: Timestamp.now() });
    // Doctors added by this hospital show the hospital's current name and area.
    const mine = await store.collection("doctors").where("addedBy", "==", uid).get();
    const batch = store.batch();
    mine.docs.forEach((d) => batch.update(d.ref, { hospital: name, area, clinicId: id }));
    if (!mine.empty) await batch.commit();
    return { ok: true, clinicId: id };
  }

  const clinic = await myClinic();
  if (!clinic) throw bad("Please set up your hospital page first, then add doctors.");

  if (scope === "hospital-doctor-remove") {
    const id = text(body.id, 80);
    const ref = store.collection("doctors").doc(DOC_ID.test(id) ? id : "-");
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.addedBy !== uid) throw new HttpError("That doctor was not found.", 404);
    await ref.delete();
    return { ok: true };
  }

  if (scope === "hospital-doctor-save") {
    const name = text(body.name, 120);
    const specialty = text(body.specialty, 80);
    const degrees = text(body.degrees, 200);
    if (!name) throw bad("Please enter the doctor's name.");
    if (!specialty) throw bad("Please enter the doctor's specialty.");
    if (!degrees) throw bad("Please enter the doctor's degrees, for example MBBS, FCPS.");
    const experience = whole(body.experience, 0, 70, "the years of experience");
    const fee = whole(body.fee, 0, 100000, "the consultation fee");
    const capacity = whole(body.capacity ?? 20, 1, 100, "the number of patients per session");
    const feeFollowUp = whole(body.feeFollowUp ?? 0, 0, 100000, "the follow-up fee");
    const followUpDays = whole(body.followUpDays ?? 15, 1, 90, "the follow-up period in days");
    const days = [...new Set(Array.isArray(body.days) ? body.days.map(Number) : [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (!days.length) throw bad("Please choose at least one day the doctor sees patients.");
    const slots = SLOTS.filter((s) => Array.isArray(body.slots) && body.slots.includes(s));
    if (!slots.length) throw bad("Please choose at least one session: morning, afternoon or evening.");
    const about = text(body.about, 240);
    const bio = typeof body.bio === "string" ? body.bio.replace(/\r/g, "").trim().slice(0, 1500) : "";
    const treats = list(body.treats, 40, 12);
    const photo = photoOf(body.photo);
    const hospital = text(clinic.name, 120);
    const area = text(clinic.area, 60);

    const given = text(body.id, 80);
    let id = given;
    if (given) {
      const snap = await store.collection("doctors").doc(DOC_ID.test(given) ? given : "-").get();
      if (!snap.exists || snap.data()?.addedBy !== uid) throw new HttpError("That doctor was not found.", 404);
    } else {
      const count = (await store.collection("doctors").where("addedBy", "==", uid).get()).size;
      if (count >= MAX_DOCTORS) throw bad("You have reached the limit of doctors for one hospital.");
      do id = `${slug(name)}-${rand()}`;
      while ((await store.collection("doctors").doc(id).get()).exists);
    }

    const keywords = [...new Set([specialty, ...treats, name, hospital, area].map((k) => k.toLowerCase()))];
    const data: Record<string, unknown> = {
      clinicId,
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
      addedBy: uid,
      updatedAt: Timestamp.now(),
    };
    if (!given) Object.assign(data, { rating: 0, reviews: 0, treated: 0, createdAt: Timestamp.now() });
    await store.collection("doctors").doc(id).set(data, { merge: true });
    return { ok: true, doctorId: id };
  }

  throw bad("That request could not be read.");
};
