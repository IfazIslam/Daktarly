import { ApplyError, hospitalDoctorRemove, hospitalDoctorSave, hospitalFindDoctors, hospitalInvite, hospitalInviteCancel, hospitalLoad, hospitalSave } from "../applications";
import type { DoctorProfileForm, FoundDoctor, HospitalDoctor, HospitalForm, SentInvite } from "../applications";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { avatar } from "../components/doctorCard";
import { places, slotLabels } from "../doctorsData";
import { loadClinicSummaries } from "../reviews";
import { openCropper } from "../components/cropper";

// The hospital or clinic admin's panel (#/staff). Plain text and lines, no boxes.
//   Hospital page   read-only public profile preview and rating
//   Doctors         all listed doctors grouped by specialty/treatment
//   Find doctors    live search and invite doctors already on Daktarly
// Doctors added here get a public page, appear under this hospital and in Our Doctors, and can be booked.

const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const CATALOG_KEY = "daktarly.catalog.v1";

// Preserve hospital search while opening a doctor profile and returning with Back.
let restoreFindSearch = false;
let restoredFindQuery = "";

export const renderHospital = (_name: string): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1 id="hsp-title">Hospital space</h1>
    <p class="lead" id="hsp-lead">Hospital workspace</p>
    <nav class="hsp-nav" id="hsp-nav" hidden></nav>
  </header>
  <div id="hsp-root"><p class="dr-empty">Loading your panel…</p></div>
</div>`;

const field = (label: string, name: string, value: string | number, extra = ""): string =>
  `<div class="field"><label class="field-label" for="hsp-${name}">${esc(label)}</label><input id="hsp-${name}" name="${name}" type="text" value="${esc(value)}" ${extra} /></div>`;

const textarea = (label: string, name: string, value: string, rows = 3, extra = ""): string =>
  `<div class="field"><label class="field-label" for="hsp-${name}">${esc(label)}</label><textarea id="hsp-${name}" name="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea></div>`;

const checks = (name: string, items: { value: string; label: string }[], chosen: (string | number)[]): string =>
  `<div class="stf-checks">${items
    .map((i) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(i.value)}"${chosen.map(String).includes(i.value) ? " checked" : ""} /><span>${esc(i.label)}</span></label>`)
    .join("")}</div>`;

const bar = (title: string, note: string, body: string, last = false): string => `
<section class="svc${last ? " svc--last" : ""}">
  <div class="svc-row">
    <div class="svc-head"><h2>${esc(title)}</h2>${note ? `<p class="doc-note">${esc(note)}</p>` : ""}</div>
    <div class="svc-body">${body}</div>
  </div>
</section>`;

const lines = (v: string): string[] => v.split(/\n/).map((x) => x.trim()).filter(Boolean);

const blankDoctor = (): HospitalDoctor => ({
  id: "", name: "", specialty: "", degrees: "", experience: 0, about: "", bio: "", treats: [], hospital: "", area: "",
  fee: 0, feeFollowUp: 0, followUpDays: 15, days: [], slots: [], capacity: 20, photo: "",
});

export const initHospital = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#hsp-root");
  const nav = document.querySelector<HTMLElement>("#hsp-nav");
  const title = document.querySelector<HTMLElement>("#hsp-title");
  const lead = document.querySelector<HTMLElement>("#hsp-lead");
  if (!root || !nav || !title || !lead) return () => undefined;
  let alive = true;
  let clinic: (HospitalForm & { id: string }) | null = null;
  let doctors: HospitalDoctor[] = [];
  let invites: SentInvite[] = [];
  let defaults = { name: "", phone: "" };
  let notice = "";
  let clinicRating = { average: 0, count: 0 };

  const fresh = (): void => {
    try {
      localStorage.removeItem(CATALOG_KEY); // so the public lists show the change straight away
    } catch {
      /* storage unavailable */
    }
  };

  const heading = (t: string, l: string): void => {
    title.textContent = t;
    lead.textContent = l;
  };

  const showNav = (here: "doctors" | "find" | "hospital" | "none"): void => {
    nav.hidden = here === "none";
    nav.innerHTML = `<button class="nav-pill${here === "hospital" ? " is-here" : ""}" type="button" data-go="hospital">Hospital space</button><button class="nav-pill${here === "doctors" ? " is-here" : ""}" type="button" data-go="doctors">Doctors</button><button class="nav-pill${here === "find" ? " is-here" : ""}" type="button" data-go="find">Find doctors</button>`;
    nav.querySelectorAll<HTMLElement>("[data-go]").forEach((b) =>
      b.addEventListener("click", () => {
        notice = "";
        if (b.dataset.go === "doctors") showDoctors();
        else if (b.dataset.go === "find") showFind();
        else showHospitalPreview();
      }),
    );
  };

  const load = async (): Promise<void> => {
    const r = await hospitalLoad();
    if (!alive) return;
    clinic = r.clinic;
    doctors = r.doctors;
    invites = r.invites ?? [];
    defaults = { name: r.defaultName, phone: r.defaultPhone };
    // Hospital accounts are identified by the organisation, not the owner's personal name.
    if (clinic?.name) {
      const accountLabel = document.querySelector<HTMLElement>(".account-btn span");
      const accountWho = document.querySelector<HTMLElement>(".account-who");
      if (accountLabel) accountLabel.textContent = clinic.name;
      if (accountWho) accountWho.textContent = `Signed in as ${clinic.name}`;
    }
  };

  // ---------- Doctors ----------

  const showDoctors = (): void => {
    if (!clinic) return showHospitalEditor();
    heading("Doctors", `The doctors of ${clinic.name}. Each one appears on your hospital page and in Our Doctors.`);
    showNav("doctors");
    const row = (d: HospitalDoctor): string => `
