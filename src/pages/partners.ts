import { initCombo } from "../components/combo";
import { places } from "../doctorsData";
import { uploadDocument } from "../cloudinary";
import { ApplyError, submitApplication } from "../applications";
import { icons } from "../icons";
import { showTopToast } from "../components/toast";

const typeOptions = ["Hospital or clinic", "Doctor"];

interface DocSlot {
  id: string;
  label: string;
  hint: string;
  required: boolean;
  multiple?: boolean;
}

const MAX_MB = 5;
const ACCEPT = ".pdf,.jpg,.jpeg,.png";

const docSlots: Record<"doctor" | "hospital", DocSlot[]> = {
  doctor: [
    { id: "bmdc", label: "BMDC registration certificate", hint: "Clear copy showing your BMDC number", required: true },
    { id: "degrees", label: "Degree certificates", hint: "MBBS and any postgraduate degrees (FCPS, MD, MS)", required: true, multiple: true },
    { id: "nid", label: "National ID or passport", hint: "Front and back, or photo page", required: true, multiple: true },
    { id: "chamber", label: "Chamber or appointment letter", hint: "For each hospital or chamber you list", required: true, multiple: true },
    { id: "photo", label: "Professional photo", hint: "Clear, recent portrait with face visible", required: true },
  ],
  hospital: [
    { id: "licence", label: "Operating licence", hint: "Issued by Directorate General of Health Services (DGHS)", required: true },
    { id: "trade", label: "Trade licence", hint: "Current and unexpired business trade licence", required: true },
    { id: "contactid", label: "Contact person's national ID", hint: "Front and back of authorised contact person", required: true, multiple: true },
    { id: "doctorlist", label: "List of doctors to add", hint: "Names and BMDC numbers as a PDF or spreadsheet", required: true },
  ],
};

const docRow = (kind: string, d: DocSlot): string => `
<li class="doc partner-doc-row" data-doc="${kind}-${d.id}" data-required="${d.required}">
  <div class="doc-info">
    <div class="doc-label-row">
      <strong>${d.label}</strong>
      <span class="doc-badge ${d.required ? "doc-badge--req" : "doc-badge--opt"}">${d.required ? "Required" : "Optional"}</span>
    </div>
    <span class="doc-hint">${d.hint}</span>
  </div>
  <div class="doc-file">
    <span class="doc-name">No file chosen</span>
    <div class="doc-btns">
      <button class="nav-pill doc-btn-pick" type="button" data-pick>${icons.copy}<span>Upload</span></button>
      <button class="nav-pill doc-btn-clear" type="button" data-clear hidden>${icons.close}<span>Remove</span></button>
    </div>
  </div>
  <input type="file" accept="${ACCEPT}" ${d.multiple ? "multiple" : ""} hidden />
</li>`;

const docGroup = (kind: "doctor" | "hospital"): string => `
<ul class="doc-list partner-doc-list" data-group="${kind}" hidden>
  ${docSlots[kind].map((d) => docRow(kind, d)).join("")}
</ul>`;

const field = (label: string, name: string, type = "text", extra = ""): string => `
<div class="field">
  <label class="field-label" for="p-${name}">${label}</label>
  <input id="p-${name}" name="${name}" type="${type}" ${extra} />
</div>`;

const combo = (id: string, label: string, name: string, placeholder: string, readonly: boolean): string => `
<div class="field combo${readonly ? " combo--select" : ""}" data-combo="${id}">
  <label class="field-label" for="p-${id}">${label}</label>
  <input id="p-${id}" name="${name}" type="text" ${readonly ? "readonly" : ""} autocomplete="off" placeholder="${placeholder}" role="combobox" aria-expanded="false" aria-controls="list-p-${id}" />
  <ul class="combo-list" id="list-p-${id}" role="listbox"></ul>
</div>`;

