import { initCombo } from "../components/combo";
import { places } from "../doctorsData";
import { uploadDocument } from "../cloudinary";
import { ApplyError, submitApplication } from "../applications";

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
    { id: "bmdc", label: "BMDC registration certificate", hint: "Shows your BMDC number clearly", required: true },
    { id: "degrees", label: "Degree certificates", hint: "MBBS and any postgraduate degrees", required: true, multiple: true },
    { id: "nid", label: "National ID or passport", hint: "Front and back, or the photo page", required: true, multiple: true },
    { id: "chamber", label: "Chamber or appointment letter", hint: "For each hospital or chamber you list", required: true, multiple: true },
    { id: "photo", label: "Professional photo", hint: "Clear, recent, face visible", required: true },
  ],
  hospital: [
    { id: "licence", label: "Operating licence", hint: "Issued by the Directorate General of Health Services (DGHS)", required: true },
    { id: "trade", label: "Trade licence", hint: "Current and not expired", required: true },
    { id: "contactid", label: "Contact person’s national ID", hint: "Front and back", required: true, multiple: true },
    { id: "doctorlist", label: "List of doctors to add", hint: "Names and BMDC numbers, as a PDF", required: true },
  ],
};

const docRow = (kind: string, d: DocSlot): string => `
<li class="doc" data-doc="${kind}-${d.id}" data-required="${d.required}">
  <div class="doc-info">
    <strong>${d.label}<em>${d.required ? "Required" : "Optional"}</em></strong>
    <span>${d.hint}</span>
  </div>
  <div class="doc-file">
    <span class="doc-name">No file chosen</span>
    <button class="nav-pill" type="button" data-pick>Upload</button>
    <button class="nav-pill" type="button" data-clear hidden>Remove</button>
  </div>
  <input type="file" accept="${ACCEPT}" ${d.multiple ? "multiple" : ""} hidden />
</li>`;

const docGroup = (kind: "doctor" | "hospital"): string => `
<ul class="doc-list" data-group="${kind}" hidden>
  ${docSlots[kind].map((d) => docRow(kind, d)).join("")}
</ul>`;

const row = (id: string, title: string, body: string, stack = false): string => `
<section class="svc" data-section="${id}">
  <div class="wrap">
    <div class="svc-row${stack ? " svc-row--stack" : ""}">
      <div class="svc-head"><h2>${title}</h2></div>
      <div class="svc-body">${body}</div>
    </div>
  </div>
</section>`;

const step = (n: string, title: string, text: string): string =>
  `<div class="step"><span class="step-num">${n}</span><h3>${title}</h3><p>${text}</p></div>`;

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
<div class="wrap">
  <header class="doc-hero">
    <h1>For Hospitals &amp; Doctors</h1>
    <p class="lead">Join Daktarly and let patients across Dhaka book you online, see a live wait time and leave honest reviews after their visit.</p>
  </header>

  <div class="about-grid">
    <article class="article">
      <h2 data-section="why">Why join Daktarly</h2>
      <p>Patients today call, queue and guess. Daktarly gives them a clear way to find you, book a slot and plan their day around a live countdown to their turn. That means a calmer waiting room for you and fewer people arriving hours too early.</p>
      <p>Your profile also gathers reviews from patients who completed a booked visit, so your reputation is built on real appointments. And because Daktarly lists many hospitals together, a doctor who works at several places needs only one profile.</p>

      <h2>What you get</h2>
      <ul class="points">
        <li>A profile with your specialty, hospitals, chamber hours and fees</li>
        <li>Online booking with slots that you control</li>
        <li>A live queue that keeps patients informed as the day moves</li>
        <li>Verified reviews, and the right to reply to them</li>
      </ul>
    </article>

    <aside class="aside-open" aria-label="Who can join">
      <h2>Who can join</h2>
      <dl>
        <dt>Hospitals and clinics</dt>
        <dd>Add departments, doctors, services and schedules in one place.</dd>
        <dt>Doctors</dt>
        <dd>One profile that lists every hospital where you practise.</dd>
        <dt>Everyone</dt>
        <dd>Each application is checked by our team before anything goes live.</dd>
      </dl>
    </aside>
  </div>