<li class="al-row">
  <span class="al-pic">${d.photo ? photoImg(d.photo, { w: 96, h: 96, alt: "" }) : avatar}</span>
  <div class="al-text"><strong>${esc(d.name)}</strong><span>${esc([d.specialty, d.degrees].filter(Boolean).join(" · "))}${d.linked ? " · Joined by invitation" : ""}</span></div>
  <div class="al-actions">${d.linked ? "" : `<button class="nav-pill" type="button" data-edit="${esc(d.id)}">Edit</button>`}<button class="nav-pill" type="button" data-remove="${esc(d.id)}">Remove</button></div>
</li>`;
    root.innerHTML = `
      ${notice ? `<p class="auth-msg is-ok" role="status">${esc(notice)}</p>` : ""}
      <p class="hsp-add"><button class="btn btn--solid btn--plain" type="button" data-add><span class="btn-inner"><span class="btn-text">Add a doctor</span></span></button></p>
      <p class="auth-msg" id="hsp-msg" role="alert"></p>
      ${doctors.length ? (() => {
        const groups = new Map<string, HospitalDoctor[]>();
        for (const d of doctors) {
          const cats = [...new Set([d.specialty, ...d.treats].map((x) => x.trim()).filter(Boolean))];
          for (const category of (cats.length ? cats : ["Other doctors"])) groups.set(category, [...(groups.get(category) ?? []), d]);
        }
        return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, list]) => `<section class="hsp-category"><h2>${esc(category)}</h2><ul class="al-list">${list.map(row).join("")}</ul></section>`).join("");
      })() : `<p class="dr-empty">You have no doctors yet. Press Find doctors to invite doctors who are already on Daktarly, or Add a doctor to create one yourself.</p>`}
      ${invites.length ? `<p class="doc-note">${invites.length} invitation${invites.length === 1 ? "" : "s"} waiting for a doctor's answer. See Find doctors.</p>` : ""}`;
    notice = "";
    root.querySelector("[data-add]")!.addEventListener("click", () => showDoctorForm(null));
    root.querySelectorAll<HTMLElement>("[data-edit]").forEach((b) => b.addEventListener("click", () => showDoctorForm(doctors.find((d) => d.id === b.dataset.edit) ?? null)));
    root.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((b) =>
      b.addEventListener("click", async () => {
        const d = doctors.find((x) => x.id === b.dataset.remove);
        if (!d) return;
        const ask = d.linked
          ? `Remove ${d.name} from your hospital? They stay on Daktarly with their own profile, but are no longer listed under your hospital.`
          : `Remove ${d.name} from your hospital? Their page is deleted and patients can no longer book them.`;
        if (!window.confirm(ask)) return;
        b.disabled = true;
        try {
          await hospitalDoctorRemove(d.id);
          fresh();
          await load();
          notice = `${d.name} was removed.`;
          if (alive) showDoctors();
        } catch (e) {
          b.disabled = false;
          root.querySelector<HTMLElement>("#hsp-msg")!.textContent = e instanceof ApplyError ? e.message : "It could not be removed. Please try again.";
        }
      }),
    );
  };

  // ---------- Find doctors already on Daktarly, and invite them ----------

  const showFind = (): void => {
    if (!clinic) return showHospitalEditor();
    heading("Find doctors", "Search doctors who are already on Daktarly. When you invite one, they get an email and decide for themselves.");
    showNav("find");
    const waitingRow = (i: SentInvite): string => `
