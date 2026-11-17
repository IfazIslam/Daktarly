import { doc, getDoc } from "firebase/firestore";
import { displayName, getSession, isStaff } from "../auth";
import { db } from "../firebase";
import { ApplyError, fetchDayPatients, saveDoctorProfile, setVisit } from "../applications";
import type { DayPatient, DoctorProfileForm, Visit } from "../applications";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { initCombo } from "../components/combo";
import { avatar } from "../components/doctorCard";
import { places, slotLabels } from "../doctorsData";

// The home of an approved doctor or hospital admin.
// Doctors have two pages, shown as separate bars like the rest of the site:
//   #/staff          Home: today's patients, who is in session, check in and check out
//   #/staff/profile  Admin panel: the public profile and the account
// Until the profile is saved, a doctor is taken through four short steps (photo, details, where and when, review).

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const STEPS = ["Photo", "About you", "Where and when", "Review"];

interface Saved extends DoctorProfileForm {
  id: string;
  rating: number;
  reviews: number;
}

let justPublished = false; // show a one-time message on Home right after the first save

export const renderStaff = (): string => {
  const s = getSession();
  if (!s || !isStaff(s)) return `<div class="wrap"><header class="doc-hero"><h1>Admin panel</h1><p class="lead">Please log in with your admin username.</p></header></div>`;
  if (s.role === "hospital_admin") {
    return `
<div class="wrap">
  <header class="doc-hero">
    <h1>Hospital admin panel</h1>
    <p class="lead">Welcome, ${esc(displayName(s))}. Your application was approved and your account is ready.</p>
  </header>
  <section class="svc svc--last">
    <div class="svc-row">
      <div class="svc-head"><h2>Doctors at your hospital</h2></div>
      <div class="svc-body"><p>The list of doctors registered to your hospital is being built and will appear here.</p></div>
    </div>
  </section>
</div>`;
  }
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1 id="stf-title">Home</h1>
    <p class="lead" id="stf-lead">Welcome, ${esc(displayName(s))}.</p>
    <nav class="chips stf-nav" id="stf-nav" aria-label="Doctor panel" hidden></nav>
  </header>
  <div id="stf-root"><p class="dr-empty">Loading your panel…</p></div>
</div>`;
};

// ---------- Small helpers ----------

const field = (label: string, name: string, value: string | number, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><input id="stf-${name}" name="${name}" type="text" value="${esc(String(value))}" ${extra} /></div>`;

const area = (label: string, name: string, value: string, rows = 3, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><textarea id="stf-${name}" name="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea></div>`;

const checks = (name: string, items: { value: string; label: string }[], chosen: string[]): string =>
  `<div class="stf-checks">${items
    .map((i) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(i.value)}"${chosen.includes(i.value) ? " checked" : ""} /><span>${esc(i.label)}</span></label>`)
    .join("")}</div>`;

// One bar of the page: the heading on the left, the content on the right (the same layout as the other pages).
const bar = (title: string, note: string, body: string, attrs = "", last = false): string => `
<section class="svc${last ? " svc--last" : ""}" ${attrs}>
  <div class="svc-row">
    <div class="svc-head"><h2>${esc(title)}</h2>${note ? `<p class="doc-note">${note}</p>` : ""}</div>
    <div class="svc-body">${body}</div>
  </div>
</section>`;

const facts = (rows: [string, string][]): string => `<ul class="dd-facts">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><strong>${esc(v)}</strong></li>`).join("")}</ul>`;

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

const todayISO = (): string => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

const visitText: Record<Visit, string> = {
  waiting: "Waiting",
  "checked-in": "Checked in",
  "in-session": "In session",
  done: "Seen",
  "no-show": "Did not come",
};

// What the doctor (or the assistant) can press for a patient in each state.
const actionsFor = (v: Visit): { to: Visit; label: string }[] => {
  switch (v) {
    case "waiting":
      return [{ to: "checked-in", label: "Check in" }, { to: "no-show", label: "Did not come" }];
    case "checked-in":
      return [{ to: "in-session", label: "Start session" }, { to: "waiting", label: "Undo" }];
    case "in-session":
      return [{ to: "done", label: "Finish" }, { to: "checked-in", label: "Back to waiting room" }];
    default:
      return [{ to: "waiting", label: "Undo" }];
  }
};

// ---------- The page ----------

