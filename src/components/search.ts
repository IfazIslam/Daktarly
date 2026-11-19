import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import { esc } from "./doctorCard";
import type { Doctor } from "../doctorsData";
import type { Clinic } from "../clinicsData";
import { avatar } from "./doctorCard";
import { clinicPhoto } from "./clinicCard";
import { photoImg } from "../cloudinary";

export const renderSearch = (): string => `
<div class="search-layer" id="search-layer" inert>
  <div class="search-backdrop" data-close></div>
  <section class="search-panel" role="dialog" aria-modal="true" aria-labelledby="search-title">
    <button class="search-close" type="button" aria-label="Close search" data-close>${icons.close}</button>
    <div class="search-inner">
      <h2 class="search-title" id="search-title">How can we help you?</h2>
      <form class="search-form" id="search-form" autocomplete="off">
        <input class="search-input" type="search" name="q" placeholder="Try a doctor, hospital, specialty or symptom" aria-label="What can we search for you?" />
        <fieldset class="search-scope">
          <legend>Search in</legend>
          <label class="check"><input type="checkbox" name="doctors" checked /><span>Doctors</span></label>
          <label class="check"><input type="checkbox" name="hospitals" checked /><span>Hospitals</span></label>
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

const tokensOf = (value: string): string[] =>
  value.toLowerCase().match(/[a-z0-9]+/g)?.filter((token) => token.length > 1) ?? [];

const matchScore = (query: string, haystack: string): number => {
  const tokens = tokensOf(query);
  const words = tokensOf(haystack);
  if (!tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    const match = words.find((word) => word === token)
      ?? words.find((word) => word.startsWith(token) || token.startsWith(word))
      ?? words.find((word) => word.includes(token) || token.includes(word));
    if (!match) return 0;
    score += match === token ? 5 : 2;
  }
  return score;
};

const clinicMatches = (clinics: Clinic[], query: string): Clinic[] =>
  clinics.map((clinic) => ({
    clinic,
    score: matchScore(query, `${clinic.name} ${clinic.kind} ${clinic.area} ${clinic.address} ${clinic.services.join(" ")} ${clinic.treatments.join(" ")}`),
  })).filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5).map((x) => x.clinic);

const serviceDoctorMatches = (doctors: Doctor[], query: string): Array<{ doctor: Doctor; service: string }> =>
  doctors.flatMap((doctor) => doctor.treats.map((service) => ({
    doctor, service, score: matchScore(query, `${service} ${doctor.specialty} ${doctor.keywords.join(" ")}`),
  }))).filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.doctor.rating - a.doctor.rating)
    .slice(0, 5);

const serviceClinicMatches = (clinics: Clinic[], query: string): Array<{ clinic: Clinic; service: string }> =>
  clinics.flatMap((clinic) => [...clinic.services, ...clinic.treatments].map((service) => ({
    clinic, service, score: matchScore(query, service),
  }))).filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

export const initSearch = (): void => {
  const layer = document.querySelector<HTMLElement>("#search-layer")!;
  const openBtn = document.querySelector<HTMLButtonElement>("#search-open")!;
  const form = document.querySelector<HTMLFormElement>("#search-form")!;
  const input = form.querySelector<HTMLInputElement>(".search-input")!;
  const results = document.querySelector<HTMLUListElement>("#search-results")!;
  let doctors: Doctor[] = [];
  let clinics: Clinic[] = [];
  let catalogReady = false;
  let databaseAvailable = false;
  let searchVersion = 0;

  void loadCatalog().then((catalog) => {
    databaseAvailable = true;
    doctors = catalog.doctors;
    clinics = catalog.clinics;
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
    const scope = { doctors: data.has("doctors"), hospitals: data.has("hospitals"), services: data.has("services") };
    const query = String(data.get("q") ?? "").trim();
    if (!scope.doctors && !scope.hospitals && !scope.services) return message("Choose doctors, hospitals or services to search.");
    if (!query) { results.innerHTML = ""; return; }
    if ((scope.doctors || scope.hospitals || scope.services) && !catalogReady) { message("Searching doctors in the database…"); return; }
    const linkedDoctors = doctors.map((doctor) => ({
      ...doctor,
      hospital: doctor.hospital || clinics.find((clinic) => clinic.id === doctor.clinicId)?.name || "",
    }));
    const foundDoctors = scope.doctors ? doctorMatches(linkedDoctors, query) : [];
    const foundClinics = scope.hospitals ? clinicMatches(clinics, query) : [];
    const serviceDoctors = scope.services ? serviceDoctorMatches(linkedDoctors, query) : [];
    const serviceClinics = scope.services ? serviceClinicMatches(clinics, query) : [];
    if (!foundDoctors.length && !foundClinics.length && !serviceDoctors.length && !serviceClinics.length)
      return message("No matching doctor, hospital or service found. Try another spelling or keyword.");
    const doctorRow = (doctor: Doctor, tag = "Doctor", detail = "") => `
      <li><a class="result" href="#/doctor/${encodeURIComponent(doctor.id)}" data-close>
        <span class="result-thumb">${doctor.photo ? photoImg(doctor.photo, { w: 112, h: 112 }) : avatar}</span>
        <span class="result-main"><span class="result-name">${esc(doctor.name)} <span class="search-rating">★ ${doctor.rating.toFixed(1)}</span></span><span class="result-detail">${esc([doctor.specialty, doctor.hospital, detail].filter(Boolean).join(" · "))}</span></span><span class="result-tag">${tag}</span>
      </a></li>`;
    const clinicRow = (clinic: Clinic, tag = "Hospital", detail = "") => `
      <li><a class="result" href="#/clinic/${encodeURIComponent(clinic.id)}" data-close>
        <span class="result-thumb">${clinicPhoto(clinic)}</span>
        <span class="result-main"><span class="result-name">${esc(clinic.name)}</span><span class="result-detail">${esc([clinic.kind, clinic.area, clinic.address, detail].filter(Boolean).join(" · "))}</span></span><span class="result-tag">${tag}</span>
      </a></li>`;
    const doctorRows = foundDoctors.map((doctor) => doctorRow(doctor));
    const clinicRows = foundClinics.map((clinic) => clinicRow(clinic));
    const serviceDoctorRows = serviceDoctors.map(({ doctor, service }) => doctorRow(doctor, "Service", service));
    const serviceClinicRows = serviceClinics.map(({ clinic, service }) => clinicRow(clinic, "Service", service));
    if (version !== searchVersion) return;
    results.innerHTML = [...doctorRows, ...clinicRows, ...serviceDoctorRows, ...serviceClinicRows].join("");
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