<li class="al-row">
  <div class="al-text"><strong>${esc(i.doctorName)}</strong><span>Invitation sent. Waiting for the doctor's answer.</span></div>
  <div class="al-actions"><button class="nav-pill" type="button" data-cancel="${esc(i.doctorId)}">Cancel</button></div>
</li>`;
    root.innerHTML = `
      ${notice ? `<p class="auth-msg is-ok" role="status">${esc(notice)}</p>` : ""}
      <p class="hsp-add"><button class="btn btn--solid btn--plain" type="button" id="hsp-open-search"><span class="btn-inner"><span class="btn-text">Search doctors</span></span></button></p>
      <p class="auth-msg" id="hsp-msg" role="alert"></p>
      <div id="hsp-results"></div>
      ${invites.length ? `<h2 class="hsp-sub">Waiting for an answer</h2><ul class="al-list">${invites.map(waitingRow).join("")}</ul>` : ""}`;
    notice = "";
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const out = root.querySelector<HTMLElement>("#hsp-results")!;
    let input: HTMLInputElement | null = null;
    const say = (t: string): void => void (msg.textContent = t);
    let found: FoundDoctor[] = [];

    const card = (d: FoundDoctor): string => `
<li class="al-row">
  <span class="al-pic">${d.photo ? photoImg(d.photo, { w: 96, h: 96, alt: "" }) : avatar}</span>
  <div class="al-text"><strong>${esc(d.name)}</strong><span>${esc([d.specialty, d.degrees, d.experience ? `${d.experience} years` : ""].filter(Boolean).join(" · "))}</span><span>${esc([d.hospital, d.area].filter(Boolean).join(", "))}</span></div>
  <div class="al-actions">
    <a class="nav-pill" href="#/doctor/${esc(d.id)}">View profile</a>
    <button class="nav-pill" type="button" data-invite="${esc(d.id)}"${d.invited ? " disabled" : ""}>${d.invited ? "Invited" : "Invite"}</button>
  </div>
