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
  const back = getSession() ? "" : `<a class="ulink ulink--ink back-inline" href="#/clinics">${icons.arrowLeft}<span>All hospitals &amp; clinics</span></a>`;

  return `
<div class="wrap">
  <header class="doc-hero dd-hero">
    <div class="dd-copy">
      ${back}
      <h1>${esc(c.name)}</h1>
      <p class="lead">${esc(c.kind)} · ${esc(c.area)}</p>
      <div class="svc-actions">
        <button class="btn btn--solid btn--plain" type="button" id="cd-book"><span class="btn-inner"><span class="btn-text">Book appointment</span></span></button>
      </div>
    </div>
    <div class="dd-photo dd-photo--wide">${clinicPhoto(c, true)}</div>
  </header>

  <dl class="dash-stats">
    <div><dt>Rating</dt><dd id="cd-rating">–</dd><dd class="dd-sub" id="cd-rating-sub">No reviews yet</dd></div>
    <div><dt>Doctors on Daktarly</dt><dd>${docs.length}</dd></div>
    <div><dt>Specialties</dt><dd>${departments.length}</dd></div>
  </dl>

  <section class="pf-block pf-block--wide">
    <h2>Doctors at ${esc(c.name)}</h2>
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
