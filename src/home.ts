import { button } from "./components/button";
import { stats } from "./config";
import { img } from "./images";

const INTERVAL_MS = 6500;

const slides = [
  {
    title: "Healthcare anytime, anywhere",
    text: "Let us take care of your health. Talk to a doctor, book a test or visit a partner hospital whenever you need us.",
    label: "Explore",
    href: "#/services",
  },
  {
    title: "Find the right doctor, fast",
    text: "Browse verified specialists, compare availability and book your visit in a few minutes.",
    label: "Book Appointment",
    href: "#/services/booking",
  },
  {
    title: "Tests without the wait",
    text: "Book lab tests and health checks near you, and get the results in your account.",
    label: "Book a Test",
    href: "#/services/booking",
  },
  {
    title: "One plan for the whole family",
    text: "Membership plans that cover checkups, consultations and tests for everyone at home.",
    label: "See our services",
    href: "#/services",
  },
  {
    title: "Care that comes to you",
    text: "Order medicines, schedule a home sample pickup or chat with a doctor from your phone.",
    label: "Order Now",
    href: "#/services/booking",
  },
];

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

const statBlock = (value: number, label: string): string =>
  `<div class="stat"><span class="stat-number" data-value="${value}">${compact.format(0)}</span><span class="stat-label">${label}</span></div>`;

interface Feature {
  title: string;
  text: string;
  theme: boolean;
  buttons: { label: string; href: string }[];
  stats?: boolean;
}

const features: Feature[] = [
  {
    title: "About Daktarly",
    text: "Daktarly connects patients with trusted hospitals and registered doctors, so booking care, getting tested and following up all happen in one place.",
    theme: false,
    stats: true,
    buttons: [
      { label: "Learn more", href: "#/about" },
      { label: "Book Appointment", href: "#/services/booking" },
    ],
  },
  {
    title: "Why Daktarly",
    text: "Verified doctors, clear pricing and appointments that fit your day. No queues and no guesswork, and your health records stay with you.",
    theme: true,
    buttons: [{ label: "Meet our doctors", href: "#/services/doctors" }],
  },
  {
    title: "Diagnosis you can trust",
    text: "From a first consultation to detailed lab work, our partner hospitals and labs help you understand what is going on and what to do next.",
    theme: false,
    buttons: [
      { label: "Book a Test", href: "#/services/booking" },
      { label: "See our services", href: "#/services" },
    ],
  },
  {
    title: "Test from where you are",
    text: "Order tests online, visit a nearby partner lab or schedule a sample pickup at home. Results arrive in your Daktarly account.",
    theme: true,
    buttons: [{ label: "Order Now", href: "#/services/booking" }],
  },
  {
    title: "Healthcare anytime, anywhere",
    text: "Chat with a doctor, renew a prescription or ask a question at any hour. Daktarly is with you wherever you are.",
    theme: false,
    buttons: [
      { label: "Start a chat", href: "#/services/chat" },
      { label: "Book Appointment", href: "#/services/booking" },
    ],
  },
];

const renderHero = (): string => `
<section class="hero" aria-roledescription="carousel" aria-label="Daktarly highlights">
  <div class="hero-slides">
    ${slides
      .map(
        (s, i) => `
      <div class="slide${i === 0 ? " is-active" : ""}" data-slide="${i}">
        ${img(i + 1, "slide-img")}
        <div class="slide-shade"></div>
        <div class="slide-copy">
          <h1>${s.title}</h1>
          <p>${s.text}</p>
          ${button(s.label, s.href, "solid")}
        </div>
      </div>`,
      )
      .join("")}
  </div>
  <button class="hero-arrow hero-arrow--prev" type="button" aria-label="Previous highlight" data-hero-step="-1">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
  </button>
  <button class="hero-arrow hero-arrow--next" type="button" aria-label="Next highlight" data-hero-step="1">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
  </button>
  <div class="hero-previews">
    ${slides
      .map(
        (s, i) => `
      <button class="preview${i === 0 ? " is-active" : ""}" type="button" data-preview="${i}" aria-label="Show: ${s.title}">
        <span class="preview-bar"><span class="preview-fill"></span></span>
      </button>`,
      )
      .join("")}
  </div>
</section>`;

// Deliberate variety: some photos are larger and slightly off-grid (scale, shift as % of the photo).
const placements = [
  { scale: 1.12, dx: 2, dy: -5 },
  { scale: 1, dx: -3, dy: 4 },
  { scale: 1.06, dx: 3, dy: 3 },
  { scale: 1.08, dx: -2, dy: -4 },
  { scale: 1, dx: 4, dy: 5 },
];

const featureIds = ["about-daktarly", "why-daktarly", "diagnosis", "test", "anytime"];

