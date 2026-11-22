import { button } from "../components/button";
import { initCombo } from "../components/combo";
import { initDatePicker } from "../components/datepicker";
import { doctorCard } from "../components/doctorCard";
import { renderReco } from "../components/recoSection";
import { icons } from "../icons";
import { namedImageUrl } from "../images";
import { getCachedCatalog, loadCatalog } from "../catalog";
import type { Catalog } from "../catalog";
import { getSession } from "../auth";
import { loadClinicSummaries } from "../reviews";
import type { Summary } from "../reviews";
import { byRating, filterDoctors, places, slotLabels } from "../doctorsData";
import type { Doctor } from "../doctorsData";

const TOP_COUNT = 6;

const pad = (n: number): string => String(n).padStart(2, "0");
const iso = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = (): string => iso(new Date());
const inTenDays = (): string => {
  const d = new Date();
  d.setDate(d.getDate() + 10);
  return iso(d);
};

const field = (label: string, control: string, cls = ""): string =>
  `<div class="field ${cls}"><span class="field-label">${label}</span>${control}</div>`;

const comboField = (id: string, label: string, name: string, placeholder: string): string => `
<div class="field combo" data-combo="${id}">
  <label class="field-label" for="f-${id}">${label}</label>
  <input id="f-${id}" name="${name}" type="text" autocomplete="off" placeholder="${placeholder}" role="combobox" aria-expanded="false" aria-controls="list-${id}" />
  <ul class="combo-list" id="list-${id}" role="listbox"></ul>
</div>`;

// Reco section, filters and results: the same for everyone.
const page = (): string => {
  const cached = getCachedCatalog();
  const topDocs = cached ? [...cached.doctors].sort(byRating).slice(0, TOP_COUNT) : [];
  const resultsHtml = topDocs.length
    ? topDocs.map((d) => doctorCard(d)).join("")
    : `<p class="dr-empty">Loading doctors…</p>`;

  return `
<section class="dr-reco" id="dr-reco" data-section="recommended" hidden></section>

<section class="dr-find" data-section="find">
  <div class="wrap">
    <div class="dr-filters-card">
      <div class="section-head">
        <span class="section-tag">Filter Specialists</span>
        <h2 class="section-title">Find the Right Doctor</h2>
        <p class="section-subtitle">Search by area, chamber date, hospital affiliation, or doctor name.</p>
      </div>
      <form class="filters" id="doctor-filter" autocomplete="off">
        ${comboField("place", "Place / Area", "place", "Area, e.g. Dhanmondi, Mirpur")}
        ${field(
          "Chamber Date & Slot",
          `<div class="field-pair">
            <div class="datepick" data-datepick="find-date">
              <input id="find-date" name="date" type="text" readonly placeholder="Choose a date" aria-label="Date" autocomplete="off" role="combobox" aria-haspopup="dialog" aria-expanded="false" aria-controls="cal-find-date" />
              <div class="cal" id="cal-find-date" role="dialog" aria-label="Choose a date"></div>
            </div>
            <div class="combo combo--select" data-combo="slot">
              <input id="f-slot" name="slot" type="text" readonly value="${slotLabels.any}" autocomplete="off" aria-label="Time of day" role="combobox" aria-expanded="false" aria-controls="list-slot" />
              <ul class="combo-list" id="list-slot" role="listbox"></ul>
            </div>
          </div>`,
        )}
        ${field(
          "Specialty or Symptoms",
          `<input type="text" name="q" placeholder="Name, specialty or symptoms" aria-label="Doctor name, specialty or symptom" />`,
        )}
        ${comboField("hospital", "Hospital / Clinic", "hospital", "Choose or type a hospital")}
        <div class="filter-actions">
          <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner">${icons.filter}<span class="btn-text">Apply Filters</span></span></button>
          <button class="link-btn" type="reset">Clear All</button>
        </div>
      </form>
    </div>
  </div>
</section>

<section class="dr-results">
  <div class="wrap">
    <div class="dr-results-head">
      <h2 id="results-title">Verified Doctors in Dhaka</h2>
      <p id="results-note">Sorted by patient rating · Live queue tokens available</p>
    </div>
    <div class="dr-grid" id="results" aria-live="polite">${resultsHtml}</div>
  </div>
</section>`;
};

export const renderDoctors = (): string => {
  // Signed-in patients get a short heading instead of the introduction.
  if (getSession()) {
    return `
<section class="dr-hero dr-hero--app">
  <div class="wrap">
    <h1>Doctors</h1>
    <p class="lead">Find a doctor, see who we recommend for you, and book a visit.</p>
    <div class="svc-actions">${button("Find a doctor", "#/doctors/find", "solid")}${button("Hospitals & clinics", "#/clinics", "link-ink")}</div>
  </div>
</section>

${page()}`;
  }
  return renderIntro();
};

