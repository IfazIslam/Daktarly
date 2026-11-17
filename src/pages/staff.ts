import { doc, getDoc } from "firebase/firestore";
import { displayName, getSession, isStaff } from "../auth";
import { db } from "../firebase";
import { ApplyError, saveDoctorProfile } from "../applications";
import type { DoctorProfileForm } from "../applications";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { avatar } from "../components/doctorCard";
import { places, slotLabels } from "../doctorsData";

// The home of an approved doctor or hospital admin.
// Doctors: first a short set of steps (photo, details, where and when) that publishes their page to patients,
// then a panel with their profile and placeholders for patients and reviews (built next).
// Hospitals: still a placeholder.

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const STEPS = ["Photo", "About you", "Where and when", "Review"];

interface Saved extends DoctorProfileForm {
  id: string;
  rating: number;
  reviews: number;
}

export const renderStaff = (): string => {
  const s = getSession();
  if (!s || !isStaff(s)) return `<div class="wrap"><header class="doc-hero"><h1>Admin panel</h1><p class="lead">Please log in with your admin username.</p></header></div>`;
  const hospital = s.role === "hospital_admin";
  if (!hospital) {
    return `
<div class="wrap">
  <header class="doc-hero">
    <h1>Doctor admin panel</h1>
    <p class="lead">Welcome, ${esc(displayName(s))}.</p>
  </header>
  <div class="adm-box" id="stf-root"><section class="adm-card"><p class="adm-note">Loading your panel…</p></section></div>
</div>`;
  }
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>Hospital admin panel</h1>
    <p class="lead">Welcome, ${esc(displayName(s))}. Your application was approved and your account is ready.</p>
  </header>
  <div class="adm-box">
    <section class="adm-card">
      <h2>Your account</h2>
      <dl class="adm-list">
        <div class="adm-row"><dt>Account type</dt><dd>Hospital or clinic admin</dd></div>
        <div class="adm-row"><dt>Contact person</dt><dd>${esc(displayName(s))}</dd></div>
        <div class="adm-row"><dt>Email on file</dt><dd>${esc(s.email)}</dd></div>
      </dl>
    </section>
    <section class="adm-card">
      <h2>Doctors at your hospital</h2>
      <p class="adm-note">The list of doctors registered to your hospital is being built and will appear here.</p>
    </section>
  </div>
</div>`;
};

// ---------- Small helpers for the doctor's form ----------

const field = (label: string, name: string, value: string | number, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><input id="stf-${name}" name="${name}" type="text" value="${esc(String(value))}" ${extra} /></div>`;

const area = (label: string, name: string, value: string, rows = 3, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><textarea id="stf-${name}" name="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea></div>`;

const checks = (name: string, items: { value: string; label: string }[], chosen: string[]): string =>
  `<div class="stf-checks">${items
    .map((i) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(i.value)}"${chosen.includes(i.value) ? " checked" : ""} /><span>${esc(i.label)}</span></label>`)
    .join("")}</div>`;

const blank = (name: string): DoctorProfileForm => ({
  name,
  specialty: "",
  degrees: "",
  experience: 0,
  about: "",
  bio: "",
  treats: [],
  hospital: "",
  area: "",
  fee: 0,
  days: [],
  slots: [],
  capacity: 20,
  photo: "",
});

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);

const fromDoc = (id: string, d: Record<string, unknown>): Saved => ({
  id,
  name: str(d.name),
  specialty: str(d.specialty),
  degrees: str(d.degrees),
  experience: num(d.experience),
  about: str(d.about),
  bio: str(d.bio),
  treats: strs(d.treats),
  hospital: str(d.hospital),
  area: str(d.area),
  fee: num(d.fee),
  days: nums(d.days),
  slots: strs(d.slots),
  capacity: num(d.capacity) || 20,
  photo: str(d.photo),
  rating: num(d.rating),
  reviews: num(d.reviews),
});

const dayList = (days: number[]): string => (days.length ? [...days].sort().map((d) => DAYS[d]?.slice(0, 3)).join(", ") : "-");
const slotList = (slots: string[]): string => (slots.length ? slots.map((s) => slotLabels[s] ?? s).join(", ") : "-");

// ---------- The page ----------

export const initStaff = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#stf-root");
  const session = getSession();
  if (!root || !session || session.role !== "doctor_admin" || !db) return () => undefined;
  const store = db;
  let alive = true;

  const load = async (): Promise<{ done: boolean; profile: Saved | null }> => {
    const staff = await getDoc(doc(store, "staff", session.uid));
    const data = staff.exists() ? staff.data() : {};
    const doctorId = str(data.doctorId);
    if (!doctorId || data.profileDone !== true) return { done: false, profile: null };
    const snap = await getDoc(doc(store, "doctors", doctorId)).catch(() => null);
    return snap?.exists() ? { done: true, profile: fromDoc(doctorId, snap.data()) } : { done: false, profile: null };
  };

  // ----- The dashboard -----
  const showDashboard = (p: Saved, banner = ""): void => {
    const rated = p.reviews > 0;
    root.innerHTML = `
    ${banner ? `<p class="auth-msg is-ok" role="status">${esc(banner)}</p>` : ""}
    <section class="adm-card">
      <h2>Your public profile <em>Live for patients</em></h2>
      <div class="stf-me">
        <div class="avatar avatar--lg">${p.photo ? photoImg(p.photo, { w: 144, h: 144, alt: p.name }) : avatar}</div>
        <dl class="adm-list">
          <div class="adm-row"><dt>Name</dt><dd>${esc(p.name)}</dd></div>
          <div class="adm-row"><dt>Specialty</dt><dd>${esc(p.specialty)}</dd></div>
          <div class="adm-row"><dt>Degrees</dt><dd>${esc(p.degrees)}</dd></div>
          <div class="adm-row"><dt>Experience</dt><dd>${p.experience} ${p.experience === 1 ? "year" : "years"}</dd></div>
          <div class="adm-row"><dt>Hospital or chamber</dt><dd>${esc(p.hospital)}, ${esc(p.area)}</dd></div>
          <div class="adm-row"><dt>Fee</dt><dd>৳${p.fee.toLocaleString("en")}</dd></div>
          <div class="adm-row"><dt>Days</dt><dd>${esc(dayList(p.days))}</dd></div>
          <div class="adm-row"><dt>Sessions</dt><dd>${esc(slotList(p.slots))} · up to ${p.capacity} patients each</dd></div>
        </dl>
      </div>
      <div class="stf-actions">
        <button class="btn btn--solid btn--plain" type="button" id="stf-edit"><span class="btn-inner"><span class="btn-text">Edit profile</span></span></button>
        <a class="link-btn" href="#/doctor/${esc(p.id)}">See how patients see you</a>
      </div>
    </section>
    <section class="adm-card">
      <h2>Patients and reviews</h2>
      <div class="stf-stats">
        <div class="stf-stat"><b>-</b><span>Applied</span></div>
        <div class="stf-stat"><b>-</b><span>Checked in</span></div>
        <div class="stf-stat"><b>-</b><span>Rejected</span></div>
        <div class="stf-stat"><b>${rated ? p.rating.toFixed(1) : "New"}</b><span>${rated ? `${p.reviews} ${p.reviews === 1 ? "review" : "reviews"}` : "No reviews yet"}</span></div>
      </div>
      <p class="adm-note">Your patient list, check in and check out, and your own view of today's patients are being built. The numbers above will update by themselves once they are ready.</p>
    </section>
    <section class="adm-card">
      <h2>Your account</h2>
      <dl class="adm-list">
        <div class="adm-row"><dt>Account type</dt><dd>Doctor admin</dd></div>
        <div class="adm-row"><dt>Email on file</dt><dd>${esc(session.email)}</dd></div>
      </dl>
    </section>`;
    root.querySelector("#stf-edit")?.addEventListener("click", () => showWizard(p));
    window.scrollTo({ top: 0 });
  };

  // ----- The steps -----
  const showWizard = (existing: Saved | null): void => {
    const p: DoctorProfileForm = existing ?? blank(displayName(session));
    let step = 0;
    let blob: Blob | null = null; // a new photo chosen in this visit, uploaded when the profile is saved
    let preview = p.photo; // what the photo box shows
    let noPhoto = !p.photo;

    root.innerHTML = `
    <section class="adm-card">
      <h2>${existing ? "Edit your profile" : "Set up your profile"}</h2>
      <p class="adm-note" id="stf-intro">${existing ? "Change anything below and save. Patients see the new details at once." : "A few short steps. When you save, patients will be able to find and book you."}</p>
      <ol class="stf-steps" id="stf-steps">${STEPS.map((s, i) => `<li><span>${i + 1}</span>${esc(s)}</li>`).join("")}</ol>
      <form class="stf-form" id="stf-form" novalidate>
        <div data-step="0">
          <h3 class="sub">Your photo (optional)</h3>
          <p class="adm-note">A photo helps patients trust and recognise you, but it is completely optional. Some doctors prefer not to show a photo, and that is fine: your profile will show a neutral picture instead.</p>
          <div class="stf-photo">
            <div class="avatar avatar--lg" id="stf-avatar"></div>
            <div class="stf-photo-actions">
              <button class="link-btn" type="button" id="stf-pick">Choose a photo</button>
              <label class="check"><input type="checkbox" id="stf-nophoto" /><span>I would rather not add a photo</span></label>
            </div>
            <input id="stf-file" type="file" accept="image/*" hidden />
          </div>
        </div>
        <div data-step="1" hidden>
          <h3 class="sub">About you</h3>
          <div class="apply-grid">
            ${field("Full name", "name", p.name, 'autocomplete="name"')}
            ${field("Specialty", "specialty", p.specialty, 'placeholder="for example Cardiology"')}
            ${field("Degrees", "degrees", p.degrees, 'placeholder="for example MBBS, FCPS (Medicine)"')}
            ${field("Years of experience", "experience", p.experience || "", 'inputmode="numeric"')}
          </div>
          ${area("Short description (one or two lines patients see on your card)", "about", p.about, 2, 'maxlength="240"')}
          ${area("In your own words (optional)", "bio", p.bio, 5, 'maxlength="1500"')}
          ${field("What you treat (separate with commas)", "treats", p.treats.join(", "), 'placeholder="for example Chest pain, Blood pressure, Palpitations"')}
        </div>
        <div data-step="2" hidden>
          <h3 class="sub">Where and when you see patients</h3>
          <div class="apply-grid">
            ${field("Hospital or chamber", "hospital", p.hospital)}
            <div class="field">
              <label class="field-label" for="stf-area">Area</label>
              <select id="stf-area" name="area"><option value="">Choose an area</option>${places.map((a) => `<option${a === p.area ? " selected" : ""}>${esc(a)}</option>`).join("")}</select>
            </div>
            ${field("Consultation fee (৳)", "fee", p.fee || "", 'inputmode="numeric"')}
            ${field("Patients per session", "capacity", p.capacity, 'inputmode="numeric"')}
          </div>
          <p class="field-label">Days you see patients</p>
          ${checks("days", DAYS.map((d, i) => ({ value: String(i), label: d })), p.days.map(String))}
          <p class="field-label">Sessions</p>
          ${checks("slots", SLOT_KEYS.map((s) => ({ value: s, label: slotLabels[s] ?? s })), p.slots)}
        </div>
        <div data-step="3" hidden>
          <h3 class="sub">Review</h3>
          <dl class="adm-list" id="stf-review"></dl>
          <p class="adm-note">Saving publishes this profile for patients. You can edit it any time from your panel.</p>
        </div>
        <p class="auth-msg" id="stf-msg" role="alert"></p>
        <div class="stf-actions">
          <button class="link-btn" type="button" id="stf-back" hidden>Back</button>
          <button class="btn btn--solid btn--plain" type="submit" id="stf-next"><span class="btn-inner"><span class="btn-text">Next</span></span></button>
          ${existing ? `<button class="link-btn" type="button" id="stf-cancel">Cancel</button>` : ""}
        </div>
      </form>
    </section>`;

    const form = root.querySelector<HTMLFormElement>("#stf-form")!;
    const msg = root.querySelector<HTMLElement>("#stf-msg")!;
    const next = root.querySelector<HTMLButtonElement>("#stf-next")!;
    const nextText = next.querySelector<HTMLElement>(".btn-text")!;
    const back = root.querySelector<HTMLElement>("#stf-back")!;
    const avatarBox = root.querySelector<HTMLElement>("#stf-avatar")!;
    const file = root.querySelector<HTMLInputElement>("#stf-file")!;
    const pick = root.querySelector<HTMLButtonElement>("#stf-pick")!;
    const noPhotoBox = root.querySelector<HTMLInputElement>("#stf-nophoto")!;
    const say = (t: string, ok = false): void => {
      msg.textContent = t;
      msg.classList.toggle("is-ok", ok);
    };
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
    const many = (n: string): string[] => Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${n}"]:checked`)).map((i) => i.value);

    const paintPhoto = (): void => {
      avatarBox.innerHTML = preview && !noPhoto ? (blob ? `<img src="${esc(preview)}" alt="Your photo" />` : photoImg(preview, { w: 144, h: 144, alt: "Your photo" })) : avatar;
      noPhotoBox.checked = noPhoto;
      pick.textContent = preview && !noPhoto ? "Change photo" : "Choose a photo";
    };
    paintPhoto();
    pick.addEventListener("click", () => file.click());
    noPhotoBox.addEventListener("change", () => {
      noPhoto = noPhotoBox.checked;
      paintPhoto();
    });
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const prepared = await prepareSquare(f);
        blob = prepared.blob;
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
        preview = URL.createObjectURL(prepared.blob);
        noPhoto = false;
        say("");
        paintPhoto();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not use that picture.");
      }
    });

    const read = (): DoctorProfileForm => ({
      name: val("name"),
      specialty: val("specialty"),
      degrees: val("degrees"),
      experience: Number(val("experience") || 0),
      about: val("about"),
      bio: val("bio"),
      treats: val("treats").split(",").map((t) => t.trim()).filter(Boolean),
      hospital: val("hospital"),
      area: val("area"),
      fee: Number(val("fee") || 0),
      days: many("days").map(Number),
      slots: many("slots"),
      capacity: Number(val("capacity") || 0),
      photo: noPhoto ? "" : blob ? "" : p.photo,
    });

    // The first problem on a step, or "" when it is fine.
    const problem = (n: number): string => {
      const d = read();
      if (n === 1) {
        if (!d.name) return "Please enter your name.";
        if (!d.specialty) return "Please enter your specialty.";
        if (!d.degrees) return "Please enter your degrees.";
        if (!Number.isInteger(d.experience) || d.experience < 0 || d.experience > 70) return "Please enter your years of experience as a number.";
        if (!d.about) return "Please write a short description for your card.";
      }
      if (n === 2) {
        if (!d.hospital) return "Please enter the hospital or chamber where you see patients.";
        if (!d.area) return "Please choose your area.";
        if (!Number.isInteger(d.fee) || d.fee < 0) return "Please enter your consultation fee as a number.";
        if (!Number.isInteger(d.capacity) || d.capacity < 1 || d.capacity > 100) return "Patients per session must be between 1 and 100.";
        if (!d.days.length) return "Please choose at least one day.";
        if (!d.slots.length) return "Please choose at least one session.";
      }
      return "";
    };

    const paintReview = (): void => {
      const d = read();
      const shown = noPhoto ? "No photo" : blob || p.photo ? "Added" : "No photo yet";
      root.querySelector("#stf-review")!.innerHTML = [
        ["Photo", shown],
        ["Name", d.name],
        ["Specialty", d.specialty],
        ["Degrees", d.degrees],
        ["Experience", `${d.experience} years`],
        ["Hospital or chamber", `${d.hospital}, ${d.area}`],
        ["Fee", `৳${d.fee.toLocaleString("en")}`],
        ["Days", dayList(d.days)],
        ["Sessions", `${slotList(d.slots)} · up to ${d.capacity} patients each`],
      ]
        .map(([k, v]) => `<div class="adm-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
        .join("");
    };

    const show = (n: number): void => {
      step = n;
      form.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => (el.hidden = Number(el.dataset.step) !== n));
      root.querySelectorAll<HTMLElement>("#stf-steps li").forEach((li, i) => {
        li.classList.toggle("is-now", i === n);
        li.classList.toggle("is-done", i < n);
      });
      back.hidden = n === 0;
      nextText.textContent = n === STEPS.length - 1 ? (existing ? "Save changes" : "Save and go live") : "Next";
      if (n === STEPS.length - 1) paintReview();
      say("");
    };
    show(0);
    back.addEventListener("click", () => show(Math.max(0, step - 1)));
    root.querySelector("#stf-cancel")?.addEventListener("click", () => existing && showDashboard(existing));

    let busy = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const bad = problem(step);
      if (bad) return say(bad);
      if (step < STEPS.length - 1) return show(step + 1);
      // Last step: check everything again, upload the photo if there is a new one, then save.
      for (const n of [1, 2]) {
        const again = problem(n);
        if (again) {
          show(n);
          return say(again);
        }
      }
      busy = true;
      next.disabled = true;
      try {
        const data = read();
        if (!noPhoto && blob) {
          nextText.textContent = "Uploading photo…";
          data.photo = (await uploadImage(blob)).url;
        }
        nextText.textContent = "Saving…";
        await saveDoctorProfile(data);
        const fresh = await load();
        if (!alive) return;
        if (fresh.profile) showDashboard(fresh.profile, "Your profile is saved and live. Patients can now find and book you.");
        else showDashboard({ ...data, id: "", rating: 0, reviews: 0 }, "Your profile is saved.");
      } catch (err) {
        say(err instanceof UploadNetworkError ? "The photo could not be uploaded. Check your connection and try again." : err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
        nextText.textContent = "Save and go live";
      } finally {
        busy = false;
        next.disabled = false;
      }
    });
    window.scrollTo({ top: 0 });
  };

  void load()
    .then(({ done, profile }) => {
      if (!alive) return;
      if (done && profile) showDashboard(profile);
      else showWizard(null);
    })
    .catch(() => {
      if (alive) root.innerHTML = `<section class="adm-card"><p class="adm-note">We could not load your panel. Please refresh the page.</p></section>`;
    });

  return () => {
    alive = false;
  };
};
