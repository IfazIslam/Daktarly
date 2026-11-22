import { icons } from "./icons";
import { openSearchWithQuery } from "./components/search";
import { img } from "./images";
import { getCachedCatalog, loadCatalog } from "./catalog";

export const formatCompact = (n: number): string => {
  if (n >= 1_000_000_000) {
    const v = n / 1_000_000_000;
    return `${v % 1 === 0 ? v : Math.floor(v * 10) / 10}B`;
  }
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${v % 1 === 0 ? v : Math.floor(v * 10) / 10}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${v % 1 === 0 ? v : Math.floor(v * 10) / 10}K`;
  }
  return String(Math.floor(n));
};

const getInitialStats = () => {
  const cat = getCachedCatalog();
  const hospitals = cat ? cat.clinics.length : 1;
  const doctors = cat ? cat.doctors.length : 0;
  const patients = cat ? cat.doctors.reduce((sum, d) => sum + (d.treated || (d.reviews ? d.reviews * 12 : 0)), 0) : 0;
  return { hospitals, doctors, patients, wait: 12 };
};

const statBlock = (id: string, value: number, label: string): string => `
<div class="stat-card" data-stat="${id}" data-count="${value}">
  <div class="stat-card-glow"></div>
  <span class="stat-number" data-value="${value}">${formatCompact(value)}${value >= 1000 ? "+" : ""}</span>
  <span class="stat-label">${label}</span>
</div>`;

const renderHero = (): string => `
<section class="hero-redesign" aria-label="Daktarly Healthcare">
  <!-- Subtle crossfading background images with soft faded theme -->
  <div class="hero-bg-carousel" id="hero-bg-carousel" aria-hidden="true">
    <div class="hbc-slide is-active" data-bg-slide="0">${img(1, "hbc-img")}</div>
    <div class="hbc-slide" data-bg-slide="1">${img(2, "hbc-img")}</div>
    <div class="hbc-slide" data-bg-slide="2">${img(3, "hbc-img")}</div>
    <div class="hbc-slide" data-bg-slide="3">${img(4, "hbc-img")}</div>
    <div class="hbc-slide" data-bg-slide="4">${img(5, "hbc-img")}</div>
    <div class="hbc-overlay"></div>
  </div>
  <div class="hero-ambient-glow"></div>
  <div class="wrap hero-wrap">
    <div class="hero-grid">
      <div class="hero-copy">
        <div class="hero-badge">
          <span class="hero-badge-text">Verified Specialists · Real-Time Token Queue</span>
        </div>

        <h1 class="hero-title">
          Healthcare when you need it.<br />
          <span class="hero-title-gradient">Simple, fast, and personal.</span>
        </h1>

        <p class="hero-lead">
          Connect with trusted doctors and hospital clinics across Dhaka. Track your live queue token from your phone, and get intelligent health guidance at any hour.
        </p>

        <form class="hero-search-card" id="hero-search-form" autocomplete="off">
          <div class="hero-search-field">
            <span class="hero-search-icon">${icons.search}</span>
            <input
              class="hero-search-input"
              id="hero-search-input"
              type="search"
              placeholder="Search by doctor, specialty, hospital or symptom..."
              aria-label="Search doctors and services"
            />
            <button class="hero-search-btn" type="submit" aria-label="Search">
              <span class="hero-btn-text">Find</span>
              <span class="hero-btn-icon">${icons.arrowRight}</span>
            </button>
          </div>
          <div class="hero-tags">
            <span class="hero-tags-label">Popular:</span>
            <button type="button" class="hero-tag" data-tag="Cardiology">Cardiology</button>
            <button type="button" class="hero-tag" data-tag="Medicine">Medicine</button>
            <button type="button" class="hero-tag" data-tag="Pediatrics">Pediatrics</button>
            <button type="button" class="hero-tag" data-tag="Neurology">Neurology</button>
            <button type="button" class="hero-tag" data-tag="Dermatology">Dermatology</button>
          </div>
        </form>

        <div class="hero-cta-group">
          <a class="btn btn--solid hero-primary-btn" href="#/doctors">
            <span class="btn-inner">
              <span class="btn-text">Browse All Doctors</span>
              <span class="btn-arrow">${icons.arrowRight}</span>
            </span>
          </a>
          <a class="btn btn--ghost hero-secondary-btn" href="#/chat">
            <span class="btn-inner">
              <span class="btn-text">Consult AI Assistant</span>
              <span class="btn-arrow">${icons.chat}</span>
            </span>
          </a>
        </div>
      </div>

      <div class="hero-visual" aria-hidden="true">
        <div class="hero-card-stack">
          <!-- Main Preview Card -->
          <div class="hero-preview-card hero-preview-card--main">
            <div class="hpc-header">
              <div class="hpc-avatar">
                <span class="hpc-avatar-inner">${icons.stethoscope}</span>
              </div>
              <div class="hpc-info">
                <strong>Dr. Sarah Rahman</strong>
                <span>Cardiology Specialist · Square Hospital</span>
              </div>
              <span class="hpc-verified">${icons.check}</span>
            </div>
            <div class="hpc-body">
              <div class="hpc-meta-row">
                <span class="hpc-chip"><span class="hpc-chip-icon">${icons.star}</span> 4.9 (184 reviews)</span>
                <span class="hpc-chip hpc-chip--live"><span class="hpc-pulse"></span> Live Queue Active</span>
              </div>
              <div class="hpc-queue-box">
                <div class="hpc-token-badge">
                  <span>Current Token</span>
                  <strong>#14</strong>
                </div>
                <div class="hpc-queue-status">
                  <span class="hpc-est-label">Estimated Wait</span>
                  <span class="hpc-est-time">~12 minutes</span>
                </div>
              </div>
            </div>
            <div class="hpc-footer">
              <a href="#/doctors" class="hpc-btn">Book Next Slot ${icons.arrowRight}</a>
            </div>
          </div>

          <!-- Floating Badge 1 -->
          <div class="hero-float-badge hero-float-badge--top">
            <div class="hfb-copy">
              <strong>Smart Queue</strong>
              <span>Zero waiting room stress</span>
            </div>
          </div>

          <!-- Floating Badge 2 -->
          <div class="hero-float-badge hero-float-badge--bottom">
            <div class="hfb-copy">
              <strong>AI Triage Ready</strong>
              <span>Symptom check in 60s</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>`;

const renderStats = (): string => {
  const s = getInitialStats();
  return `
<section class="stats-ribbon" aria-label="Daktarly Platform Highlights">
  <div class="wrap">
    <div class="stats-grid">
      ${statBlock("hospitals", s.hospitals, "Partner Hospitals")}
      ${statBlock("doctors", s.doctors, "Verified Specialists")}
      ${statBlock("patients", s.patients, "Patients Served")}
      <div class="stat-card" data-stat="wait">
        <div class="stat-card-glow"></div>
        <span class="stat-number" id="stat-wait-num">${Math.round(s.wait)} min</span>
        <span class="stat-label">Average Wait Time</span>
      </div>
    </div>
  </div>
</section>`;
};

const renderServices = (): string => `
<section class="home-services" id="services" aria-labelledby="services-title">
  <div class="wrap">
    <div class="section-head text-center">
      <span class="section-tag">Core Services</span>
      <h2 class="section-title" id="services-title">Everything you need for your family's care</h2>
      <p class="section-subtitle">Daktarly unites doctors, diagnostic clinics, real-time queues, and health guidance in one frictionless platform.</p>
    </div>

    <div class="services-grid">
      <a class="service-card" href="#/doctors">
        <div class="svc-card-content">
          <h3>Doctor Appointments</h3>
          <p>Browse verified specialists by hospital, department, or date. Reserve confirmed slots with instant token generation.</p>
          <span class="svc-card-link">Browse Specialists</span>
        </div>
      </a>

      <a class="service-card" href="#/clinics">
        <div class="svc-card-content">
          <h3>Hospitals & Clinics</h3>
          <p>Explore trusted partner healthcare centers across Dhaka, check specialty departments, patient reviews, and facilities.</p>
          <span class="svc-card-link">View Hospitals</span>
        </div>
      </a>

      <a class="service-card" href="#/chat">
        <div class="svc-card-content">
          <h3>AI Health Assistant</h3>
          <p>Describe what you are experiencing. Get guided recommendations on the right doctor to see and questions to ask.</p>
          <span class="svc-card-link">Chat with Assistant</span>
        </div>
      </a>

      <div class="service-card service-card--install" data-open-install>
        <div class="svc-card-content">
          <h3>Mobile Web Application</h3>
          <p>Install Daktarly directly to your iPhone or Android home screen. Check appointment alerts without any store download.</p>
          <button class="svc-card-btn" type="button">Add to Home Screen</button>
        </div>
      </div>
    </div>
  </div>
</section>`;

const renderFeatures = (): string => `
<section class="home-highlights" id="why-daktarly" aria-labelledby="highlights-title">
  <div class="wrap">
    <div class="section-head">
      <span class="section-tag">Why Daktarly</span>
      <h2 class="section-title" id="highlights-title">Designed around the patient experience</h2>
      <p class="section-subtitle">No long clinic queues, no confusion. Healthcare streamlined for your everyday life.</p>
    </div>

    <div class="highlights-grid">
      <div class="hl-item">
        <h3>Verified Medical Experts</h3>
        <p>Every listed doctor is BMDC registered with verified qualifications, hospital affiliations, and transparent consultation fees.</p>
      </div>

      <div class="hl-item">
        <h3>Real-Time Live Queue</h3>
        <p>Track your token number live on your phone. Arrive right when the doctor is ready for you, saving hours of clinic waiting.</p>
      </div>

      <div class="hl-item">
        <h3>Seamless Digital Records</h3>
        <p>Your appointment tokens, doctor suggestions, and history stay organized in your private account, accessible at any time.</p>
      </div>

      <div class="hl-item">
        <h3>Personalized Health Care</h3>
        <p>Tailored recommendations based on your age and health history, helping you choose the most suitable care sooner.</p>
      </div>
    </div>
  </div>
</section>`;

const renderSteps = (): string => `
<section class="home-steps" id="steps" aria-labelledby="steps-title">
  <div class="wrap">
    <div class="section-head text-center">
      <span class="section-tag">How It Works</span>
      <h2 class="section-title" id="steps-title">Three steps to your appointment</h2>
      <p class="section-subtitle">Experience a modern healthcare journey from search to consultation.</p>
    </div>

    <div class="steps-flow">
      <div class="step-card">
        <span class="step-badge">Step 1</span>
        <div class="step-icon">${icons.search}</div>
        <h3>Search & Select</h3>
        <p>Find doctors by specialty, symptoms, hospital, or location. Compare ratings and consultation fees with full transparency.</p>
      </div>

      <div class="step-card">
        <span class="step-badge">Step 2</span>
        <div class="step-icon">${icons.token}</div>
        <h3>Instant Token Booking</h3>
        <p>Choose your preferred date and slot. Get an instant verified token with live queue tracking right on your mobile screen.</p>
      </div>

      <div class="step-card">
        <span class="step-badge">Step 3</span>
        <div class="step-icon">${icons.check}</div>
        <h3>Visit & Follow Up</h3>
        <p>Meet your doctor on schedule, view test recommendations, and manage all your family's health checkups seamlessly.</p>
      </div>
    </div>
  </div>
</section>`;

const renderInstallBanner = (): string => `
<section class="home-install-banner" id="app" aria-label="Mobile App Install">
  <div class="wrap">
    <div class="install-banner-box">
      <div class="ibb-content">
        <span class="ibb-tag">Progressive Web App</span>
        <h2>Keep Daktarly on your Home Screen</h2>
        <p>Add Daktarly directly to your iPhone or Android phone. Instant launch, live token monitoring, zero storage footprint, and no app store logins needed.</p>
        <div class="ibb-actions">
          <button class="btn btn--solid ibb-btn" type="button" data-open-install>
            <span class="btn-inner">
              <span class="btn-text">Install or Share Web App</span>
              <span class="btn-arrow">${icons.share}</span>
            </span>
          </button>
          <a class="btn btn--ghost ibb-btn-ghost" href="#/chat">
            <span class="btn-inner">
              <span class="btn-text">Ask Health Assistant</span>
              <span class="btn-arrow">${icons.chat}</span>
            </span>
          </a>
        </div>
      </div>
      <div class="ibb-visual">
        <div class="ibb-phone-mockup">
          <div class="ipm-screen">
            <div class="ipm-top-bar">
              <span class="ipm-dot"></span>
              <span class="ipm-dot"></span>
              <span class="ipm-dot"></span>
            </div>
            <div class="ipm-body">
              <div class="ipm-token-card">
                <span class="ipm-label">Live Token</span>
                <span class="ipm-token-num">#08</span>
                <span class="ipm-doc">Dr. Sarah Rahman</span>
              </div>
              <div class="ipm-chat-bubble">
                How can I help you today?
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>`;

export const renderHome = (): string => `
  ${renderHero()}
  ${renderStats()}
  ${renderServices()}
  ${renderFeatures()}
  ${renderSteps()}
  ${renderInstallBanner()}
`;

export const initHome = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#hero-search-form");
  const input = document.querySelector<HTMLInputElement>("#hero-search-input");

  const submitSearch = (query: string): void => {
    const q = query.trim();
    if (!q) return;
    openSearchWithQuery(q);
  };

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (input) submitSearch(input.value);
  });

  document.querySelectorAll<HTMLButtonElement>(".hero-tag").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.tag || btn.textContent || "";
      if (input) input.value = tag;
      submitSearch(tag);
    });
  });

  // Dynamic catalog platform highlights
  void loadCatalog().then((cat) => {
    const hospitals = cat.clinics.length;
    const doctors = cat.doctors.length;
    const patients = cat.doctors.reduce((sum, d) => sum + (d.treated || (d.reviews ? d.reviews * 12 : 0)), 0);
    const wait = 12; // integer minutes

    const updateCard = (id: string, val: number) => {
      const card = document.querySelector<HTMLElement>(`.stat-card[data-stat="${id}"]`);
      if (!card) return;
      card.dataset.count = String(val);
      const numEl = card.querySelector<HTMLElement>(".stat-number");
      if (numEl) {
        numEl.dataset.value = String(val);
        numEl.textContent = `${formatCompact(val)}${val >= 1000 ? "+" : ""}`;
      }
    };

    updateCard("hospitals", hospitals);
    updateCard("doctors", doctors);
    updateCard("patients", patients);
    const waitNum = document.querySelector<HTMLElement>("#stat-wait-num");
    if (waitNum) waitNum.textContent = `${Math.round(wait)} min`;
  });

  // Animated counters
  const statCards = document.querySelectorAll<HTMLElement>(".stat-card[data-count]");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target as HTMLElement;
        const numEl = target.querySelector<HTMLElement>(".stat-number");
        const count = parseInt(target.dataset.count || "0", 10);
        if (numEl && count > 0) {
          let current = 0;
          const step = Math.max(1, Math.floor(count / 30));
          const interval = setInterval(() => {
            current += step;
            if (current >= count) {
              current = count;
              clearInterval(interval);
            }
            numEl.textContent = `${formatCompact(current)}${count >= 1000 ? "+" : ""}`;
          }, 25);
        }
        observer.unobserve(target);
      });
    }, { threshold: 0.2 });

    statCards.forEach((c) => observer.observe(c));
  }

  // Background crossfading carousel
  const bgSlides = document.querySelectorAll<HTMLElement>("#hero-bg-carousel .hbc-slide");
  let bgCurrent = 0;
  let bgTimer: any = null;

  if (bgSlides.length > 1) {
    bgTimer = setInterval(() => {
      bgSlides[bgCurrent]?.classList.remove("is-active");
      bgCurrent = (bgCurrent + 1) % bgSlides.length;
      bgSlides[bgCurrent]?.classList.add("is-active");
    }, 5500);
  }

  return () => {
    if (bgTimer) clearInterval(bgTimer);
  };
};
