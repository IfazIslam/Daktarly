import { ApplyError, hospitalDoctorRemove, hospitalDoctorSave, hospitalLoad, hospitalSave } from "../applications";
import type { DoctorProfileForm, HospitalDoctor, HospitalForm } from "../applications";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { avatar } from "../components/doctorCard";
import { places, slotLabels } from "../doctorsData";

// The hospital or clinic admin's panel (#/staff). Plain text and lines, no boxes.
//   Doctors         the doctors the hospital added, with Edit and Remove, and Add a doctor
//   Hospital page   the hospital's own public page (details, services, treatments, picture)
// Doctors added here get a public page, appear under this hospital and in Our Doctors, and can be booked.

const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const CATALOG_KEY = "daktarly.catalog.v1";

export const renderHospital = (name: string): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1 id="hsp-title">Hospital admin panel</h1>
    <p class="lead" id="hsp-lead">Welcome, ${esc(name)}.</p>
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
  let defaults = { name: "", phone: "" };
  let notice = "";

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

  const showNav = (here: "doctors" | "hospital" | "none"): void => {
    nav.hidden = here === "none";
    nav.innerHTML = `<button class="nav-pill${here === "doctors" ? " is-here" : ""}" type="button" data-go="doctors">Doctors</button><button class="nav-pill${here === "hospital" ? " is-here" : ""}" type="button" data-go="hospital">Hospital page</button>`;
    nav.querySelectorAll<HTMLElement>("[data-go]").forEach((b) =>
      b.addEventListener("click", () => {
        notice = "";
        if (b.dataset.go === "doctors") showDoctors();
        else showHospital();
      }),
    );
  };

  const load = async (): Promise<void> => {
    const r = await hospitalLoad();
    if (!alive) return;
    clinic = r.clinic;
    doctors = r.doctors;
    defaults = { name: r.defaultName, phone: r.defaultPhone };
  };

  // ---------- Doctors ----------

  const showDoctors = (): void => {
    if (!clinic) return showHospital();
    heading("Doctors", `The doctors of ${clinic.name}. Each one appears on your hospital page and in Our Doctors.`);
    showNav("doctors");
    const row = (d: HospitalDoctor): string => `
<li class="al-row">
  <span class="al-pic">${d.photo ? photoImg(d.photo, { w: 96, h: 96, alt: "" }) : avatar}</span>
  <div class="al-text"><strong>${esc(d.name)}</strong><span>${esc([d.specialty, d.degrees].filter(Boolean).join(" · "))}</span></div>
  <div class="al-actions"><button class="nav-pill" type="button" data-edit="${esc(d.id)}">Edit</button><button class="nav-pill" type="button" data-remove="${esc(d.id)}">Remove</button></div>
</li>`;
    root.innerHTML = `
      ${notice ? `<p class="auth-msg is-ok" role="status">${esc(notice)}</p>` : ""}
      <p class="hsp-add"><button class="btn btn--solid btn--plain" type="button" data-add><span class="btn-inner"><span class="btn-text">Add a doctor</span></span></button></p>
      <p class="auth-msg" id="hsp-msg" role="alert"></p>
      ${doctors.length ? `<ul class="al-list">${doctors.map(row).join("")}</ul>` : `<p class="dr-empty">You have not added any doctors yet. Press Add a doctor to begin.</p>`}`;
    notice = "";
    root.querySelector("[data-add]")!.addEventListener("click", () => showDoctorForm(null));
    root.querySelectorAll<HTMLElement>("[data-edit]").forEach((b) => b.addEventListener("click", () => showDoctorForm(doctors.find((d) => d.id === b.dataset.edit) ?? null)));
    root.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((b) =>
      b.addEventListener("click", async () => {
        const d = doctors.find((x) => x.id === b.dataset.remove);
        if (!d || !window.confirm(`Remove ${d.name} from your hospital? Their page is deleted and patients can no longer book them.`)) return;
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
        const prepared = await prepareSquare(f);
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

  // ---------- The hospital's own page ----------

  const showHospital = (): void => {
    const setup = !clinic;
    const c: HospitalForm = clinic ?? {
      name: defaults.name, kind: "Hospital", area: "", address: "", phone: defaults.phone, hours: [], about: "",
      services: [], treatments: [], advancements: [], limitations: [], photo: "",
    };
    heading(setup ? "Set up your hospital" : "Hospital page", setup ? "Fill in your details first. Then you can add your doctors." : "What patients see on your hospital's page.");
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
        const prepared = await prepareSquare(f);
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
        if (alive) (setup ? showDoctors : showHospital)();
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
    .then(() => (alive ? (clinic ? showDoctors() : showHospital()) : undefined))
    .catch((e) => {
      if (alive) root.innerHTML = `<p class="dr-empty">${esc(e instanceof ApplyError ? e.message : "Your panel could not be loaded. Please try again.")}</p>`;
    });

  return () => {
    alive = false;
  };
};
