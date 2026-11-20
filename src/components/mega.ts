import { aboutFaqs } from "../content";

interface MegaLink {
  label: string;
  href: string;
  blurb?: string;
}

interface MegaGroup {
  heading?: string;
  links: MegaLink[];
}

const data: Record<string, MegaGroup[]> = {
  home: [
    {
      heading: "Explore Daktarly",
      links: [
        { label: "Doctor Appointments", href: "#/doctors", blurb: "500+ BMDC verified specialists across Dhaka" },
        { label: "Chambers & Hospitals", href: "#/clinics", blurb: "Leading multi-specialty clinics and diagnostic centers" },
        { label: "Live Queue & Serial", href: "#/home/steps", blurb: "Real-time token queue tracking with zero waiting" },
        { label: "Emergency Hotline", href: "#/hotline", blurb: "24/7 verified urgent medical assistance" },
      ],
    },
    {
      heading: "Healthcare Platform",
      links: [
        { label: "Core Healthcare Services", href: "#/home/services", blurb: "Instant booking, lab reports and digital records" },
        { label: "Why Choose Daktarly", href: "#/home/why-daktarly", blurb: "Verified doctors, transparent fees and patient reviews" },
        { label: "AI Care Companion", href: "#/chat", blurb: "Symptom triage and personalized doctor recommendations" },
        { label: "Install Mobile App", href: "#/home/app", blurb: "Installable PWA for iOS & Android devices" },
      ],
    },
  ],
  services: [
    {
      heading: "Patient Solutions",
      links: [
        { label: "Appointment Booking", href: "#/services/booking", blurb: "Direct chamber scheduling without phone queues" },
        { label: "Live Queue Tracking", href: "#/services/live-queue", blurb: "Real-time token countdown before arriving" },
        { label: "Hospitals & Doctors Directory", href: "#/services/doctors", blurb: "Verified specialist chambers and OPD slots" },
        { label: "Ratings & Patient Reviews", href: "#/services/ratings", blurb: "Authentic feedback from verified visits" },
      ],
    },
    {
      heading: "Care Infrastructure",
      links: [
        { label: "How Daktarly Works", href: "#/services/how-it-works", blurb: "4-step seamless healthcare journey" },
        { label: "Gemini AI Health Companion", href: "#/services/chat", blurb: "Smart symptom triage and medical referrals" },
        { label: "Hospital & Clinic Portal", href: "#/services/partners", blurb: "Unified administrative management for doctors" },
      ],
    },
  ],
  community: [
    {
      links: [
        { label: "Why a community", href: "#/community/why" },
        { label: "Ground rules", href: "#/community/rules" },
        { label: "What you will find", href: "#/community/topics" },
        { label: "Join in", href: "#/community/join" },
      ],
    },
  ],
  about: [
    {
      heading: "The article",
      links: [
        { label: "Why we started", href: "#/about/why-we-started" },
        { label: "What we are building", href: "#/about/what-we-build" },
        { label: "How we keep it trustworthy", href: "#/about/trust" },
        { label: "Where we are today", href: "#/about/today" },
      ],
    },
    {
      heading: "Common questions",
      links: aboutFaqs.map((f, i) => ({ label: f.q, href: `#/about/faq-${i}` })),
    },
  ],
};

const renderGroups = (groups: MegaGroup[]): string =>
  `<div class="mega-inner">${groups
    .map(
      (g) => `
    <div class="mega-group">
      ${g.heading ? `<p class="mega-heading">${g.heading}</p>` : ""}
      <div class="mega-links">
        ${g.links
          .map(
            (l) =>
              `<a class="mega-link" href="${l.href}"><span class="mega-label">${l.label}</span>${
                l.blurb ? `<span class="mega-blurb">${l.blurb}</span>` : ""
              }</a>`,
          )
          .join("")}
      </div>
    </div>`,
    )
    .join("")}</div>`;

// Hovering a page in the navbar drops a preview of that page's sections (with 1.3s deliberate hover delay).
export const initMega = (): void => {
  const mega = document.querySelector<HTMLElement>("#mega")!;
  const backdrop = document.querySelector<HTMLElement>("#mega-backdrop");
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".nav-link")];
  let timer = 0;
  let openTimer = 0;
  let current = "";

  const close = (): void => {
    window.clearTimeout(timer);
    window.clearTimeout(openTimer);
    mega.classList.remove("is-open");
    document.body.classList.remove("has-mega-open");
    mega.inert = true;
    current = "";
  };

  const open = (route: string): void => {
    window.clearTimeout(timer);
    window.clearTimeout(openTimer);
    const groups = data[route];
    // Signed-in patients have an app home, not the introduction, so there is nothing to preview.
    if (!groups || (route === "home" && document.body.classList.contains("is-app"))) return close();
    if (route !== current) {
      current = route;
      mega.innerHTML = renderGroups(groups);
    }
    mega.inert = false;
    mega.classList.add("is-open");
    document.body.classList.add("has-mega-open");
  };

  const scheduleOpen = (route: string): void => {
    window.clearTimeout(timer);
    window.clearTimeout(openTimer);
    // Responsive hover delay: deliberate and fast without accidental flickering
    if (mega.classList.contains("is-open")) {
      open(route);
    } else {
      openTimer = window.setTimeout(() => open(route), 650);
    }
  };

  const scheduleClose = (): void => {
    window.clearTimeout(openTimer);
    window.clearTimeout(timer);
    timer = window.setTimeout(close, 380);
  };

  links.forEach((link) => {
    const route = link.dataset.route!;
    link.addEventListener("mouseenter", () => scheduleOpen(route));
    link.addEventListener("focus", () => scheduleOpen(route));
    link.addEventListener("mouseleave", () => {
      window.clearTimeout(openTimer);
      scheduleClose();
    });
    link.addEventListener("click", close);
  });

  mega.addEventListener("mouseenter", () => {
    window.clearTimeout(timer);
    window.clearTimeout(openTimer);
  });
  mega.addEventListener("mouseleave", scheduleClose);
  mega.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a")) close();
  });
  backdrop?.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
};
