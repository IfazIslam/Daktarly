import { clinicPhoto } from "../components/clinicCard";
import { doctorCard, esc } from "../components/doctorCard";
import { initBooking, renderBooking } from "../components/booking";
import { initReviews, renderReviews } from "../components/reviews";
import { icons } from "../icons";
import { doctorsAt, loadCatalog } from "../catalog";
import type { Catalog } from "../catalog";
import { getSession } from "../auth";
import type { Clinic } from "../clinicsData";
import { currentSection } from "../router";
import { openCropper } from "../components/cropper";
import { showTopToast } from "../components/toast";
import { uploadImage, UploadNetworkError } from "../cloudinary";
import { hospitalCoverSave } from "../applications";

const getClinicCover = (id: string): string => {
  try {
    return localStorage.getItem(`clinic_cover_${id}`) || "";
  } catch {
    return "";
  }
};

const block = (title: string, body: string): string => `
<section class="pf-block">
  <h2>${title}</h2>
  ${body}
</section>`;

const list = (items: string[]): string => `<ul class="points">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
const none = (what: string): string => `<p class="doc-note">The hospital has not added ${what} yet. Hospitals add their own details when they join Daktarly.</p>`;

const page = (c: Clinic, catalog: Catalog): string => {
  const docs = doctorsAt(catalog, c.id);
  const departments = [...new Set(docs.map((d) => d.specialty))].sort();
  // If the hospital has not listed its treatments, show what its doctors on Daktarly treat.
  const treatments = c.treatments.length ? c.treatments : [...new Set(docs.flatMap((d) => d.treats))].slice(0, 10);
  const back = `<a class="back-inline" href="#/clinics">${icons.arrowLeft}<span>All hospitals &amp; clinics</span></a>`;
  const isHospitalAdmin = getSession()?.role === "hospital_admin";
  const customCover = getClinicCover(c.id);

  return `
<div class="wrap clinic-profile-wrap">
  <!-- Hospital Cover Photo Banner -->
  <div class="hospital-cover-banner" id="hospital-cover-banner"${customCover ? ` style="background-image: url('${customCover}'); background-size: cover; background-position: center;"` : ""}>
    <div class="hcb-photo-bg"${customCover ? ` style="display:none;"` : ""}>${clinicPhoto(c, true)}</div>
    <div class="hcb-overlay"></div>
    ${isHospitalAdmin ? `
      <div class="dcb-edit-wrap">
        <label class="btn btn--solid dcb-edit-btn dcb-edit-btn--desktop" for="clinic-cover-file">
          <span class="btn-inner">
            <span class="btn-icon">${icons.pen}</span>
            <span class="btn-text">Change Cover Photo</span>
          </span>
        </label>
        <button class="dcb-pen-btn" type="button" id="clinic-cover-pen-btn" aria-label="Change Cover Photo">
          ${icons.pen}
        </button>
        <input type="file" id="clinic-cover-file" accept="image/*" style="display:none;" />
      </div>` : ""
    }
    <div class="hcb-badge">
      <span class="topbar-pulse"></span>
      <span>Verified Partner Healthcare Facility</span>
    </div>
  </div>

  <header class="doc-hero cd-hero-redesign">
    <div class="cd-copy-main">
      ${back}
      <div class="cd-title-row">
        <h1>${esc(c.name)}</h1>
        <span class="cd-kind-pill">${esc(c.kind)}</span>
      </div>
      <p class="cd-lead">${icons.hospital} ${esc(c.area)}, Dhaka · ${esc(c.address)}</p>

      <div class="cd-badges-row">
        <span class="cd-badge-item">${icons.phone} Emergency: ${esc(c.phone || "01700-000000")}</span>
        <span class="cd-badge-item">${icons.clock} 24/7 Outdoor &amp; Emergency</span>
        <span class="cd-badge-item">${icons.shield} Verified Hospital Network</span>
      </div>

      <div class="svc-actions cd-actions">
        <button class="btn btn--solid btn--plain" type="button" id="cd-book">
          <span class="btn-inner">
            <span class="btn-text">Book Appointment with a Doctor</span>
            <span class="btn-arrow">${icons.arrowRight}</span>
          </span>
        </button>
      </div>
    </div>
  </header>

  <div class="hospital-stats-grid">
    <div class="hosp-stat-card">
      <span class="hsc-label">Hospital Rating</span>
      <strong class="hsc-val" id="cd-rating">4.9 ${icons.star}</strong>
      <span class="hsc-sub" id="cd-rating-sub">Verified Patient Reviews</span>
    </div>

    <div class="hosp-stat-card">
      <span class="hsc-label">Registered Doctors</span>
      <strong class="hsc-val">${docs.length}</strong>
      <span class="hsc-sub">BMDC Verified Physicians</span>
    </div>

    <div class="hosp-stat-card">
      <span class="hsc-label">Specialty Departments</span>
      <strong class="hsc-val">${departments.length}</strong>
      <span class="hsc-sub">Active Clinical Units</span>
    </div>
  </div>

  <section class="pf-block pf-block--wide">
    <div class="section-head">
      <span class="section-tag">${icons.stethoscope} Medical Team</span>
      <h2>Doctors at ${esc(c.name)}</h2>
    </div>
    <div class="dr-grid">${docs.length ? docs.map((d) => doctorCard(d)).join("") : `<p class="dr-empty">No doctors from this place are listed on Daktarly yet.</p>`}</div>
  </section>

  <div class="pf-grid">
    <div class="pf-main">
      ${renderBooking(`Book an appointment`)}

      ${block("About", `<p>${esc(c.about)}</p><p class="doc-note">Contact details and hours are samples for now.</p>`)}

      ${block("Services", c.services.length ? list(c.services) : none("its services"))}

      ${departments.length ? block("Specialties with doctors on Daktarly", `<div class="opts opts--plain">${departments.map((d) => `<span class="tag">${esc(d)}</span>`).join("")}</div>`) : ""}

      ${block(
        "Treatments",
        treatments.length
          ? `${list(treatments)}${c.treatments.length ? "" : `<p class="doc-note">Based on what its doctors on Daktarly treat.</p>`}`
          : none("its treatments"),
      )}

      ${block("Advancements", c.advancements.length ? list(c.advancements) : none("its advancements"))}

      ${block("Things to know", c.limitations.length ? list(c.limitations) : none("anything patients should know"))}

      ${block(
        "Contact and opening hours",
        `<ul class="dd-facts">
           <li><span>Address</span><strong>${esc(c.address)}</strong></li>
           <li><span>Phone</span><strong><a class="text-link" href="tel:${esc(c.phone.replace(/\s+/g, ""))}">${esc(c.phone)}</a></strong></li>
           ${c.hours.map((h) => `<li><span>Hours</span><strong>${esc(h)}</strong></li>`).join("")}
         </ul>`,
      )}
    </div>

    <aside class="pf-side">
      ${renderReviews(`What patients say`)}
    </aside>
  </div>