const renderIntro = (): string => {
  const heroImg = namedImageUrl("doctor");
  return `
<section class="dr-hero">
  <div class="wrap dr-hero-inner">
    <div class="dr-hero-copy">
      <div class="hero-badge">
        <span class="hero-badge-text">100% BMDC Verified Specialists</span>
      </div>
      <h1>Our Medical Specialists</h1>
      <p class="lead">Verified doctors from trusted hospitals across Dhaka, with honest ratings from real visits.</p>
      <p class="dr-article">Every doctor on Daktarly is verified before their profile goes live. View specialties, hospital affiliations, chamber hours, consultation fees, and authentic patient feedback.</p>
      <div class="svc-actions">${button("Find a doctor", "#/doctors/find", "solid")}${button("Hospitals & clinics", "#/clinics", "link-ink")}</div>
    </div>
    ${heroImg ? `<img class="dr-hero-img" src="${heroImg}" alt="A confident doctor" />` : ""}
  </div>
</section>

${page()}`;
};

export const initDoctors = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#doctor-filter")!;
  const grid = document.querySelector<HTMLElement>("#results")!;
  const title = document.querySelector<HTMLElement>("#results-title")!;
  const note = document.querySelector<HTMLElement>("#results-note")!;
  const searchParams = new URLSearchParams(location.hash.split("?")[1] ?? "");
  const initialQuery = searchParams.get("q") ?? "";
  const queryInput = form.querySelector<HTMLInputElement>('input[name="q"]');
  if (queryInput && initialQuery) queryInput.value = initialQuery;

  const getCatalogHospitals = (cat: Catalog | null): string[] => {
    if (!cat) return [];
    return Array.from(
      new Set([
        ...cat.clinics.map((c) => c.name.trim()),
        ...cat.doctors.map((d) => d.hospital.trim()),
      ]),
    )
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  };

  const cached = getCachedCatalog();
  const hospitalOptions: string[] = getCatalogHospitals(cached);

  // Place and hospital accept typing; "Any time" is a fixed list, so it is read-only like the other dropdowns.
  form.querySelectorAll<HTMLElement>("[data-combo]").forEach((el) => {
    if (el.dataset.combo === "slot") initCombo(el, Object.values(slotLabels), { readonly: true });
    else initCombo(el, el.dataset.combo === "place" ? places : hospitalOptions);
  });
  const slotKey = (label: string): string => Object.entries(slotLabels).find(([, l]) => l === label)?.[0] ?? "any";

  // Same custom calendar as the date of birth field; max 10 days in advance, formatted as DD/MM/YYYY.
  const datePicker = initDatePicker(form.querySelector<HTMLElement>("[data-datepick]")!, {
    min: today(),
    max: inTenDays(),
    startAt: "day",
    format: "short",
  });

  // "Recommended for you": only for signed-in patients, based on their health answers.
  const reco = document.querySelector<HTMLElement>("#dr-reco")!;
  let catalog: Catalog | null = cached;
  let ratings = new Map<string, Summary>();

  const paintReco = (): void => {
    const session = getSession();
    if (!session || !catalog) {
      reco.hidden = true;
      reco.innerHTML = "";
      return;
    }
    reco.hidden = false;
    reco.innerHTML = renderReco(session, catalog, ratings);
  };
  window.addEventListener("daktarly-auth", paintReco);

  // Doctors come from the database (or the sample data) a moment after the page opens.
  let all: Doctor[] = cached ? cached.doctors : [];
  let loaded = Boolean(cached);
  if (loaded) {
    paintReco();
  }

  const showTop = (): void => {
    title.textContent = "Top rated doctors";
    note.textContent = "Sorted by rating · sample doctors for now";
    grid.innerHTML = loaded
      ? [...all].sort(byRating).slice(0, TOP_COUNT).map((d) => doctorCard(d)).join("")
      : `<p class="dr-empty">Loading doctors…</p>`;
  };

  const run = (): void => {
    if (!loaded) return;
    const data = new FormData(form);
    const filters = {
      place: String(data.get("place") ?? "").trim(),
      date: datePicker.get(),
      slot: slotKey(String(data.get("slot") ?? "")),
      query: String(data.get("q") ?? "").trim(),
      hospital: String(data.get("hospital") ?? "").trim(),
    };
    const untouched = !filters.place && !filters.date && filters.slot === "any" && !filters.query && !filters.hospital;
    if (untouched) return showTop();

    const found = filterDoctors(all, filters);
    title.textContent = `${found.length} ${found.length === 1 ? "doctor" : "doctors"} found`;
    note.textContent = "Top rated first · sample doctors for now";
    grid.innerHTML = found.length
      ? found.map((d) => doctorCard(d)).join("")
      : `<p class="dr-empty">No doctors match these filters yet. Try another area, date or hospital, or clear the filters.</p>`;
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    run();
  });
  form.addEventListener("reset", () =>
    window.setTimeout(() => {
      datePicker.set("");
      showTop();
    }, 0),
  );

  void loadCatalog().then((loadedCatalog) => {
    if (!grid.isConnected) return; // the person already left this page
    catalog = loadedCatalog;
    all = loadedCatalog.doctors;
    const realHospitals = getCatalogHospitals(loadedCatalog);
    hospitalOptions.length = 0;
    hospitalOptions.push(...realHospitals);
    loaded = true;
    run();
    paintReco();
    // Hospital ratings come from patient reviews.
    void loadClinicSummaries()
      .then((m) => {
        ratings = m;
        paintReco();
      })
      .catch(() => undefined);
  });
  return () => window.removeEventListener("daktarly-auth", paintReco);
};