</div>

${row(
  "how",
  "How registration works",
  `<p>Four steps from your first look to your first booking.</p>
   <div class="steps">
     ${step("01", "Read and prepare", "Read this page and gather the documents listed below.")}
     ${step("02", "Apply", "Fill in the short application form on this page.")}
     ${step("03", "Verification", "Our team checks your registration or licence and contacts you if anything is missing.")}
     ${step("04", "Set up and go live", "Once approved, add your doctors, services, fees and schedules, then open for bookings.")}
   </div>`,
  true,
)}

${row(
  "needs",
  "What you will need",
  `<p>Every document below is required: an application without all of them cannot be submitted. Files can be a PDF, JPG or PNG, up to ${MAX_MB} MB each.</p>
   <h3 class="sub">Doctors</h3>
   <ul class="points">
     <li><strong>BMDC registration:</strong> your certificate, showing your registration number</li>
     <li><strong>Degrees:</strong> MBBS and any postgraduate certificates, such as FCPS, MD or MS</li>
     <li><strong>Identity:</strong> your national ID or passport</li>
     <li><strong>Practice details:</strong> an appointment or chamber letter for every hospital you list, and a clear professional photo</li>
   </ul>
   <h3 class="sub">Hospitals and clinics</h3>
   <ul class="points">
     <li><strong>Operating licence:</strong> issued by the Directorate General of Health Services (DGHS)</li>
     <li><strong>Trade licence:</strong> current and not expired</li>
     <li><strong>Contact person:</strong> their national ID and a phone number we can call</li>
     <li><strong>Doctors:</strong> a list of the doctors you want to add, with their BMDC numbers</li>
   </ul>`,
)}

${row(
  "verification",
  "How we verify",
  `<p>Nobody goes live on Daktarly without being checked, because patients trust a name on this site.</p>
   <ul class="points">
     <li>We check each registration number against the issuing body’s records</li>
     <li>We compare the name and photo on your documents with your application</li>
     <li>We may call the phone number you give or ask for a clearer copy of a document</li>
     <li>An application cannot be sent until every document is uploaded, and unreadable documents are sent back to be fixed</li>
   </ul>
   <p>Checks usually take a few working days. Your documents are used only for verification.</p>`,
)}

