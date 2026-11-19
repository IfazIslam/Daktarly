import { icons } from "../icons";
import { search as searchServices } from "../data";
import { loadCatalog } from "../catalog";
import { esc } from "./doctorCard";
import type { Doctor } from "../doctorsData";

export const renderSearch = (): string => `
<div class="search-layer" id="search-layer" inert>
  <div class="search-backdrop" data-close></div>
  <section class="search-panel" role="dialog" aria-modal="true" aria-labelledby="search-title">
    <button class="search-close" type="button" aria-label="Close search" data-close>${icons.close}</button>
    <div class="search-inner">
      <h2 class="search-title" id="search-title">How can we help you?</h2>
      <form class="search-form" id="search-form" autocomplete="off">
        <input class="search-input" type="search" name="q" placeholder="Try a doctor's name, specialty or symptom" aria-label="What can we search for you?" />
        <fieldset class="search-scope">
          <legend>Search in</legend>
          <label class="check"><input type="checkbox" name="doctors" checked /><span>Doctors</span></label>
          <label class="check"><input type="checkbox" name="services" checked /><span>Services</span></label>
        </fieldset>
      </form>
      <ul class="search-results" id="search-results" aria-live="polite"></ul>
      <p class="search-enter-hint">Press Enter to view all matching doctors</p>
    </div>
  </section>
</div>`;

const doctorMatches = (doctors: Doctor[], query: string): Doctor[] => {
  const tokens = query.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 1);
  if (!tokens.length) return [];
  return doctors.map((doctor) => {
    const name = `${doctor.name} ${doctor.specialty} ${doctor.hospital} ${doctor.area} ${doctor.degrees} ${doctor.keywords.join(" ")} ${doctor.treats.join(" ")}`.toLowerCase();
    const words = name.split(/[^a-z0-9]+/).filter(Boolean);
    let score = 0;
    for (const token of tokens) {
      if (words.some((word) => word === token)) score += 5;
      else if (words.some((word) => word.startsWith(token) || token.startsWith(word))) score += 3;
      else if (name.includes(token)) score += 1;
    }
    return { doctor, score, matched: tokens.filter((token) => words.some((word) => word.includes(token))).length };
  }).filter((x) => x.score > 0 && x.matched > 0)
    .sort((a, b) => b.matched - a.matched || b.score - a.score || b.doctor.rating - a.doctor.rating)
    .slice(0, 5).map((x) => x.doctor);
};

export const initSearch = (): void => {
  const layer = document.querySelector<HTMLElement>("#search-layer")!;
  const openBtn = document.querySelector<HTMLButtonElement>("#search-open")!;
  const form = document.querySelector<HTMLFormElement>("#search-form")!;
  const input = form.querySelector<HTMLInputElement>(".search-input")!;
  const results = document.querySelector<HTMLUListElement>("#search-results")!;
  let doctors: Doctor[] = [];
  let catalogReady = false;
  let databaseAvailable = false;
  let searchVersion = 0;

  void loadCatalog().then((catalog) => {
    databaseAvailable = catalog.source === "database";
    doctors = databaseAvailable ? catalog.doctors : [];
    catalogReady = true;
    if (input.value.trim()) run();
  });

  const open = (): void => {
    layer.inert = false;
    layer.classList.add("is-open");
    input.focus({ preventScroll: true });
  };
  const close = (): void => {
    layer.classList.remove("is-open");
    layer.inert = true;
    openBtn.focus({ preventScroll: true });
  };
  const message = (text: string): void => {
    results.innerHTML = "";
    const li = document.createElement("li");
    li.className = "search-note";
    li.textContent = text;
    results.append(li);
  };

  const run = (): void => {
    const version = ++searchVersion;
    const data = new FormData(form);
    const scope = { doctors: data.has("doctors"), services: data.has("services") };
    const query = String(data.get("q") ?? "").trim();
    if (!scope.doctors && !scope.services) return message("Choose doctors, services or both to search.");
    if (!query) { results.innerHTML = ""; return; }
    if (scope.doctors && !catalogReady) { message("Searching doctors in the database…"); return; }
    if (scope.doctors && catalogReady && !databaseAvailable && !scope.services) {
      message("The doctor database is unavailable right now. Please try again shortly.");
      return;
    }

    const foundDoctors = scope.doctors && databaseAvailable ? doctorMatches(doctors, query) : [];
    const foundServices = scope.services ? searchServices(query, { doctors: false, services: true }) : [];
    if (!foundDoctors.length && !foundServices.length) return message("No match in the doctor database yet. Try a doctor's name, specialty or symptom.");
    const doctorRows = foundDoctors.map((doctor) => `
      <li><a class="result" href="#/doctor/${encodeURIComponent(doctor.id)}" data-close>
        <span class="result-main"><span class="result-name">${esc(doctor.name)} <span class="search-rating">★ ${doctor.rating.toFixed(1)}</span></span><span class="result-detail">${esc(doctor.specialty)} · ${esc(doctor.hospital)}</span></span><span class="result-tag">Doctor</span>
      </a></li>`);
    const serviceRows = foundServices.map((item) => `
      <li><a class="result" href="${item.href}" data-close><span class="result-main"><span class="result-name">${esc(item.name)}</span><span class="result-detail">${esc(item.detail)}</span></span><span class="result-tag">Service</span></a></li>`);
    if (version !== searchVersion) return;
    results.innerHTML = [...doctorRows, ...serviceRows].join("");
  };

  openBtn.addEventListener("click", open);
  layer.addEventListener("click", (e) => { if ((e.target as Element).closest("[data-close]")) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && layer.classList.contains("is-open")) close();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;
    close();
    location.hash = `#/doctors/find?q=${encodeURIComponent(query)}`;
  });
  form.addEventListener("input", run);
};