export const renderPartners = (): string => `
<div class="wrap partners-page-wrap">
  <!-- Partner Hero Header -->
  <header class="partners-hero">
    <div class="partners-hero-content">
      <span class="section-tag">Professional Network</span>
      <h1>For Hospitals &amp; Medical Specialists</h1>
      <p class="partners-hero-lead">Join Dhaka's premier healthcare platform. Enable patients to book confirmed consultation slots, monitor real-time queue tokens, and build verified credibility.</p>
      <div class="partners-hero-actions">
        <a class="btn btn--solid btn--plain" href="#apply-anchor">
          <span class="btn-inner">
            <span class="btn-text">Apply for Registration</span>
            <span class="btn-arrow">${icons.arrowRight}</span>
          </span>
        </a>
        <a class="btn btn--ghost btn--plain" href="#requirements">
          <span class="btn-inner">
            <span class="btn-text">View Requirements</span>
          </span>
        </a>
      </div>
    </div>
  </header>

  <!-- Key Benefits Grid -->
  <section class="partners-perks-section">
    <div class="section-head text-center">
      <span class="section-tag">Practice Advantages</span>
      <h2 class="section-title">Built for Clinical Excellence &amp; Patient Trust</h2>
      <p class="section-subtitle">Streamline patient intake, reduce waiting area crowding, and modernize appointment management.</p>
    </div>

    <div class="partner-perks-grid">
      <div class="partner-perk-card">
        <h3>Autonomous Scheduling</h3>
        <p>Full control over your consultation slots, fees, chamber locations, and daily patient intake quotas.</p>
      </div>

      <div class="partner-perk-card">
        <h3>Live Queue Token Countdown</h3>
        <p>Patients track their token live from home or work, arriving right on time without crowded waiting rooms.</p>
      </div>

      <div class="partner-perk-card">
        <h3>Verified Patient Feedback</h3>
        <p>Only patients with confirmed and completed appointments can leave reviews, with doctor response rights.</p>
      </div>

      <div class="partner-perk-card">
        <h3>Unified Multi-Chamber Profile</h3>
        <p>Doctors practicing across multiple hospitals and diagnostic clinics manage everything under a single profile.</p>
      </div>
    </div>
  </section>

  <!-- 4-Step Onboarding Process -->
  <section class="partners-steps-section">
    <div class="section-head text-center">
      <span class="section-tag">Onboarding Roadmap</span>
      <h2 class="section-title">Four Steps to Join the Network</h2>
      <p class="section-subtitle">A transparent, verified process from initial submission to opening patient bookings.</p>
    </div>

    <div class="partner-steps-grid">
      <div class="partner-step-item">
        <span class="psi-badge">01</span>
        <h3>Prepare Documents</h3>
        <p>Review the required credentials, licenses, and certificates outlined below.</p>
      </div>

      <div class="partner-step-item">
        <span class="psi-badge">02</span>
        <h3>Submit Application</h3>
        <p>Fill out the application form and upload scanned copies of your credentials.</p>
      </div>

      <div class="partner-step-item">
        <span class="psi-badge">03</span>
        <h3>Credential Verification</h3>
        <p>Our clinical compliance team verifies BMDC registration and DGHS licenses.</p>
      </div>

      <div class="partner-step-item">
        <span class="psi-badge">04</span>
        <h3>Live Activation</h3>
        <p>Configure chamber slots, appointment fees, and open your profile for bookings.</p>
      </div>
    </div>
  </section>

  <!-- Requirements Comparison Section -->
  <section class="partners-req-section" id="requirements">
    <div class="section-head text-center">
      <span class="section-tag">Compliance Standards</span>
      <h2 class="section-title">Documentation Requirements</h2>
      <p class="section-subtitle">Every application is authenticated by our compliance desk. Files can be PDF, JPG, or PNG (up to ${MAX_MB} MB each).</p>
    </div>

    <div class="partner-req-grid">
      <div class="partner-req-card">
        <div class="prc-header">
          <div>
            <h3>For Medical Specialists</h3>
            <span class="prc-sub">BMDC Registered Physicians</span>
          </div>
        </div>
        <ul class="prc-checklist">
          <li><strong>BMDC Registration Certificate</strong> — Shows active registration number and category clearly.</li>
          <li><strong>Degree Certificates</strong> — MBBS and all postgraduate qualifications (FCPS, MD, MS, MRCP, FRCS).</li>
          <li><strong>National Identity Card / Passport</strong> — Legible front and back copies for identity authentication.</li>
          <li><strong>Chamber Appointment Letters</strong> — Proof of affiliation for each listed hospital or chamber.</li>
          <li><strong>Professional Portrait Photo</strong> — High-resolution headshot for your doctor profile page.</li>
        </ul>
      </div>

      <div class="partner-req-card">
        <div class="prc-header">
          <div>
            <h3>For Hospitals &amp; Clinics</h3>
            <span class="prc-sub">DGHS Approved Facilities</span>
          </div>
        </div>
        <ul class="prc-checklist">
          <li><strong>Operating License</strong> — Issued by Directorate General of Health Services (DGHS).</li>
          <li><strong>Trade License</strong> — Valid and up-to-date municipal commercial trade license.</li>
          <li><strong>Authorized Signatory National ID</strong> — Front and back of administrator or medical director.</li>
          <li><strong>Registered Doctor Roster</strong> — List of departments and BMDC numbers of doctors to list.</li>
          <li><strong>Facility Emergency Contact</strong> — Direct 24/7 hotline and emergency admissions desk number.</li>
        </ul>
      </div>
    </div>
  </section>

  <!-- Interactive Registration Form Card -->
  <section class="partners-form-section" id="apply-anchor">
    <div class="partner-form-card">
      <div class="pfc-head">
        <span class="section-tag">${icons.calendar} Application Portal</span>
        <h2>Apply to Join Daktarly</h2>
        <p class="doc-note">Complete the registration form below. Our verification team will review your credentials and contact you within 2-3 business days.</p>
      </div>

      <form class="apply partner-form" id="apply-form" novalidate>
        <div class="apply-grid">
          ${combo("ptype", "I am registering as", "type", "Select whether Doctor or Hospital", true)}
          ${field("Name of hospital, clinic or specialist", "name")}
          ${field("Authorized contact person", "contact")}
          ${field("Official email address", "email", "email", 'autocomplete="email"')}
          ${field("Direct phone number", "phone", "tel", 'autocomplete="tel"')}
          ${combo("parea", "Location / Area in Dhaka", "area", "Type or choose an area (e.g. Dhanmondi)", false)}
          ${field("Registration or operating licence number", "regno")}
        </div>

        <!-- Doctor-Specific Fields -->
        <div class="apply-extra partner-extra-card" data-group="doctor" hidden>
          <div class="pec-head">
            <span class="section-tag">Specialist Credentials</span>
            <h3>Specialist Profile Details</h3>
          </div>
          <div class="apply-grid">
            ${field("Specialty / Department", "specialty", "text", 'placeholder="e.g. Cardiology, Pediatrics, Neurology"')}
            ${field("Medical Degrees & Qualifications", "degrees", "text", 'placeholder="e.g. MBBS, FCPS (Medicine), MD"')}
            ${field("Years of Clinical Experience", "years", "number", 'min="0" max="70" placeholder="e.g. 12"')}
            ${field("Chamber / Hospital Locations", "places", "text", 'placeholder="e.g. Square Hospital, Labaid Specialized"')}
          </div>
        </div>

        <!-- Hospital-Specific Fields -->
        <div class="apply-extra partner-extra-card" data-group="hospital" hidden>
          <div class="pec-head">
            <span class="section-tag">Facility Information</span>
            <h3>Hospital / Clinic Details</h3>
          </div>
          <div class="apply-grid">
            ${field("Full Facility Address", "address", "text", 'placeholder="e.g. House 12, Road 5, Dhanmondi, Dhaka"')}
            ${field("Approximate Number of Resident Doctors", "doctorCount", "number", 'min="1" placeholder="e.g. 45"')}
            ${field("Official Website (Optional)", "website", "url", 'placeholder="https://..."')}
          </div>
        </div>

        <!-- Document Upload Slots -->
        <div class="apply-docs partner-docs-card" data-docs hidden>
          <div class="pdc-head">
            <span class="section-tag">Verification Documents</span>
            <h3>Upload Supporting Credentials</h3>
            <p class="doc-note">Upload legible PDF, JPG, or PNG files. Maximum ${MAX_MB} MB per file.</p>
          </div>
          ${docGroup("doctor")}
          ${docGroup("hospital")}
        </div>

        <div class="field apply-message">
          <label class="field-label" for="p-message">Additional Notes or Inquiries (Optional)</label>
          <textarea id="p-message" name="message" rows="3" placeholder="Tell us any special chamber arrangements, equipment facilities, or schedule requirements…"></textarea>
        </div>

        <label class="check partner-confirm-check">
          <input type="checkbox" name="confirm" />
          <span>I solemnly confirm that all submitted details, licenses, and credentials are authentic and belong to me or my healthcare organization.</span>
        </label>

        <p class="auth-msg" id="apply-msg" role="alert"></p>

        <div class="partner-form-actions">
          <button class="btn btn--solid btn--plain partner-submit-btn" type="submit">
            <span class="btn-inner">
              <span class="btn-text">Submit Partner Application</span>
              <span class="btn-arrow">${icons.arrowRight}</span>
            </span>
          </button>
        </div>
      </form>
    </div>
  </section>
</div>`;

