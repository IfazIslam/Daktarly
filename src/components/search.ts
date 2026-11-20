import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import type { Catalog } from "../catalog";
import { esc, doctorAvatar } from "./doctorCard";
import type { Doctor } from "../doctorsData";
import type { Clinic } from "../clinicsData";
import { clinicPhoto } from "./clinicCard";
import { getSession } from "../auth";
import { recommend } from "../recommend";

export const renderSearch = (): string => `
<div class="search-layer" id="search-layer" inert>
  <div class="search-backdrop" data-close></div>
  <section class="search-panel" role="dialog" aria-modal="true" aria-label="Search Daktarly">
    <!-- Liquid Water Wave Fill Header -->
    <div class="search-water-accent" aria-hidden="true">
      <div class="swa-wave swa-wave--back"></div>
      <div class="swa-wave swa-wave--front"></div>
    </div>

    <!-- Top Search Input Bar -->
    <div class="search-header-bar">
      <form class="search-form" id="search-form" autocomplete="off">
        <div class="search-input-row">
          <div class="search-input-box">
            <span class="sib-icon">${icons.search}</span>
            <input
              class="search-input"
              id="search-input"
              type="search"
              name="q"
              placeholder="Search by specialist name, symptoms, hospital or clinic..."
              aria-label="Search specialists, hospitals, services"
              autocomplete="off"
              spellcheck="false"
            />
            <button class="search-clear-btn" id="search-clear-btn" type="button" aria-label="Clear search" hidden>
              ${icons.close}
            </button>
          </div>

          <button class="search-close-btn" type="button" aria-label="Close search" data-close>
            <kbd class="scb-kbd">ESC</kbd>
            <span class="scb-icon">${icons.close}</span>
          </button>
        </div>

        <!-- Settings & Scope Options Right Under the Search Bar -->
        <div class="search-settings-bar">
          <div class="search-scope-group">
            <span class="ssg-label">Scope:</span>
            <label class="scope-pill"><input type="checkbox" name="doctors" checked /><span>Specialists</span></label>
            <label class="scope-pill"><input type="checkbox" name="hospitals" checked /><span>Hospitals</span></label>
            <label class="scope-pill"><input type="checkbox" name="services" checked /><span>Services</span></label>
          </div>
          <div class="search-quick-tags">
            <span class="sqt-label">Trending:</span>
            <button class="quick-tag-btn" type="button" data-tag="Cardiology">Cardiology</button>
            <button class="quick-tag-btn" type="button" data-tag="Medicine">Medicine</button>
            <button class="quick-tag-btn" type="button" data-tag="Pediatrics">Pediatrics</button>
            <button class="quick-tag-btn" type="button" data-tag="Neurology">Neurology</button>
            <button class="quick-tag-btn" type="button" data-tag="Square Hospital">Square</button>
          </div>
        </div>
      </form>
    </div>

    <!-- Main Scrollable Body -->
    <div class="search-body-scroll" id="search-body-scroll">
      <!-- State 1: Active Live Results (hidden when query is empty) -->
      <div class="search-live-container" id="search-live-container" hidden>
        <ul class="search-results" id="search-results" aria-live="polite"></ul>
        <div class="search-results-footer">
          <span>Press <kbd>Enter</kbd> to explore all results in doctor directory</span>
        </div>
      </div>

      <!-- State 2: Idle Default / Recommendations & Visited Searches (shown when query is empty) -->
      <div class="search-idle-container" id="search-idle-container">
        <!-- Top Recommended Specialists (Personalized via Patient Profile or Top Rated) -->
        <div class="search-reco-section">
          <div class="srs-head">
            <div class="srs-title-wrap">
              <span class="srs-badge" id="srs-badge">Top Verified</span>
              <h3 class="srs-title" id="srs-title">Recommended Specialists for You</h3>
            </div>
            <span class="srs-subtitle" id="srs-subtitle">Personalized based on profile data &amp; verified patient reviews</span>
          </div>
          <div class="search-reco-grid" id="search-reco-grid"></div>
        </div>

        <!-- Visited & Recent Searches (Algorithm / History on Bottom) -->
        <div class="search-history-section" id="search-history-section">
          <div class="shs-head">
            <span class="shs-title">Visited &amp; Recent Searches</span>
            <button class="shs-clear-btn" id="search-clear-history" type="button">Clear History</button>
          </div>
          <div class="search-history-pills" id="search-history-pills"></div>
        </div>
      </div>
    </div>
  </section>
</div>`;

