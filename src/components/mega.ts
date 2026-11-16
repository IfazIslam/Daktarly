import { aboutFaqs } from "../content";
import { serviceSections } from "../pages/services";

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
      links: [
        { label: "Highlights", href: "#/home", blurb: "What Daktarly offers at a glance" },
        { label: "About Daktarly", href: "#/home/about-daktarly", blurb: "Who we are, in numbers" },
        { label: "Why Daktarly", href: "#/home/why-daktarly", blurb: "Why people choose us" },
        { label: "Diagnosis", href: "#/home/diagnosis", blurb: "From consultation to results" },
        { label: "Tests", href: "#/home/test", blurb: "Test from where you are" },
        { label: "Healthcare anywhere", href: "#/home/anytime", blurb: "Care at any hour" },
      ],
    },
  ],
  services: [
    {
      links: serviceSections.map(([id, label]) => ({ label, href: `#/services/${id}` })),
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

// Hovering a page in the navbar drops a preview of that page's sections (cropped in from the top).
export const initMega = (): void => {
  const mega = document.querySelector<HTMLElement>("#mega")!;
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".nav-link")];
  let timer = 0;
  let current = "";

  const close = (): void => {
    window.clearTimeout(timer);
    mega.classList.remove("is-open");
    mega.inert = true;
    current = "";
  };

  const open = (route: string): void => {
    window.clearTimeout(timer);
    const groups = data[route];
    // Signed-in patients have an app home, not the introduction, so there is nothing to preview.
    if (!groups || (route === "home" && document.body.classList.contains("is-app"))) return close();
    if (route !== current) {
      current = route;
      mega.innerHTML = renderGroups(groups);
    }
    mega.inert = false;
    mega.classList.add("is-open");
  };

  const scheduleClose = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(close, 220);
  };

  links.forEach((link) => {
    const route = link.dataset.route!;
    link.addEventListener("mouseenter", () => open(route));
    link.addEventListener("focus", () => open(route));
    link.addEventListener("mouseleave", scheduleClose);
    link.addEventListener("click", close);
  });
  mega.addEventListener("mouseenter", () => window.clearTimeout(timer));
  mega.addEventListener("mouseleave", scheduleClose);
  mega.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
};