const sizeText = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const initPartners = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#apply-form")!;
  if (!form) return () => {};
  const msg = document.querySelector<HTMLElement>("#apply-msg")!;
  const docsBox = form.querySelector<HTMLElement>("[data-docs]")!;
  const files = new Map<string, File[]>();

  form.querySelectorAll<HTMLElement>("[data-combo]").forEach((el) => {
    if (el.dataset.combo === "ptype") initCombo(el, typeOptions, { readonly: true });
    else initCombo(el, places);
  });

  const say = (text: string, ok = false): void => {
    msg.textContent = text;
    msg.classList.toggle("is-ok", ok);
  };

  const kindOf = (): "doctor" | "hospital" | "" => {
    const t = String(new FormData(form).get("type") ?? "");
    return t === "Doctor" ? "doctor" : t ? "hospital" : "";
  };

  const showKind = (): void => {
    const kind = kindOf();
    form.querySelectorAll<HTMLElement>("[data-group]").forEach((el) => {
      el.hidden = el.dataset.group !== kind;
    });
    docsBox.hidden = !kind;
  };
  form.querySelector<HTMLInputElement>('[name="type"]')!.addEventListener("change", showKind);

  const paintSlot = (slot: HTMLElement): void => {
    const list = files.get(slot.dataset.doc!) ?? [];
    slot.querySelector<HTMLElement>(".doc-name")!.textContent = list.length
      ? list.map((f) => `${f.name} (${sizeText(f.size)})`).join(", ")
      : "No file chosen";
    slot.classList.toggle("is-done", list.length > 0);
    const pickBtn = slot.querySelector<HTMLElement>("[data-pick]")!;
    pickBtn.querySelector("span")!.textContent = list.length ? "Replace" : "Upload";
    slot.querySelector<HTMLElement>("[data-clear]")!.hidden = list.length === 0;
  };

  form.addEventListener("click", (e) => {
    const slot = (e.target as Element).closest<HTMLElement>(".doc");
    if (!slot) return;
    if ((e.target as Element).closest("[data-pick]")) slot.querySelector<HTMLInputElement>("input[type=file]")!.click();
    if ((e.target as Element).closest("[data-clear]")) {
      files.delete(slot.dataset.doc!);
      paintSlot(slot);
    }
  });

  form.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.type !== "file") return;
    const slot = input.closest<HTMLElement>(".doc")!;
    const chosen = [...(input.files ?? [])];
    input.value = "";
    if (!chosen.length) return;

    const bad = chosen.find((f) => !/\.(pdf|jpe?g|png)$/i.test(f.name));
    if (bad) return say(`“${bad.name}” is not a PDF, JPG or PNG file.`);
    const big = chosen.find((f) => f.size > MAX_MB * 1024 * 1024);
    if (big) return say(`“${big.name}” is larger than ${MAX_MB} MB. Please upload a smaller copy.`);

    files.set(slot.dataset.doc!, chosen);
    paintSlot(slot);
    say("");
  });

  const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const submitLabel = submitBtn.querySelector<HTMLElement>(".btn-text")!;
  const uploaded = new WeakMap<File, string>();
  let sending = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(form);
    const get = (k: string): string => String(data.get(k) ?? "").trim();
    const kind = kindOf();

    if (!kind || !get("name")) return say("Please tell us whether you are registering as a Doctor or Hospital, and your name.");
    if (!get("contact")) return say("Please specify an authorized contact person.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) return say("Please enter a valid email address.");
    if (get("phone").length < 6) return say("Please enter a valid phone number.");
    if (!get("area")) return say("Please enter the location area in Dhaka.");
    if (!get("regno"))
      return say(kind === "doctor" ? "Please enter your BMDC registration number." : "Please enter your facility operating licence number.");
    if (kind === "doctor") {
      if (!get("specialty") || !get("degrees")) return say("Please enter your specialty and degrees.");
      if (!/^\d{1,2}$/.test(get("years"))) return say("Please enter your years of clinical experience.");
      if (!get("places")) return say("Please enter the hospitals or chambers where you currently practise.");
    }
    if (kind === "hospital") {
      if (!get("address")) return say("Please enter the facility's full address.");
      if (!/^\d{1,5}$/.test(get("doctorCount")) || Number(get("doctorCount")) < 1) return say("Please enter the approximate number of doctors.");
    }

    const slots = [...form.querySelectorAll<HTMLElement>(`.doc-list[data-group="${kind}"] .doc`)];
    const missing = slots.find((s) => !files.get(s.dataset.doc!)?.length);
    if (missing) {
      missing.scrollIntoView({ behavior: "smooth", block: "center" });
      return say(`Please upload: ${missing.querySelector("strong")!.textContent}.`);
    }
    if (!(form.elements.namedItem("confirm") as HTMLInputElement).checked)
      return say("Please confirm that your submitted details and credentials are true.");

    sending = true;
    submitBtn.disabled = true;
    try {
      const documents: Record<string, string[]> = {};
      const all = slots.flatMap((s) => files.get(s.dataset.doc!)!.map((f) => ({ slot: s.dataset.doc!.slice(kind.length + 1), f })));
      let done = all.filter(({ f }) => uploaded.has(f)).length;
      for (const { slot, f } of all) {
        if (!uploaded.has(f)) {
          submitLabel.textContent = `Uploading ${done + 1} of ${all.length}…`;
          say(`Uploading credential: “${f.name}”…`);
          uploaded.set(f, await uploadDocument(f));
          done += 1;
        }
        (documents[slot] ??= []).push(uploaded.get(f)!);
      }

      submitLabel.textContent = "Transmitting application…";
      say("Transmitting your application to compliance desk…");
      await submitApplication({
        kind,
        name: get("name"),
        contact: get("contact"),
        email: get("email"),
        phone: get("phone"),
        area: get("area"),
        regno: get("regno"),
        message: get("message"),
        specialty: get("specialty"),
        degrees: get("degrees"),
        years: get("years"),
        places: get("places"),
        address: get("address"),
        doctorCount: get("doctorCount"),
        website: get("website"),
        confirm: true,
        documents,
      });

      say("Thank you. Your partner application and verification documents have been received. Our clinical compliance desk will review them and reach out.", true);
      showTopToast("Application submitted successfully!");
      form.reset();
      files.clear();
      form.querySelectorAll<HTMLElement>(".doc").forEach(paintSlot);
      showKind();
    } catch (err) {
      say(err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      sending = false;
      submitBtn.disabled = false;
      submitLabel.textContent = "Submit Partner Application";
    }
  });

  return () => undefined;
};