export const initStaff = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#stf-root");
  const session = getSession();
  if (!root || !session || session.role !== "doctor_admin" || !db) return () => undefined;
  const store = db;
  const title = document.querySelector<HTMLElement>("#stf-title")!;
  const lead = document.querySelector<HTMLElement>("#stf-lead")!;
  const nav = document.querySelector<HTMLElement>("#stf-nav")!;
  const view = location.hash.split("?")[0].split("/")[2] === "profile" ? "profile" : "home";
  let alive = true;
  let timer = 0;

  const heading = (t: string, l: string): void => {
    title.textContent = t;
    lead.textContent = l;
  };

  const showNav = (doctorId: string): void => {
    nav.hidden = false;
    nav.innerHTML = `
      <a class="chip${view === "home" ? " is-here" : ""}" href="#/staff">Home</a>
      <a class="chip${view === "profile" ? " is-here" : ""}" href="#/staff/profile">Admin panel</a>
      <a class="chip" href="#/doctor/${esc(doctorId)}">Patient view</a>`;
  };

  const load = async (): Promise<{ profile: Saved | null; username: string }> => {
    const staff = await getDoc(doc(store, "staff", session.uid));
    const data = staff.exists() ? staff.data() : {};
    const username = str(data.username);
    const doctorId = str(data.doctorId);
    if (!doctorId || data.profileDone !== true) return { profile: null, username };
    const snap = await getDoc(doc(store, "doctors", doctorId)).catch(() => null);
    return { profile: snap?.exists() ? fromDoc(doctorId, snap.data()) : null, username };
  };

  // ----- Home: today's patients -----
  const showHome = (p: Saved): void => {
    heading("Home", `Welcome, ${displayName(session)}. Today's patients and your session.`);
    showNav(p.id);
    const banner = justPublished ? `<p class="auth-msg is-ok" role="status">Your profile is live. Patients can now find and book you.</p>` : "";
    justPublished = false;
    root.innerHTML = `
    ${banner}
    <dl class="dash-stats stf-stats4" id="stf-counts"></dl>
    <div id="stf-day"><p class="dr-empty">Loading today's patients…</p></div>`;

    const paint = (list: DayPatient[]): void => {
      const count = (v: Visit): number => list.filter((x) => x.visit === v).length;
      root.querySelector("#stf-counts")!.innerHTML = `
        <div><dt>Booked today</dt><dd>${list.length}</dd></div>
        <div><dt>Checked in</dt><dd>${count("checked-in")}</dd></div>
        <div><dt>In session</dt><dd>${count("in-session")}</dd></div>
        <div><dt>Seen</dt><dd>${count("done")}</dd></div>`;

      const now = list.filter((x) => x.visit === "in-session");
      const row = (x: DayPatient): string => `
        <li>
          <div><strong>Token ${x.token} · ${esc(x.name)}</strong><span>${esc(slotLabels[x.session] ?? x.session)} · ${visitText[x.visit]}</span></div>
          <div class="stf-acts">${actionsFor(x.visit).map((a) => `<button class="link-btn" type="button" data-id="${esc(x.id)}" data-visit="${a.to}">${esc(a.label)}</button>`).join("")}</div>
        </li>`;

      root.querySelector("#stf-day")!.innerHTML =
        bar(
          "In session now",
          "",
          now.length ? `<ul class="dash-list">${now.map(row).join("")}</ul>` : `<p class="dr-empty">No patient is in session right now.</p>`,
        ) +
        bar(
          "Today's queue",
          new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
          `${list.length ? `<ul class="dash-list">${list.filter((x) => x.visit !== "in-session").map(row).join("")}</ul>` : `<p class="dr-empty">No patients have booked for today yet.</p>`}
           <div class="svc-actions"><button class="link-btn" type="button" id="stf-refresh">Refresh</button></div>
           <p class="doc-note">Check in, start and finish are for you or your assistant. The list updates itself every half minute.</p>`,
          "",
          true,
        );
    };

    const refresh = async (quiet = false): Promise<void> => {
      try {
        const list = await fetchDayPatients(todayISO());
        if (alive) paint(list);
      } catch (e) {
        if (alive && !quiet) root.querySelector("#stf-day")!.innerHTML = `<p class="auth-msg" role="alert">${esc(e instanceof Error ? e.message : "Could not load today's patients.")}</p>`;
      }
    };

    root.addEventListener("click", async (e) => {
      const target = e.target as HTMLElement;
      if (target.id === "stf-refresh") return void refresh();
      const btn = target.closest<HTMLButtonElement>("button[data-visit]");
      if (!btn) return;
      btn.disabled = true;
      try {
        await setVisit(btn.dataset.id!, btn.dataset.visit as Visit);
        await refresh(true);
      } catch (err) {
        btn.disabled = false;
        window.alert(err instanceof Error ? err.message : "Could not update this patient.");
      }
    });

    void refresh();
    timer = window.setInterval(() => void refresh(true), 30000);
  };

  // ----- Admin panel: profile and account -----
  // `existing` is null the first time (the four steps); otherwise everything is on one page to edit.
  const showProfile = (existing: Saved | null, username: string): void => {
    const setup = existing === null;
    const p: DoctorProfileForm = existing ?? blank(displayName(session));
    let step = 0;
    let blob: Blob | null = null; // a new photo chosen in this visit, uploaded when the profile is saved
    let preview = p.photo;
    let noPhoto = !p.photo;

    if (setup) {
      heading("Set up your profile", "A few short steps. When you save, patients will be able to find and book you.");
      nav.hidden = true;
    } else {
      heading("Admin panel", "Your public profile and your account. Changes show to patients as soon as you save.");
      showNav(existing.id);
    }

    const stepsBar = setup
      ? `<ol class="stf-steps" id="stf-steps">${STEPS.map((s, i) => `<li><span>${i + 1}</span>${esc(s)}</li>`).join("")}</ol>`
      : "";

    root.innerHTML = `
    ${stepsBar}
    <form class="stf-form" id="stf-form" novalidate>
      ${bar(
        "Your photo",
        "Optional. Some doctors prefer not to show a photo, and that is completely fine: your profile will show a neutral picture instead.",
        `<div class="stf-photo">
           <div class="avatar avatar--lg" id="stf-avatar"></div>
           <div class="stf-photo-actions">
             <button class="link-btn" type="button" id="stf-pick">Choose a photo</button>
             <label class="check"><input type="checkbox" id="stf-nophoto" /><span>I would rather not add a photo</span></label>
           </div>
           <input id="stf-file" type="file" accept="image/*" hidden />
         </div>`,
        'data-step="0"',
      )}
      ${bar(
        "About you",
        "What patients read on your page.",
        `<div class="apply-grid">
           ${field("Full name", "name", p.name, 'autocomplete="name"')}
           ${field("Specialty", "specialty", p.specialty, 'placeholder="for example Cardiology"')}
           ${field("Degrees", "degrees", p.degrees, 'placeholder="for example MBBS, FCPS (Medicine)"')}
           ${field("Years of experience", "experience", p.experience || "", 'inputmode="numeric"')}
         </div>
         ${area("Short description (shown on your card)", "about", p.about, 2, 'maxlength="240"')}
         ${area("In your own words (optional)", "bio", p.bio, 5, 'maxlength="1500"')}
         ${field("What you treat (separate with commas)", "treats", p.treats.join(", "), 'placeholder="for example Chest pain, Blood pressure"')}`,
        'data-step="1"',
      )}
      ${bar(
        "Where and when",
        "Where you see patients and your sessions.",
        `<div class="apply-grid">
           ${field("Hospital or chamber", "hospital", p.hospital)}
           <div class="field combo combo--select" data-combo="stf-area">
             <label class="field-label" for="stf-area">Area</label>
             <input id="stf-area" name="area" type="text" readonly autocomplete="off" value="${esc(p.area)}" placeholder="Select your area" role="combobox" aria-expanded="false" aria-controls="list-stf-area" />
             <ul class="combo-list" id="list-stf-area" role="listbox"></ul>
           </div>
           ${field("Consultation fee (৳)", "fee", p.fee || "", 'inputmode="numeric"')}
           ${field("Patients per session", "capacity", p.capacity, 'inputmode="numeric"')}
         </div>
         <p class="field-label">Days you see patients</p>
         ${checks("days", DAYS.map((d, i) => ({ value: String(i), label: d })), p.days.map(String))}
         <p class="field-label">Sessions</p>
         ${checks("slots", SLOT_KEYS.map((s) => ({ value: s, label: slotLabels[s] ?? s })), p.slots)}`,
        'data-step="2"',
      )}
      ${setup ? bar("Review", "Saving publishes this profile for patients. You can edit it any time from the Admin panel.", `<div id="stf-review"></div>`, 'data-step="3" hidden') : ""}
      <div class="svc svc--last"><div class="svc-row svc-row--stack">
        <p class="auth-msg" id="stf-msg" role="alert"></p>
        <div class="svc-actions">
          <button class="link-btn" type="button" id="stf-back" hidden>Back</button>
          <button class="btn btn--solid btn--plain" type="submit" id="stf-next"><span class="btn-inner"><span class="btn-text">${setup ? "Next" : "Save changes"}</span></span></button>
        </div>
      </div></div>
    </form>
    ${setup ? "" : bar("Your account", "", facts([["Account type", "Doctor admin"], ["Login username", username || "-"], ["Email on file", session.email]]), "", true)}`;

    const form = root.querySelector<HTMLFormElement>("#stf-form")!;
    const msg = root.querySelector<HTMLElement>("#stf-msg")!;
    const next = root.querySelector<HTMLButtonElement>("#stf-next")!;
    const nextText = next.querySelector<HTMLElement>(".btn-text")!;
    const back = root.querySelector<HTMLElement>("#stf-back")!;
    const avatarBox = root.querySelector<HTMLElement>("#stf-avatar")!;
    const file = root.querySelector<HTMLInputElement>("#stf-file")!;
    const pick = root.querySelector<HTMLButtonElement>("#stf-pick")!;
    const noPhotoBox = root.querySelector<HTMLInputElement>("#stf-nophoto")!;
    initCombo(form.querySelector<HTMLElement>("[data-combo]")!, places, { readonly: true });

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
      photo: noPhoto || blob ? "" : p.photo,
    });

    // The first problem on a step (0 to 2), or "" when it is fine.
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
      root.querySelector("#stf-review")!.innerHTML = facts([
        ["Photo", noPhoto ? "No photo" : blob || p.photo ? "Added" : "No photo yet"],
        ["Name", d.name],
        ["Specialty", d.specialty],
        ["Degrees", d.degrees],
        ["Experience", `${d.experience} years`],
        ["Hospital or chamber", `${d.hospital}, ${d.area}`],
        ["Fee", `৳${d.fee.toLocaleString("en")}`],
        ["Days", dayList(d.days)],
        ["Sessions", `${slotList(d.slots)} · up to ${d.capacity} patients each`],
      ]);
    };

    const show = (n: number): void => {
      step = n;
      form.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => (el.hidden = Number(el.dataset.step) !== n));
      root.querySelectorAll<HTMLElement>("#stf-steps li").forEach((li, i) => {
        li.classList.toggle("is-now", i === n);
        li.classList.toggle("is-done", i < n);
      });
      back.hidden = n === 0;
      nextText.textContent = n === STEPS.length - 1 ? "Save and go live" : "Next";
      if (n === STEPS.length - 1) paintReview();
      say("");
    };
    if (setup) {
      show(0);
      back.addEventListener("click", () => show(Math.max(0, step - 1)));
    }

    let busy = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      if (setup) {
        const bad = problem(step);
        if (bad) return say(bad);
        if (step < STEPS.length - 1) return show(step + 1);
      }
      for (const n of [1, 2]) {
        const again = problem(n);
        if (again) {
          if (setup) show(n);
          return say(again);
        }
      }
      busy = true;
      next.disabled = true;
      const label = nextText.textContent ?? "Save";
      try {
        const data = read();
        if (!noPhoto && blob) {
          nextText.textContent = "Uploading photo…";
          data.photo = (await uploadImage(blob)).url;
        }
        nextText.textContent = "Saving…";
        await saveDoctorProfile(data);
        if (!alive) return;
        if (setup) {
          justPublished = true;
          location.hash = "#/staff";
          return;
        }
        blob = null;
        say("Saved. Patients see the new details now.", true);
        const fresh = await load();
        if (alive && fresh.profile) showProfile(fresh.profile, fresh.username);
      } catch (err) {
        say(err instanceof UploadNetworkError ? "The photo could not be uploaded. Check your connection and try again." : err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
      } finally {
        busy = false;
        next.disabled = false;
        nextText.textContent = label;
      }
    });
    window.scrollTo({ top: 0 });
  };

  void load()
    .then(({ profile, username }) => {
      if (!alive) return;
      if (!profile) return showProfile(null, username); // first time: the steps
      if (view === "profile") showProfile(profile, username);
      else showHome(profile);
    })
    .catch(() => {
      if (alive) root.innerHTML = `<p class="auth-msg" role="alert">We could not load your panel. Please refresh the page.</p>`;
    });

  return () => {
    alive = false;
    window.clearInterval(timer);
  };
};
