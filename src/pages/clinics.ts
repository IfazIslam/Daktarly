import { clinicCard } from "../components/clinicCard";
import { loadClinicSummaries } from "../reviews";
import type { Summary } from "../reviews";
import { doctorsAt, getCachedCatalog, loadCatalog } from "../catalog";
import type { Catalog } from "../catalog";
import type { Clinic } from "../clinicsData";

interface Entry {
  clinic: Clinic;
  doctorCount: number;
  specialties: string[];
  haystack: string;
}

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const entries = (catalog: Catalog): Entry[] =>
  catalog.clinics
    .map((clinic) => {
      const docs = doctorsAt(catalog, clinic.id);
      const specialties = [...new Set(docs.map((d) => d.specialty))].sort();
      return {
        clinic,
        doctorCount: docs.length,
        specialties,
        haystack: norm(`${clinic.name} ${clinic.area} ${clinic.kind} ${specialties.join(" ")}`),
      };
    })
    .sort((a, b) => b.doctorCount - a.doctorCount || a.clinic.name.localeCompare(b.clinic.name));

const card = (e: Entry, rating?: Summary): string =>
  clinicCard(
    e.clinic,
    e.doctorCount
      ? `${e.doctorCount} ${e.doctorCount === 1 ? "doctor" : "doctors"} · ${e.specialties.slice(0, 3).join(", ")}${e.specialties.length > 3 ? " and more" : ""}`
      : "No doctors listed yet",
    rating,
  );

export const renderClinics = (): string => {
  const cached = getCachedCatalog();
  const cachedEntries = cached ? entries(cached) : [];
  const cardsHtml = cachedEntries.length
    ? cachedEntries.map((e) => card(e)).join("")
    : `<p class="dr-empty">Loading hospitals &amp; clinics…</p>`;
  const headSub = cachedEntries.length
    ? `${cachedEntries.length} verified hospitals &amp; clinics`
    : `Sample hospitals for now`;

  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>Hospitals &amp; clinics</h1>
    <p class="lead">Find a hospital or clinic in Dhaka, see its doctors and when it is open.</p>
  </header>

  <form class="cl-search" id="cl-search" role="search" autocomplete="off">
    <div class="field">
      <label class="field-label" for="cl-q">Search</label>
      <input id="cl-q" name="q" type="text" placeholder="Hospital, area or specialty" />
    </div>
  </form>

  <div class="dr-results-head cl-head">
    <h2 id="cl-title">Hospitals &amp; clinics</h2>
    <p>${headSub}</p>
  </div>
  <div class="cl-grid" id="cl-results" aria-live="polite">${cardsHtml}</div>
</div>`;
};

export const initClinics = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#cl-search")!;
  const input = form.querySelector<HTMLInputElement>("#cl-q")!;
  const grid = document.querySelector<HTMLElement>("#cl-results")!;
  const title = document.querySelector<HTMLElement>("#cl-title")!;
  const cached = getCachedCatalog();
  let all: Entry[] = cached ? entries(cached) : [];
  let ratings = new Map<string, Summary>();

  const paint = (): void => {
    const tokens = norm(input.value).split(" ").filter(Boolean);
    const found = all.filter((e) => tokens.every((t) => e.haystack.includes(t)));
    title.textContent = tokens.length
      ? `${found.length} ${found.length === 1 ? "match" : "matches"}`
      : `${found.length} hospitals and clinics`;
    grid.innerHTML = found.length
      ? found.map((e) => card(e, ratings.get(e.clinic.id))).join("")
      : `<p class="dr-empty">No hospital or clinic matches that search. Try another name, area or specialty.</p>`;
  };

  form.addEventListener("submit", (e) => e.preventDefault());
  input.addEventListener("input", paint);

  void loadCatalog().then((catalog) => {
    if (!grid.isConnected) return;
    all = entries(catalog);
    paint();
    // Ratings come from patient reviews.
    void loadClinicSummaries()
      .then((m) => {
        ratings = m;
        paint();
      })
      .catch(() => undefined);
  });

  return () => undefined;
};