const renderFeatures = (): string =>
  features
    .map((f, i) => {
      const flip = i % 2 === 1;
      const variant = f.theme ? "light" : "solid";
      const buttons = f.buttons
        .map((b, j) => button(b.label, b.href, f.theme ? "light" : j === 0 ? "solid" : "ghost"))
        .join("");
      return `
<section class="feature${f.theme ? " feature--theme" : ""}${flip ? " feature--flip" : ""}${i > 0 ? " feature--big" : ""}" data-variant="${variant}" data-section="${featureIds[i]}">
  <div class="feature-inner">
    <div class="feature-copy">
      <h2>${f.title}</h2>
      <p>${f.text}</p>
      ${
        f.stats
          ? `<div class="stats">${statBlock(stats.hospitals, "Hospitals connected")}${statBlock(stats.doctors, "Doctors registered")}${statBlock(stats.patients, "Patients served")}</div>`
          : ""
      }
      <div class="feature-actions">${buttons}</div>
    </div>
    <div class="feature-media" style="--scale:${placements[i].scale};--dx:${placements[i].dx}%;--dy:${placements[i].dy}%">
      ${f.theme ? '<span class="feature-band"></span>' : ""}
      <div class="feature-photo">${img(i + 6, "feature-img")}</div>
    </div>
  </div>
</section>`;
    })
    .join("");

export const renderHome = (): string => `${renderHero()}${renderFeatures()}`;

export const initHome = (): (() => void) => {
  const slideEls = [...document.querySelectorAll<HTMLElement>(".slide")];
  const previewEls = [...document.querySelectorAll<HTMLButtonElement>(".preview")];
  const arrowEls = [...document.querySelectorAll<HTMLButtonElement>("[data-hero-step]")];
  let current = 0;
  let timer = 0;

  const show = (index: number): void => {
    current = (index + slideEls.length) % slideEls.length;
    slideEls.forEach((el, i) => {
      const active = i === current;
      el.classList.toggle("is-active", active);
      el.inert = !active;
    });
    previewEls.forEach((el, i) => {
      el.classList.toggle("is-active", i === current);
      if (i === current) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
  };

  const schedule = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      show(current + 1);
      schedule();
    }, INTERVAL_MS);
  };

  const previewHandlers = previewEls.map((el, i) => {
    const handler = (): void => { show(i); schedule(); };
    el.addEventListener("click", handler);
    return handler;
  });
  const arrowHandlers = arrowEls.map((el) => {
    const handler = (): void => {
      show(current + Number(el.dataset.heroStep));
      schedule();
    };
    el.addEventListener("click", handler);
    return handler;
  });

  slideEls.forEach((el, i) => (el.inert = i !== 0));
  schedule();

  // Section photos and bands are revealed with crop animations as they scroll into view.
  const photos = [...document.querySelectorAll<HTMLElement>(".feature-photo")];
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const photo = entry.target as HTMLElement;
        photo.classList.add("is-revealed");
        photo.parentElement?.querySelector(".feature-band")?.classList.add("is-revealed");
        photo.closest(".feature")?.classList.add("is-in");
        observer.unobserve(photo);
      });
    },
    { threshold: 0.2 },
  );
  photos.forEach((el) => observer.observe(el));

  // Stats count up from zero when the About section comes into view.
  const statEls = [...document.querySelectorAll<HTMLElement>(".stat-number")];
  let countRaf = 0;
  const countUp = (): void => {
    const duration = 1600;
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      statEls.forEach((el) => {
        el.textContent = compact.format(Math.round(Number(el.dataset.value) * eased));
      });
      if (t < 1) countRaf = requestAnimationFrame(step);
    };
    countRaf = requestAnimationFrame(step);
  };

  const statsEl = document.querySelector(".stats");
  const statsObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      statsObserver.disconnect();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        statEls.forEach((el) => (el.textContent = compact.format(Number(el.dataset.value))));
      } else {
        countUp();
      }
    },
    { threshold: 0.5 },
  );
  if (statsEl) statsObserver.observe(statsEl);

  // Scroll parallax: the photo drifts inside its frame (up when scrolling down), eased by smoothing.
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const offsets = new Map<HTMLElement, number>();
  let raf = 0;

  const targetFor = (el: HTMLElement): number => {
    const r = el.getBoundingClientRect();
    const d = r.top + r.height / 2 - window.innerHeight / 2;
    const max = r.height * 0.075;
    return Math.max(-max, Math.min(max, d * 0.045));
  };

  const tick = (): void => {
    let moving = false;
    photos.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -300 || r.top > window.innerHeight + 300) return;
      const from = offsets.get(el) ?? 0;
      const to = targetFor(el);
      const next = from + (to - from) * 0.1;
      if (Math.abs(to - next) > 0.05) moving = true;
      offsets.set(el, next);
      el.style.setProperty("--py", `${next.toFixed(2)}px`);
    });
    raf = moving ? requestAnimationFrame(tick) : 0;
  };

  const kick = (): void => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  if (!reduceMotion) {
    photos.forEach((el) => {
      const t = targetFor(el);
      offsets.set(el, t);
      el.style.setProperty("--py", `${t.toFixed(2)}px`);
    });
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
  }

  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
    statsObserver.disconnect();
    cancelAnimationFrame(countRaf);
    cancelAnimationFrame(raf);
    window.removeEventListener("scroll", kick);
    window.removeEventListener("resize", kick);
    previewEls.forEach((el, i) => el.removeEventListener("click", previewHandlers[i]));
    arrowEls.forEach((el, i) => el.removeEventListener("click", arrowHandlers[i]));
  };
};