const doctorMatches = (doctors: Doctor[], query: string): Doctor[] => {
  const tokens = query.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 1);
  if (!tokens.length) return [];
  return doctors
    .map((doctor) => {
      const name = `${doctor.name} ${doctor.specialty} ${doctor.hospital} ${doctor.area} ${doctor.degrees} ${doctor.keywords.join(" ")} ${doctor.treats.join(" ")}`.toLowerCase();
      const words = name.split(/[^a-z0-9]+/).filter(Boolean);
      let score = 0;
      for (const token of tokens) {
        if (words.some((word) => word === token)) score += 5;
        else if (words.some((word) => word.startsWith(token) || token.startsWith(word))) score += 3;
        else if (name.includes(token)) score += 1;
      }
      return { doctor, score, matched: tokens.filter((token) => words.some((word) => word.includes(token))).length };
    })
    .filter((x) => x.score > 0 && x.matched > 0)
    .sort((a, b) => b.matched - a.matched || b.score - a.score || b.doctor.rating - a.doctor.rating)
    .slice(0, 6)
    .map((x) => x.doctor);
};

const tokensOf = (value: string): string[] =>
  value.toLowerCase().match(/[a-z0-9]+/g)?.filter((token) => token.length > 1) ?? [];

const matchScore = (query: string, haystack: string): number => {
  const tokens = tokensOf(query);
  const words = tokensOf(haystack);
  if (!tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    const match =
      words.find((word) => word === token) ??
      words.find((word) => word.startsWith(token) || token.startsWith(word)) ??
      words.find((word) => word.includes(token) || token.includes(word));
    if (!match) return 0;
    score += match === token ? 5 : 2;
  }
  return score;
};

const clinicMatches = (clinics: Clinic[], query: string): Clinic[] =>
  clinics
    .map((clinic) => ({
      clinic,
      score: matchScore(
        query,
        `${clinic.name} ${clinic.kind} ${clinic.area} ${clinic.address} ${clinic.services.join(" ")} ${clinic.treatments.join(" ")}`,
      ),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.clinic);

const serviceDoctorMatches = (doctors: Doctor[], query: string): Array<{ doctor: Doctor; service: string }> =>
  doctors
    .flatMap((doctor) =>
      doctor.treats.map((service) => ({
        doctor,
        service,
        score: matchScore(query, `${service} ${doctor.specialty} ${doctor.keywords.join(" ")}`),
      })),
    )
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.doctor.rating - a.doctor.rating)
    .slice(0, 5);

const serviceClinicMatches = (clinics: Clinic[], query: string): Array<{ clinic: Clinic; service: string }> =>
  clinics
    .flatMap((clinic) =>
      [...clinic.services, ...clinic.treatments].map((service) => ({
        clinic,
        service,
        score: matchScore(query, service),
      })),
    )
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

// Visited search terms algorithm & persistence
const RECENT_KEY = "daktarly_visited_searches";
const DEFAULT_VISITED = ["Cardiology", "Square Hospital", "Pediatrics", "Dhanmondi", "Neurology", "Medicine"];

const getVisitedSearches = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_VISITED;
  } catch {
    return DEFAULT_VISITED;
  }
};

const saveVisitedSearch = (term: string): void => {
  const q = term.trim();
  if (!q || q.length < 2) return;
  try {
    const current = getVisitedSearches().filter((x) => x.toLowerCase() !== q.toLowerCase());
    current.unshift(q);
    localStorage.setItem(RECENT_KEY, JSON.stringify(current.slice(0, 8)));
  } catch {}
};

let triggerOpenSearch: ((query?: string) => void) | null = null;

