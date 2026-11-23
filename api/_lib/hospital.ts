import { Timestamp } from "firebase-admin/firestore";
import { db, getDeps } from "./deps.js";
import { requireHospital } from "./admin.js";
import { HttpError } from "./http.js";
import { inviteId, sendInvite, unlinkDoctor } from "./doctorLink.js";
import { inOrder, toRow } from "./queue.js";

// Everything a hospital or clinic admin can do, behind POST /api/staff/profile with a `scope`:
//   hospital-load           ->  { clinic, doctors, defaultName, defaultPhone }
//   hospital-save           ->  saves the hospital's own public page          { clinicId }
//   hospital-doctor-save    ->  adds a doctor (no id) or edits one (id)       { doctorId }
//   hospital-doctor-remove  ->  removes a doctor: one the hospital added (deleted), or one who joined by
//                               invitation (taken off the list; the doctor's own page stays)   { id }
//   hospital-find           ->  searches the doctors already on Daktarly      { q }  ->  { doctors }
//   hospital-invite         ->  invites one of them and emails them           { doctorId }
//   hospital-invite-cancel  ->  takes an invitation back                      { doctorId }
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

export const hospitalAction = async (body: Record<string, unknown>, authorization: unknown, site = ""): Promise<Record<string, unknown>> => {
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
    // The doctors this hospital added itself, and the ones who joined it by invitation.
    const [added, joined, waiting, staffSnap, appSnap] = await Promise.all([
      store.collection("doctors").where("addedBy", "==", uid).get(),
      clinicId ? store.collection("doctors").where("clinicId", "==", clinicId).get() : Promise.resolve(null),
      clinicId ? store.collection("invites").where("clinicId", "==", clinicId).where("status", "==", "pending").get() : Promise.resolve(null),
      store.collection("staff").get(),
      store.collection("applications").get(),
    ]);

    const staffPhoneMap = new Map<string, string>();
    const docIdToStaffPhoneMap = new Map<string, string>();
    const staffNameToPhoneMap = new Map<string, string>();

    staffSnap.docs.forEach((s) => {
      const p = typeof s.data().phone === "string" ? s.data().phone.trim() : "";
      if (p) {
        staffPhoneMap.set(s.id, p);
        const docId = typeof s.data().doctorId === "string" ? s.data().doctorId.trim() : "";
        if (docId) docIdToStaffPhoneMap.set(docId, p);
        const sName = typeof s.data().name === "string" ? s.data().name.trim().toLowerCase() : "";
        if (sName) staffNameToPhoneMap.set(sName, p);
      }
    });

    const appStaffPhoneMap = new Map<string, string>();
    const appNameToPhoneMap = new Map<string, string>();
    appSnap.docs.forEach((a) => {
      const p = typeof a.data().phone === "string" ? a.data().phone.trim() : "";
      if (p) {
        const staffUid = typeof a.data().staffUid === "string" ? a.data().staffUid.trim() : "";
        if (staffUid) appStaffPhoneMap.set(staffUid, p);
        const aName = typeof a.data().name === "string" ? a.data().name.trim().toLowerCase() : "";
        if (aName) appNameToPhoneMap.set(aName, p);
      }
    });

    const seen = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    added.docs.forEach((d) => seen.set(d.id, d));
    joined?.docs.filter((d) => typeof d.data().staffUid === "string" && d.data().staffUid).forEach((d) => seen.set(d.id, d));
    const docs = { docs: [...seen.values()] };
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
            cover: typeof clinic.cover === "string" ? clinic.cover : "",
          }
        : null,
      doctors: docs.docs
        .map((d) => {
          const x = d.data();
          const staffUid = typeof x.staffUid === "string" ? x.staffUid.trim() : "";
          const rawDocPhone = typeof x.phone === "string" ? x.phone.trim() : "";
          const dName = typeof x.name === "string" ? x.name.trim().toLowerCase() : "";

          const realPhone =
            rawDocPhone ||
            (staffUid ? staffPhoneMap.get(staffUid) : "") ||
            docIdToStaffPhoneMap.get(d.id) ||
            (staffUid ? appStaffPhoneMap.get(staffUid) : "") ||
            (dName ? staffNameToPhoneMap.get(dName) : "") ||
            (dName ? appNameToPhoneMap.get(dName) : "") ||
            "";

          if (realPhone && (!x.phone || x.phone !== realPhone)) {
            d.ref.update({ phone: realPhone }).catch(() => undefined);
          }

          return {
            id: d.id,
            name: text(x.name, 120),
            phone: realPhone,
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
            rating: typeof x.rating === "number" ? x.rating : 0,
            reviews: typeof x.reviews === "number" ? x.reviews : 0,
            linked: x.addedBy !== uid, // joined by invitation: the doctor keeps control of their own profile
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "en")),
      invites: (waiting?.docs ?? [])
        .map((i) => ({ doctorId: text(i.data().doctorId, 80), doctorName: text(i.data().doctorName, 120), createdAt: i.data().createdAt?.toMillis?.() ?? 0 }))
        .sort((a, b) => b.createdAt - a.createdAt),
    };
  }

  if (scope === "hospital-patients") {
    if (!clinicId) return { ok: true, rows: [] };
    const snap = await store.collection("appointments").where("clinicId", "==", clinicId).limit(3000).get();
    const rows = snap.docs
      .filter((d) => d.data().status !== "cancelled")
      .map((d) => {
        const x = d.data();
        const baseRow = toRow(d.id, x);
        return {
          ...baseRow,
          doctorId: typeof x.doctorId === "string" ? x.doctorId : "",
          doctorName: typeof x.doctorName === "string" ? x.doctorName : "",
          specialty: typeof x.specialty === "string" ? x.specialty : "",
          clinicId: typeof x.clinicId === "string" ? x.clinicId : "",
          patientPhone: typeof x.patientPhone === "string" ? x.patientPhone : (typeof x.phone === "string" ? x.phone : ""),
        };
      })
      .sort((a, b) => (a.date === b.date ? inOrder(a, b) : a.date < b.date ? 1 : -1));
    return { ok: true, rows };
  }

  if (scope === "hospital-cover-save") {
    const coverUrl = photoOf(body.cover);
    if (!clinicId) throw bad("Hospital record not found.");
    await store.collection("clinics").doc(clinicId).set({ cover: coverUrl, updatedAt: Timestamp.now() }, { merge: true });
    return { ok: true, cover: coverUrl };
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
      cover: photoOf(body.cover),
      staffUid: uid,
      updatedAt: Timestamp.now(),
    };
    if (!existing.exists) data.createdAt = Timestamp.now();
    await ref.set(data, { merge: true });
    await store.collection("staff").doc(uid).update({ clinicId: id, profileDone: true, profileUpdatedAt: Timestamp.now() });
    // Doctors added by this hospital show the hospital's current name and area.
    const mine = await store.collection("doctors").where("addedBy", "==", uid).get();
    const joined = await store.collection("doctors").where("clinicId", "==", id).get();
    const all = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    mine.docs.forEach((d) => all.set(d.id, d));
    joined.docs.filter((d) => d.data().staffUid).forEach((d) => all.set(d.id, d)); // doctors who joined by invitation show the new name too
    const batch = store.batch();
    all.forEach((d) => batch.update(d.ref, { hospital: name, area, clinicId: id }));
    if (all.size) await batch.commit();
    return { ok: true, clinicId: id };
  }

  const clinic = await myClinic();
  if (!clinic) throw bad("Please set up your hospital page first, then add doctors.");

  if (scope === "hospital-doctor-remove") {
    const id = text(body.id, 80);
    const ref = store.collection("doctors").doc(DOC_ID.test(id) ? id : "-");
    const snap = await ref.get();
    const mine = snap.exists && snap.data()?.addedBy === uid;
    const joined = snap.exists && !mine && snap.data()?.clinicId === clinicId && Boolean(snap.data()?.staffUid);
    if (!mine && !joined) throw new HttpError("That doctor was not found.", 404);
    if (mine) await ref.delete();
    else await unlinkDoctor(ref); // a doctor who joined by invitation keeps their own page; they just leave this hospital
    return { ok: true };
  }

  if (scope === "hospital-find") {
    const q = text(body.q, 60).toLowerCase();
    if (q.length < 2) return { ok: true, doctors: [] };
    // Only doctors who registered themselves (they have their own login) can be invited.
    const all = await store.collection("doctors").where("staffUid", ">", "").limit(500).get();
    const waiting = new Set((await store.collection("invites").where("clinicId", "==", clinicId).where("status", "==", "pending").get()).docs.map((i) => String(i.data().doctorId)));
    return {
      ok: true,
      doctors: all.docs
        .filter((d) => d.data().clinicId !== clinicId)
        .filter((d) => [d.data().name, d.data().specialty, d.data().degrees, d.data().hospital].some((v) => typeof v === "string" && v.toLowerCase().includes(q)))
        .slice(0, 20)
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: text(x.name, 120),
            specialty: text(x.specialty, 80),
            degrees: text(x.degrees, 200),
            experience: typeof x.experience === "number" ? x.experience : 0,
            hospital: text(x.hospital, 120),
            area: text(x.area, 60),
            about: text(x.about, 240),
            photo: typeof x.photo === "string" ? x.photo : "",
            invited: waiting.has(d.id),
          };
        }),
    };
  }

  if (scope === "hospital-invite") {
    await getDeps().limit(`hospitalinvite-${uid}-${hour}`, 30, "You have sent many invitations. Please try again in an hour.");
    const doctorId = text(body.doctorId, 80);
    const doctorSnap = await store.collection("doctors").doc(DOC_ID.test(doctorId) ? doctorId : "-").get();
    const d = doctorSnap.data();
    if (!doctorSnap.exists || !d || typeof d.staffUid !== "string" || !d.staffUid) throw new HttpError("That doctor was not found.", 404);
    if (d.clinicId === clinicId) throw bad("This doctor is already on your list.");
    const doctorStaff = (await store.collection("staff").doc(d.staffUid).get()).data();
    const email = typeof doctorStaff?.email === "string" ? doctorStaff.email : "";
    if (!email) throw bad("We have no email address for this doctor, so we cannot invite them.");

    const ref = store.collection("invites").doc(inviteId(clinicId, doctorId));
    // One open invitation at a time per doctor and hospital.
    await store.runTransaction(async (tx) => {
      const old = await tx.get(ref);
      if (old.exists && old.data()?.status === "pending") throw new HttpError("You already invited this doctor. Waiting for their answer.", 409);
      tx.set(ref, {
        clinicId,
        clinicName: text(clinic.name, 120),
        kind: clinic.kind === "Clinic" ? "Clinic" : "Hospital",
        area: text(clinic.area, 60),
        hospitalUid: uid,
        doctorId,
        doctorUid: d.staffUid,
        doctorName: text(d.name, 120),
        status: "pending",
        createdAt: Timestamp.now(),
      });
    });
    try {
      await sendInvite(email, text(d.name, 120), text(clinic.name, 120), text(clinic.area, 60), `${site}/#/staff`);
    } catch (e) {
      await ref.delete().catch(() => undefined); // no email went out, so there is nothing to wait for
      throw e;
    }
    return { ok: true };
  }

  if (scope === "hospital-invite-cancel") {
    const doctorId = text(body.doctorId, 80);
    const ref = store.collection("invites").doc(inviteId(clinicId, DOC_ID.test(doctorId) ? doctorId : "-"));
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.hospitalUid !== uid || snap.data()?.status !== "pending") throw new HttpError("That invitation was not found.", 404);
    await ref.update({ status: "cancelled", decidedAt: Timestamp.now() });
    return { ok: true };
  }

  if (scope === "hospital-doctor-save") {
    const name = text(body.name, 120);
    const phone = typeof body.phone === "string" ? text(body.phone, 30) : undefined;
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
    if (phone !== undefined) data.phone = phone;
    if (!given) Object.assign(data, { rating: 0, reviews: 0, treated: 0, createdAt: Timestamp.now() });
    await store.collection("doctors").doc(id).set(data, { merge: true });
    return { ok: true, doctorId: id };
  }

  throw bad("That request could not be read.");
};