${row(
  "apply",
  "Apply to join",
  `<form class="apply" id="apply-form" novalidate>
     <div class="apply-grid">
       ${combo("ptype", "I am registering as", "type", "Select one", true)}
       ${field("Name of hospital, clinic or doctor", "name")}
       ${field("Contact person", "contact")}
       ${field("Email", "email", "email", 'autocomplete="email"')}
       ${field("Phone", "phone", "tel", 'autocomplete="tel"')}
       ${combo("parea", "Area in Dhaka", "area", "Type or choose an area", false)}
       ${field("Registration or licence number", "regno")}
     </div>

     <div class="apply-extra" data-group="doctor" hidden>
       <h3 class="sub">Doctor details</h3>
       <div class="apply-grid">
         ${field("Specialty", "specialty")}
         ${field("Degrees", "degrees", "text", 'placeholder="e.g. MBBS, FCPS (Medicine)"')}
         ${field("Years of experience", "years", "number", 'min="0" max="70"')}
         ${field("Hospitals or chambers where you practise", "places")}
       </div>
     </div>

     <div class="apply-extra" data-group="hospital" hidden>
       <h3 class="sub">Hospital or clinic details</h3>
       <div class="apply-grid">
         ${field("Full address", "address")}
         ${field("Approximate number of doctors", "doctorCount", "number", 'min="1"')}
         ${field("Website (optional)", "website", "url")}
       </div>
     </div>

     <div class="apply-docs" data-docs hidden>
       <h3 class="sub">Documents</h3>
       <p class="doc-note">Upload clear, readable copies. PDF, JPG or PNG, up to ${MAX_MB} MB each.</p>
       ${docGroup("doctor")}
       ${docGroup("hospital")}
     </div>
     <div class="field apply-message">
       <label class="field-label" for="p-message">Anything you would like us to know</label>
       <textarea id="p-message" name="message" rows="3"></textarea>
     </div>
     <label class="check">
       <input type="checkbox" name="confirm" />
       <span>I confirm that the details and documents I have given are true and belong to me or my organisation.</span>
     </label>
     <p class="auth-msg" id="apply-msg" role="alert"></p>
     <div class="auth-actions-main">
       <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text">Submit application</span></span></button>
     </div>
   </form>`,
  true,
)}`;

const sizeText = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const initPartners = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#apply-form")!;
  const msg = document.querySelector<HTMLElement>("#apply-msg")!;
  const docsBox = form.querySelector<HTMLElement>("[data-docs]")!;
  const files = new Map<string, File[]>(); // chosen files by slot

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

  // Show the extra fields and the document list that match "I am registering as".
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
    slot.querySelector<HTMLElement>("[data-pick]")!.textContent = list.length ? "Replace" : "Upload";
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
  const uploaded = new WeakMap<File, string>(); // links of files already uploaded, so a retry does not upload them again
  let sending = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(form);
    const get = (k: string): string => String(data.get(k) ?? "").trim();
    const kind = kindOf();

    if (!kind || !get("name")) return say("Please tell us who you are registering and the name.");
    if (!get("contact")) return say("Please give a contact person.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) return say("Please enter a valid email address.");
    if (get("phone").length < 6) return say("Please enter a phone number we can reach you on.");
    if (!get("area")) return say("Please enter the area in Dhaka.");
    if (!get("regno"))
      return say(kind === "doctor" ? "Please enter your BMDC registration number." : "Please enter your licence number.");
    if (kind === "doctor") {
      if (!get("specialty") || !get("degrees")) return say("Please enter your specialty and degrees.");
      if (!/^\d{1,2}$/.test(get("years"))) return say("Please enter your years of experience.");
      if (!get("places")) return say("Please enter the hospitals or chambers where you practise.");
    }
    if (kind === "hospital") {
      if (!get("address")) return say("Please enter the full address.");
      if (!/^\d{1,5}$/.test(get("doctorCount")) || Number(get("doctorCount")) < 1) return say("Please enter the approximate number of doctors.");
    }

    const slots = [...form.querySelectorAll<HTMLElement>(`.doc-list[data-group="${kind}"] .doc`)];
    const missing = slots.find((s) => !files.get(s.dataset.doc!)?.length);
    if (missing) {
      missing.scrollIntoView({ behavior: "smooth", block: "center" });
      return say(`Please upload: ${missing.querySelector("strong")!.firstChild!.textContent}.`);
    }
    if (!(form.elements.namedItem("confirm") as HTMLInputElement).checked)
      return say("Please confirm that your details and documents are true.");

    sending = true;
    submitBtn.disabled = true;
    try {
      // Upload every file first, then send the application with the links.
      const documents: Record<string, string[]> = {};
      const all = slots.flatMap((s) => files.get(s.dataset.doc!)!.map((f) => ({ slot: s.dataset.doc!.slice(kind.length + 1), f })));
      let done = all.filter(({ f }) => uploaded.has(f)).length;
      for (const { slot, f } of all) {
        if (!uploaded.has(f)) {
          submitLabel.textContent = `Uploading ${done + 1} of ${all.length}…`;
          say(`Uploading “${f.name}”…`);
          uploaded.set(f, await uploadDocument(f));
          done += 1;
        }
        (documents[slot] ??= []).push(uploaded.get(f)!);
      }

      submitLabel.textContent = "Sending…";
      say("Sending your application…");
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

      say("Thank you. Your application and documents were sent. We will check them and email you at the address you gave.", true);
      form.reset();
      files.clear();
      form.querySelectorAll<HTMLElement>(".doc").forEach(paintSlot);
      showKind();
    } catch (err) {
      say(err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      sending = false;
      submitBtn.disabled = false;
      submitLabel.textContent = "Submit application";
    }
  });

  return () => undefined;
};