</li>`;
    const paint = (): void => {
      out.innerHTML = found.length ? `<ul class="al-list">${found.map(card).join("")}</ul>` : "";
    };

    let request = 0;
    const searchLive = async (): Promise<void> => {
      if (!input) return;
      const q = input.value.trim();
      const ticket = ++request;
      if (q.length < 2) { found = []; out.innerHTML = ""; say(q ? "Type at least two letters to search." : ""); return; }
      say("");
      out.innerHTML = `<p class="dr-empty">Searching…</p>`;
      try {
        const result = await hospitalFindDoctors(q);
        if (!alive || ticket !== request) return;
        found = result;
        if (!found.length) out.innerHTML = `<p class="dr-empty">No doctor matched. Doctors must have joined Daktarly and saved their profile first.</p>`;
        else paint();
      } catch (err) {
        if (ticket !== request) return;
        out.innerHTML = "";
        say(err instanceof ApplyError ? err.message : "The search did not work. Please try again.");
      }
    };
    const openSearch = (): void => {
      if (root.querySelector(".hsp-search-overlay")) return;
      const overlay = document.createElement("div");
      overlay.className = "hsp-search-overlay";
      overlay.innerHTML = `<div class="hsp-search-dialog" role="dialog" aria-modal="true" aria-label="Doctor search"><button class="hsp-search-close" type="button" aria-label="Close search">×</button><h2>Find a doctor</h2><p>Enter a doctor's name, specialty or degree. Results update as you type.</p><div class="field"><label class="field-label" for="hsp-q">Doctor's name, specialty or degree</label><input id="hsp-q" type="text" autocomplete="off" placeholder="For example, Rahman or Cardiology" /></div><div class="hsp-search-results"></div></div>`;
      document.body.append(overlay);
      const searchInput = overlay.querySelector<HTMLInputElement>("#hsp-q")!;
      input = searchInput;
      const results = overlay.querySelector<HTMLElement>(".hsp-search-results")!;
      results.append(out); // keep the real result nodes so Invite and profile links keep their handlers
      const close = (): void => { root.querySelector("#hsp-results")?.append(out); overlay.remove(); };
      let debounce = 0;
      searchInput.addEventListener("input", () => {
        window.clearTimeout(debounce);
        debounce = window.setTimeout(() => void searchLive(), 220);
      });
      results.addEventListener("click", (event) => { if ((event.target as HTMLElement).closest('a[href^="#/doctor/"]')) { restoredFindQuery = searchInput.value; restoreFindSearch = true; close(); } });
      overlay.querySelector(".hsp-search-close")!.addEventListener("click", close);
      overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
      searchInput.focus();
    };
    root.querySelector<HTMLButtonElement>("#hsp-open-search")!.addEventListener("click", openSearch);
    if (restoreFindSearch) {
      const query = restoredFindQuery;
      restoreFindSearch = false;
      openSearch();
      const searchInput = document.querySelector<HTMLInputElement>(".hsp-search-overlay #hsp-q");
      if (searchInput) {
        input = searchInput;
        searchInput.value = query;
        if (query.trim()) void searchLive();
      }
    }

    out.addEventListener("click", async (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-invite]");
      if (!b || b.disabled) return;
      const d = found.find((x) => x.id === b.dataset.invite);
      if (!d) return;
      if (!window.confirm(`Invite ${d.name}? They will get an email and appear on your list only if they approve.`)) return;
      b.disabled = true;
      say("");
      try {
        await hospitalInvite(d.id);
        await load();
        notice = `Invitation sent to ${d.name}. They will appear on your list once they approve.`;
        document.querySelector(".hsp-search-overlay")?.remove();
        if (alive) showFind();
      } catch (err) {
        b.disabled = false;
        say(err instanceof ApplyError ? err.message : "The invitation could not be sent. Please try again.");
      }
    });

    root.querySelectorAll<HTMLButtonElement>("[data-cancel]").forEach((b) =>
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await hospitalInviteCancel(b.dataset.cancel!);
          await load();
          notice = "The invitation was cancelled.";
          if (alive) showFind();
        } catch (err) {
          b.disabled = false;
          say(err instanceof ApplyError ? err.message : "It could not be cancelled. Please try again.");
        }
      }),
    );
  };

  const showDoctorForm = (d: HospitalDoctor | null): void => {
    const p = d ?? blankDoctor();
    const editing = Boolean(d);
    heading(editing ? "Edit doctor" : "Add a doctor", "These details are what patients see on the doctor's page.");
    showNav("none");
    let blob: Blob | null = null;
    let preview = p.photo;
    root.innerHTML = `
    <form class="stf-form" id="hsp-form" novalidate>
      ${bar(
        "Photo",
        "Optional. Without a photo, a neutral picture is shown.",
        `<div class="stf-photo">
           <div class="avatar avatar--lg" id="hsp-avatar"></div>
           <div class="stf-photo-actions">
             <button class="nav-pill" type="button" id="hsp-pick">Choose a photo</button>
             <button class="nav-pill" type="button" id="hsp-nophoto" hidden>Remove photo</button>
           </div>
           <input id="hsp-file" type="file" accept="image/*" hidden />
         </div>`,
      )}
      ${bar(
        "About the doctor",
        "What patients read on the doctor's page.",
        `<div class="apply-grid">
           ${field("Full name", "name", p.name, 'autocomplete="off"')}
           ${field("Specialty", "specialty", p.specialty, 'placeholder="for example Cardiology"')}
           ${field("Degrees", "degrees", p.degrees, 'placeholder="for example MBBS, FCPS (Medicine)"')}
           <div class="field"><label class="field-label" for="hsp-experience">Years of experience</label><input id="hsp-experience" name="experience" type="number" min="0" max="70" step="1" value="${esc(p.experience || "")}" inputmode="numeric" /></div>
         </div>
         ${textarea("Short description (shown on the doctor's card)", "about", p.about, 2, 'maxlength="240"')}
         ${textarea("In the doctor's own words (optional)", "bio", p.bio, 5, 'maxlength="1500"')}
         ${field("What the doctor treats", "treats", p.treats.join(", "), 'placeholder="Separate with commas, for example Asthma, Allergies"')}`,
      )}
      ${bar(
        "Fees",
        "The fee is paid at the hospital.",
        `<div class="apply-grid">
           <div class="field"><label class="field-label" for="hsp-fee">Consultation fee (৳)</label><input id="hsp-fee" name="fee" type="number" min="0" max="100000" step="1" value="${esc(p.fee || "")}" inputmode="numeric" /></div>
           <div class="field"><label class="field-label" for="hsp-feeFollowUp">Follow-up fee (৳, optional)</label><input id="hsp-feeFollowUp" name="feeFollowUp" type="number" min="0" max="100000" step="1" value="${esc(p.feeFollowUp || "")}" inputmode="numeric" /></div>
           <div class="field"><label class="field-label" for="hsp-followUpDays">Follow-up period (days)</label><input id="hsp-followUpDays" name="followUpDays" type="number" min="1" max="90" step="1" value="${esc(p.followUpDays || 15)}" inputmode="numeric" /></div>
         </div>`,
      )}
      ${bar(
        "When the doctor sees patients",
        "Choose the days and sessions, and how many patients one session takes.",
        `<p class="field-label">Days</p>
         ${checks("days", DAYS.map((n, i) => ({ value: String(i), label: n })), p.days)}
         <p class="field-label">Sessions</p>
         ${checks("slots", SLOT_KEYS.map((k) => ({ value: k, label: slotLabels[k as keyof typeof slotLabels] ?? k })), p.slots)}
         <div class="apply-grid"><div class="field"><label class="field-label" for="hsp-capacity">Patients per session</label><input id="hsp-capacity" name="capacity" type="number" min="1" max="100" step="1" value="${esc(p.capacity || 20)}" inputmode="numeric" /></div></div>`,
        true,
      )}
      <p class="auth-msg" id="hsp-msg" role="alert"></p>
      <div class="svc-actions">
        <button class="btn btn--solid btn--plain" type="submit" id="hsp-save"><span class="btn-inner"><span class="btn-text">${editing ? "Save changes" : "Add doctor"}</span></span></button>
        <button class="nav-pill" type="button" id="hsp-cancel">Cancel</button>
      </div>
    </form>`;

    const form = root.querySelector<HTMLFormElement>("#hsp-form")!;
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const box = root.querySelector<HTMLElement>("#hsp-avatar")!;
    const pick = root.querySelector<HTMLButtonElement>("#hsp-pick")!;
    const none = root.querySelector<HTMLButtonElement>("#hsp-nophoto")!;
    const file = root.querySelector<HTMLInputElement>("#hsp-file")!;
    const say = (t: string): void => void (msg.textContent = t);
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
    const many = (n: string): string[] => Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${n}"]:checked`)).map((i) => i.value);

    const paint = (): void => {
      box.innerHTML = preview ? (blob ? `<img src="${esc(preview)}" alt="Doctor photo" />` : photoImg(preview, { w: 144, h: 144, alt: "Doctor photo" })) : avatar;
      pick.textContent = preview ? "Change photo" : "Choose a photo";
      none.hidden = !preview;
    };
    paint();
    pick.addEventListener("click", () => file.click());
    none.addEventListener("click", () => {
      blob = null;
      preview = "";
      paint();
    });
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const croppedUrl = await openCropper({
          file: f,
          aspectRatio: 1,
          title: "Crop Hospital Logo / Picture",
          shape: "rect",
        });
        if (!croppedUrl) return;
        const res = await fetch(croppedUrl);
        const croppedBlob = await res.blob();
        const croppedFile = new File([croppedBlob], "doctor.jpg", { type: "image/jpeg" });
        const prepared = await prepareSquare(croppedFile);
        blob = prepared.blob;
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
        preview = URL.createObjectURL(prepared.blob);
        say("");
        paint();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not use that picture.");
      }
    });
    root.querySelector("#hsp-cancel")!.addEventListener("click", () => showDoctors());

    let saving = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (saving) return;
      const data: DoctorProfileForm = {
        name: val("name"),
        specialty: val("specialty"),
        degrees: val("degrees"),
        experience: Number(val("experience") || 0),
        about: val("about"),
        bio: val("bio"),
        treats: val("treats").split(",").map((t) => t.trim()).filter(Boolean),
        hospital: clinic?.name ?? "",
        area: clinic?.area ?? "",
        fee: Number(val("fee") || 0),
        feeFollowUp: Number(val("feeFollowUp") || 0),
        followUpDays: Number(val("followUpDays") || 15),
        days: many("days").map(Number),
        slots: many("slots"),
        capacity: Number(val("capacity") || 20),
        photo: blob ? "" : preview,
      };
      saving = true;
      const button = root.querySelector<HTMLButtonElement>("#hsp-save")!;
      button.disabled = true;
      say("");
      try {
        if (blob) data.photo = (await uploadImage(blob)).url;
        await hospitalDoctorSave(data, p.id);
        fresh();
        await load();
        notice = editing ? "Saved. The doctor's page is updated." : `${data.name} was added. The doctor now appears on your hospital page and in Our Doctors.`;
        if (alive) showDoctors();
      } catch (err) {
        say(err instanceof UploadNetworkError ? "The photo could not be uploaded. Check your connection and try again." : err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
        button.disabled = false;
      } finally {
        saving = false;
      }
    });
    window.scrollTo({ top: 0 });
  };

  // ---------- Read-only hospital profile preview ----------

  const showHospitalPreview = (): void => {
    if (!clinic) return showHospitalEditor();
    heading(clinic.name, `${clinic.kind} · ${clinic.area || "Dhaka"}`);
    showNav("hospital");
    const top = [...doctors].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0) || a.name.localeCompare(b.name)).slice(0, 5);
    const doctorRow = (d: HospitalDoctor): string => `<li class="al-row"><span class="al-pic">${d.photo ? photoImg(d.photo, { w: 96, h: 96, alt: "" }) : avatar}</span><div class="al-text"><strong>${esc(d.name)}</strong><span>${esc([d.specialty, d.degrees].filter(Boolean).join(" · "))}</span><span>${d.rating ? `★ ${d.rating.toFixed(1)} · ${d.reviews ?? 0} reviews` : "No ratings yet"}</span></div><a class="nav-pill" href="#/doctor/${esc(d.id)}">View profile</a></li>`;
    root.innerHTML = `
      <section class="hsp-profile-hero">
        <div class="hsp-profile-photo">${clinic.photo ? photoImg(clinic.photo, { w: 720, h: 480, alt: `${clinic.name} building` }) : avatar}</div>
        <div class="hsp-profile-copy"><p class="cl-kind">${esc(clinic.kind)}</p><h2>${esc(clinic.name)}</h2><p>${esc([clinic.address, clinic.area].filter(Boolean).join(" · "))}</p><div class="hsp-rating"><strong>${clinicRating.count ? clinicRating.average.toFixed(1) : "New"}</strong><span>${clinicRating.count ? `${clinicRating.count} patient ${clinicRating.count === 1 ? "review" : "reviews"}` : "No patient ratings yet"}</span></div><button class="nav-pill" type="button" data-manage>Manage hospital profile</button></div>
      </section>
      <section class="hsp-preview-section"><h2>About the hospital</h2><p>${esc(clinic.about || "Hospital information has not been added yet.")}</p><div class="hsp-preview-facts">${clinic.phone ? `<p><strong>Phone</strong> ${esc(clinic.phone)}</p>` : ""}${clinic.hours.map((h) => `<p><strong>Hours</strong> ${esc(h)}</p>`).join("")}</div></section>
      ${clinic.services.length ? `<section class="hsp-preview-section"><h2>Services</h2><ul class="points">${clinic.services.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${clinic.treatments.length ? `<section class="hsp-preview-section"><h2>Treatments</h2><ul class="points">${clinic.treatments.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${clinic.advancements.length ? `<section class="hsp-preview-section"><h2>Equipment and strengths</h2><ul class="points">${clinic.advancements.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${clinic.limitations.length ? `<section class="hsp-preview-section"><h2>Things patients should know</h2><ul class="points">${clinic.limitations.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      <section class="hsp-preview-section"><div class="hsp-preview-heading"><div><h2>Top 5 doctors at ${esc(clinic.name)}</h2><p>Highly rated doctors listed by your hospital</p></div><button class="nav-pill" type="button" data-more>See all doctors</button></div>${top.length ? `<ul class="al-list">${top.map(doctorRow).join("")}</ul>` : `<p class="dr-empty">No doctors are listed yet. Add doctors to feature them here.</p>`}</section>
      ${doctors.length > 5 ? `<section class="hsp-preview-section"><h2>Other doctors</h2><ul class="al-list">${doctors.filter((d) => !top.some((t) => t.id === d.id)).map(doctorRow).join("")}</ul></section>` : ""}
      <section class="hsp-preview-section"><h2>More about our doctors</h2><p>Browse the complete list of doctors by specialty and treatment category in the Doctors space.</p><button class="nav-pill" type="button" data-more>Explore doctors</button></section>`;
    root.querySelectorAll<HTMLElement>("[data-manage]").forEach((b) => b.addEventListener("click", showHospitalEditor));
    root.querySelectorAll<HTMLElement>("[data-more]").forEach((b) => b.addEventListener("click", showDoctors));
    void loadClinicSummaries().then((ratings) => { if (!alive) return; clinicRating = ratings.get(clinic!.id) ?? { average: 0, count: 0 }; const rating = root.querySelector<HTMLElement>(".hsp-rating"); if (rating) rating.innerHTML = `<strong>${clinicRating.count ? clinicRating.average.toFixed(1) : "New"}</strong><span>${clinicRating.count ? `${clinicRating.count} patient ${clinicRating.count === 1 ? "review" : "reviews"}` : "No patient ratings yet"}</span>`; }).catch(() => undefined);
  };

  // ---------- The hospital's own editable admin panel ----------

  const showHospitalEditor = (): void => {
    const setup = !clinic;
    const c: HospitalForm = clinic ?? {
      name: defaults.name, kind: "Hospital", area: "", address: "", phone: defaults.phone, hours: [], about: "",
      services: [], treatments: [], advancements: [], limitations: [], photo: "",
    };
    heading(setup ? "Set up your hospital" : "Hospital admin panel", setup ? "Fill in your details first. Then you can add your doctors." : "Manage the public hospital profile and its details.");
    showNav(setup ? "none" : "hospital");
    let blob: Blob | null = null;
    let preview = c.photo;
    root.innerHTML = `
    ${notice ? `<p class="auth-msg is-ok" role="status">${esc(notice)}</p>` : ""}
    <form class="stf-form" id="hsp-form" novalidate>
      ${bar(
        "Picture",
        "Optional. A photo of the building.",
        `<div class="stf-photo">
           <div class="avatar avatar--lg" id="hsp-avatar"></div>
           <div class="stf-photo-actions">
             <button class="nav-pill" type="button" id="hsp-pick">Choose a picture</button>
             <button class="nav-pill" type="button" id="hsp-nophoto" hidden>Remove picture</button>
           </div>
           <input id="hsp-file" type="file" accept="image/*" hidden />
         </div>`,
      )}
      ${bar(
        "Details",
        "Patients use these to find and reach you.",
        `<div class="apply-grid">
           ${field("Name", "name", c.name)}
           <div class="field"><label class="field-label" for="hsp-kind">Type</label><select id="hsp-kind" name="kind"><option${c.kind === "Hospital" ? " selected" : ""}>Hospital</option><option${c.kind === "Clinic" ? " selected" : ""}>Clinic</option></select></div>
           <div class="field"><label class="field-label" for="hsp-area">Area</label><select id="hsp-area" name="area"><option value="">Select your area</option>${places.map((a) => `<option${a === c.area ? " selected" : ""}>${esc(a)}</option>`).join("")}</select></div>
           ${field("Phone", "phone", c.phone, 'autocomplete="tel"')}
         </div>
         ${field("Address", "address", c.address)}
         ${textarea("Opening hours (one line each, for example Saturday to Thursday: 9 am to 9 pm)", "hours", c.hours.join("\n"), 3)}
         ${textarea("About the hospital", "about", c.about, 5, 'maxlength="1500"')}`,
      )}
      ${bar(
        "Services and strengths",
        "One item on each line. All optional.",
        `${textarea("Services", "services", c.services.join("\n"), 4)}
         ${textarea("Treatments and procedures", "treatments", c.treatments.join("\n"), 4)}
         ${textarea("Modern equipment and strengths", "advancements", c.advancements.join("\n"), 4)}
         ${textarea("Things patients should know", "limitations", c.limitations.join("\n"), 3)}`,
        true,
      )}
      <p class="auth-msg" id="hsp-msg" role="alert"></p>
      <div class="svc-actions"><button class="btn btn--solid btn--plain" type="submit" id="hsp-save"><span class="btn-inner"><span class="btn-text">${setup ? "Save and continue" : "Save changes"}</span></span></button></div>
    </form>`;
    notice = "";

    const form = root.querySelector<HTMLFormElement>("#hsp-form")!;
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const box = root.querySelector<HTMLElement>("#hsp-avatar")!;
    const pick = root.querySelector<HTMLButtonElement>("#hsp-pick")!;
    const none = root.querySelector<HTMLButtonElement>("#hsp-nophoto")!;
    const file = root.querySelector<HTMLInputElement>("#hsp-file")!;
    const say = (t: string): void => void (msg.textContent = t);
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();

    const paint = (): void => {
      box.innerHTML = preview ? (blob ? `<img src="${esc(preview)}" alt="Hospital picture" />` : photoImg(preview, { w: 144, h: 144, alt: "Hospital picture" })) : avatar;
      pick.textContent = preview ? "Change picture" : "Choose a picture";
      none.hidden = !preview;
    };
    paint();
    pick.addEventListener("click", () => file.click());
    none.addEventListener("click", () => {
      blob = null;
      preview = "";
      paint();
    });
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const croppedUrl = await openCropper({
          file: f,
          aspectRatio: 1,
          title: "Crop Hospital Logo / Picture",
          shape: "rect",
        });
        if (!croppedUrl) return;
        const res = await fetch(croppedUrl);
        const croppedBlob = await res.blob();
        const croppedFile = new File([croppedBlob], "doctor.jpg", { type: "image/jpeg" });
        const prepared = await prepareSquare(croppedFile);
        blob = prepared.blob;
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
        preview = URL.createObjectURL(prepared.blob);
        say("");
        paint();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not use that picture.");
      }
    });

    let saving = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (saving) return;
      const data: HospitalForm = {
        name: val("name"),
        kind: val("kind") === "Clinic" ? "Clinic" : "Hospital",
        area: val("area"),
        address: val("address"),
        phone: val("phone"),
        hours: lines(val("hours")),
        about: val("about"),
        services: lines(val("services")),
        treatments: lines(val("treatments")),
        advancements: lines(val("advancements")),
        limitations: lines(val("limitations")),
        photo: blob ? "" : preview,
      };
      saving = true;
      const button = root.querySelector<HTMLButtonElement>("#hsp-save")!;
      button.disabled = true;
      say("");
      try {
        if (blob) data.photo = (await uploadImage(blob)).url;
        await hospitalSave(data);
        fresh();
        await load();
        notice = setup ? "Your hospital page is saved. Now add your doctors." : "Saved. Patients see the new details now.";
        if (alive) (setup ? showDoctors : showHospitalPreview)();
      } catch (err) {
        say(err instanceof UploadNetworkError ? "The picture could not be uploaded. Check your connection and try again." : err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
        button.disabled = false;
      } finally {
        saving = false;
      }
    });
    window.scrollTo({ top: 0 });
  };

  void load()
    .then(() => {
      if (!alive) return;
      if (!clinic) return showHospitalEditor();
      const sub = location.hash.split("/")[2]?.split("?")[0] || "";
      if (sub === "doctors") showDoctors();
      else if (sub === "find") showFind();
      else if (sub === "admin") showHospitalEditor();
      else showHospitalPreview();
    })
    .catch((e) => {
      if (alive) root.innerHTML = `<p class="dr-empty">${esc(e instanceof ApplyError ? e.message : "Your panel could not be loaded. Please try again.")}</p>`;
    });

  return () => {
    alive = false;
  };
};