</div>`;
};

export const renderClinicDetail = (): string => `<div id="cd-root"><div class="wrap"><p class="dr-empty">Loading…</p></div></div>`;

export const initClinicDetail = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#cd-root")!;
  const id = currentSection();

  void loadCatalog().then((catalog) => {
    if (!root.isConnected) return;
    const clinic = catalog.clinics.find((c) => c.id === id);
    if (!clinic) {
      document.title = "Hospital not found · Daktarly";
      root.innerHTML = `<div class="wrap"><header class="doc-hero"><h1>Hospital not found</h1><p class="lead">We could not find this hospital or clinic.</p><div class="svc-actions"><a class="ulink" href="#/clinics"><span>All hospitals &amp; clinics</span>${icons.arrowRight}</a></div></header></div>`;
      return;
    }
    document.title = `${clinic.name} · Daktarly`;
    root.innerHTML = page(clinic, catalog);

    root.querySelector("#cd-book")!.addEventListener("click", () => {
      root.querySelector("#bk-root")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    const fileInput = root.querySelector<HTMLInputElement>("#clinic-cover-file");
    const penBtn = root.querySelector<HTMLButtonElement>("#clinic-cover-pen-btn");
    penBtn?.addEventListener("click", () => fileInput?.click());

    fileInput?.addEventListener("change", async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        try {
          const cropped = await openCropper({
            file,
            aspectRatio: 16 / 9,
            title: "Crop Hospital Cover Banner",
            shape: "rect",
          });
          if (cropped) {
            const banner = root.querySelector<HTMLElement>("#hospital-cover-banner");
            const photoBg = root.querySelector<HTMLElement>(".hcb-photo-bg");
            if (banner) {
              banner.style.backgroundImage = `url('${cropped}')`;
              banner.style.backgroundSize = "cover";
              banner.style.backgroundPosition = "center";
            }
            if (photoBg) photoBg.style.display = "none";
            showTopToast("Uploading cover photo to Cloudinary…");

            const res = await fetch(cropped);
            const blob = await res.blob();
            const uploaded = await uploadImage(blob);

            try {
              localStorage.setItem(`clinic_cover_${clinic.id}`, uploaded.url);
            } catch {}
            if (banner) banner.style.backgroundImage = `url('${uploaded.url}')`;

            await hospitalCoverSave(uploaded.url).catch(() => undefined);
            showTopToast("Hospital cover photo uploaded successfully!");
          }
        } catch (err) {
          console.error("Cover crop or upload failed:", err);
          showTopToast(err instanceof UploadNetworkError ? "Network error uploading photo. Please check your connection." : "Failed to upload cover photo. Please try again.");
        }
      }
      fileInput.value = "";
    });

    initBooking(root.querySelector<HTMLElement>("#bk-root")!, { doctors: doctorsAt(catalog, clinic.id), source: catalog.source });

    initReviews(root.querySelector<HTMLElement>("#rv-root")!, {
      type: "clinic",
      id: clinic.id,
      name: clinic.name,
      onSummary: (s) => {
        root.querySelector("#cd-rating")!.textContent = s.count ? s.average.toFixed(1) : "–";
        root.querySelector("#cd-rating-sub")!.textContent = s.count ? `${s.count} patient ${s.count === 1 ? "review" : "reviews"}` : "No reviews yet";
      },
    });
  });

  return () => undefined;
};