export const openSearchWithQuery = (query?: string): void => {
  if (triggerOpenSearch) {
    triggerOpenSearch(query);
  } else {
    const layer = document.querySelector<HTMLElement>("#search-layer");
    const input = document.querySelector<HTMLInputElement>("#search-input");
    if (layer && input) {
      layer.inert = false;
      layer.classList.add("is-open");
      if (query !== undefined) {
        input.value = query;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      input.focus({ preventScroll: true });
    }
  }
};

export const initSearch = (): void => {
  const layer = document.querySelector<HTMLElement>("#search-layer")!;
  const openBtn = document.querySelector<HTMLButtonElement>("#search-open");
  const form = document.querySelector<HTMLFormElement>("#search-form")!;
  const input = form.querySelector<HTMLInputElement>("#search-input")!;
  const clearBtn = document.querySelector<HTMLButtonElement>("#search-clear-btn")!;
  const liveContainer = document.querySelector<HTMLElement>("#search-live-container")!;
  const idleContainer = document.querySelector<HTMLElement>("#search-idle-container")!;
  const results = document.querySelector<HTMLUListElement>("#search-results")!;
  const recoBadge = document.querySelector<HTMLElement>("#srs-badge")!;
  const recoTitle = document.querySelector<HTMLElement>("#srs-title")!;
  const recoSubtitle = document.querySelector<HTMLElement>("#srs-subtitle")!;
  const recoGrid = document.querySelector<HTMLElement>("#search-reco-grid")!;
  const historyPills = document.querySelector<HTMLElement>("#search-history-pills")!;
  const clearHistoryBtn = document.querySelector<HTMLButtonElement>("#search-clear-history")!;

  let catalog: Catalog | null = null;
  let doctors: Doctor[] = [];
  let clinics: Clinic[] = [];
  let catalogReady = false;
  let searchVersion = 0;

  // Render visited searches pills in history block
  const renderHistory = (): void => {
    const items = getVisitedSearches();
    if (!items.length) {
      historyPills.innerHTML = `<span class="sh-empty">No recent searches yet</span>`;
      return;
    }
    historyPills.innerHTML = items
      .map(
        (term) => `
        <button class="history-pill" type="button" data-term="${esc(term)}">
          <span class="hp-icon">${icons.clock}</span>
          <span class="hp-text">${esc(term)}</span>
        </button>`,
      )
      .join("");
  };

  // Render top recommended specialists: personalized if profile answers exist, or top reviews
  const renderRecommendations = (): void => {
    if (!catalogReady || !doctors.length) return;
    const session = getSession();
    let displayDoctors: Array<{ doctor: Doctor; why?: string }> = [];

    if (session && catalog) {
      const reco = recommend(session, catalog);
      if (reco && reco.doctors.length) {
        recoBadge.textContent = "Personalized Match";
        recoTitle.textContent = "Recommended Specialists for You";
        const patientName = [session.firstName, session.lastName].filter(Boolean).join(" ") || "you";
        recoSubtitle.textContent = `Personalized for ${esc(patientName)} based on health profile answers (${esc(reco.focus.join(", "))})`;
        displayDoctors = reco.doctors.slice(0, 4).map((r) => ({
          doctor: r.doctor,
          why: r.why?.[0] || "Health Profile Match",
        }));
      }
    }

    if (!displayDoctors.length) {
      recoBadge.textContent = "Top Verified";
      recoTitle.textContent = "Top Recommended Medical Specialists";
      recoSubtitle.textContent = "Dhaka's highest rated BMDC verified specialists with transparent reviews";
      const sorted = doctors
        .slice()
        .sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)
        .slice(0, 4);
      displayDoctors = sorted.map((d) => ({
        doctor: d,
        why: d.rating >= 4.8 ? "Top Rated Specialist" : "Verified Specialist",
      }));
    }

    recoGrid.innerHTML = displayDoctors
      .map(({ doctor, why }) => `
      <a class="reco-doctor-card" href="#/doctor/${encodeURIComponent(doctor.id)}" data-close>
        <div class="rdc-avatar">
          ${doctorAvatar(doctor, false, 80)}
        </div>
        <div class="rdc-info">
          <div class="rdc-name-row">
            <strong class="rdc-name">${esc(doctor.name)}</strong>
            <span class="rdc-rating">★ ${doctor.rating.toFixed(1)}</span>
          </div>
          <span class="rdc-specialty">${esc(doctor.specialty)} · ${esc(doctor.hospital)}</span>
          <span class="rdc-badge">${esc(why || "Recommended")}</span>
        </div>
      </a>`)
      .join("");
  };

  void loadCatalog().then((cat) => {
    catalog = cat;
    doctors = cat.doctors;
    clinics = cat.clinics;
    catalogReady = true;
    renderRecommendations();
    if (input.value.trim()) run();
  });

  const open = (query?: string): void => {
    layer.inert = false;
    layer.classList.add("is-open");
    renderHistory();
    renderRecommendations();
    if (openBtn) {
      openBtn.classList.add("is-active");
    }
    if (query !== undefined) {
      input.value = query;
      run();
    } else {
      if (!input.value.trim()) {
        liveContainer.hidden = true;
        idleContainer.hidden = false;
        clearBtn.hidden = true;
      } else {
        run();
      }
    }
    window.setTimeout(() => input.focus({ preventScroll: true }), 50);
  };

  triggerOpenSearch = open;

  const close = (): void => {
    layer.classList.remove("is-open");
    layer.inert = true;
    if (openBtn) {
      openBtn.classList.remove("is-active");
      openBtn.focus({ preventScroll: true });
    }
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

    if (!query) {
      results.innerHTML = "";
      liveContainer.hidden = true;
      idleContainer.hidden = false;
      clearBtn.hidden = true;
      return;
    }

    liveContainer.hidden = false;
    idleContainer.hidden = true;
    clearBtn.hidden = false;

    if (!scope.doctors && !scope.hospitals && !scope.services) {
      return message("Choose specialists, hospitals or services to search.");
    }

    if ((scope.doctors || scope.hospitals || scope.services) && !catalogReady) {
      return message("Searching verified database…");
    }

    const linkedDoctors = doctors.map((doctor) => ({
      ...doctor,
      hospital: doctor.hospital || clinics.find((clinic) => clinic.id === doctor.clinicId)?.name || "",
    }));

    const foundDoctors = scope.doctors ? doctorMatches(linkedDoctors, query) : [];
    const foundClinics = scope.hospitals ? clinicMatches(clinics, query) : [];
    const serviceDoctors = scope.services ? serviceDoctorMatches(linkedDoctors, query) : [];
    const serviceClinics = scope.services ? serviceClinicMatches(clinics, query) : [];

    if (!foundDoctors.length && !foundClinics.length && !serviceDoctors.length && !serviceClinics.length) {
      return message("No matching specialists, hospitals or services found. Try another keyword or specialty.");
    }

    const doctorRow = (doctor: Doctor, tag = "Specialist", detail = "") => `
      <li><a class="result" href="#/doctor/${encodeURIComponent(doctor.id)}" data-close data-save-query="${esc(query)}">
        <span class="result-thumb">${doctorAvatar(doctor, false, 80)}</span>
        <span class="result-main">
          <span class="result-name">${esc(doctor.name)} <span class="search-rating">★ ${doctor.rating.toFixed(1)}</span></span>
          <span class="result-detail">${esc([doctor.specialty, doctor.hospital, detail].filter(Boolean).join(" · "))}</span>
        </span>
        <span class="result-tag">${tag}</span>
      </a></li>`;

    const clinicRow = (clinic: Clinic, tag = "Hospital", detail = "") => `
      <li><a class="result" href="#/clinic/${encodeURIComponent(clinic.id)}" data-close data-save-query="${esc(query)}">
        <span class="result-thumb">${clinicPhoto(clinic)}</span>
        <span class="result-main">
          <span class="result-name">${esc(clinic.name)}</span>
          <span class="result-detail">${esc([clinic.kind, clinic.area, clinic.address, detail].filter(Boolean).join(" · "))}</span>
        </span>
        <span class="result-tag">${tag}</span>
      </a></li>`;

    const doctorRows = foundDoctors.map((doctor) => doctorRow(doctor));
    const clinicRows = foundClinics.map((clinic) => clinicRow(clinic));
    const serviceDoctorRows = serviceDoctors.map(({ doctor, service }) => doctorRow(doctor, "Service", service));
    const serviceClinicRows = serviceClinics.map(({ clinic, service }) => clinicRow(clinic, "Service", service));

    if (version !== searchVersion) return;
    results.innerHTML = [...doctorRows, ...clinicRows, ...serviceDoctorRows, ...serviceClinicRows].join("");
  };

  openBtn?.addEventListener("click", () => open());

  // Click outside to close or close buttons
  layer.addEventListener("click", (e) => {
    const target = e.target as Element;
    if (target.closest("[data-close]")) {
      const saveQ = target.closest<HTMLElement>("[data-save-query]")?.dataset.saveQuery;
      if (saveQ) saveVisitedSearch(saveQ);
      close();
    }
  });

  // Global Ctrl+K / Cmd+K and Escape
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (layer.classList.contains("is-open")) close();
      else open();
    } else if (e.key === "Escape" && layer.classList.contains("is-open")) {
      close();
    }
  });

  // Clear query button
  clearBtn.addEventListener("click", () => {
    input.value = "";
    input.focus();
    run();
  });

  // Quick trending tags click
  layer.querySelectorAll<HTMLButtonElement>(".quick-tag-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tag!;
      input.value = tag;
      saveVisitedSearch(tag);
      run();
    });
  });

  // Visited searches click
  historyPills.addEventListener("click", (e) => {
    const pill = (e.target as Element).closest<HTMLButtonElement>(".history-pill");
    if (!pill) return;
    const term = pill.dataset.term!;
    input.value = term;
    saveVisitedSearch(term);
    run();
  });

  // Clear search history
  clearHistoryBtn.addEventListener("click", () => {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {}
    renderHistory();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;
    saveVisitedSearch(query);
    close();
    location.hash = `#/doctors/find?q=${encodeURIComponent(query)}`;
  });

  form.addEventListener("input", run);
};
