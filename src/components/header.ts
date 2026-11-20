import { icons } from "../icons";
import { org } from "../config";
import { routes, currentRoute } from "../router";

export const renderHeader = (): string => `
<header class="site-header">
  <div class="topbar">
    <div class="contact">
      <a class="contact-item contact-phone" href="tel:${org.phoneHref}">
        <span class="topbar-icon-wrap">${icons.phone}</span>
        <span>${org.phone}</span>
      </a>
      <a class="contact-item" href="mailto:${org.email}">
        <span class="topbar-icon-wrap">${icons.mail}</span>
        <span>${org.email}</span>
      </a>
    </div>

    <div class="account">
      <button class="account-btn" type="button" aria-haspopup="true">
        ${icons.user}<span>My Account</span>${icons.chevron}
      </button>
      <ul class="account-menu">
        <li><a href="#/signup">Sign up</a></li>
        <li><a href="#/login">Log in</a></li>
      </ul>
    </div>
  </div>

  <div class="navbar">
    <a class="back-pill nav-pill" id="back-link" href="#/chat"><span class="back-icon">${icons.arrowLeft}</span><span>Back</span></a>
    <a class="logo" href="#/home" aria-label="Daktarly Home">Daktarly</a>
    <nav class="nav" aria-label="Main">
      ${routes
        .filter((r) => r.inNav)
        .map(
          (r) =>
            `<a class="nav-link" href="#/${r.path}" data-route="${r.path}"${r.audience ? ` data-for="${r.audience}"` : ""}>${r.label}</a>`,
        )
        .join("")}
    </nav>
    <div class="nav-actions">
      <button class="install-pill-btn nav-pill" type="button" data-open-install aria-label="Install or Share App">${icons.share}<span>Install App</span></button>
      <button class="search-bar-trigger" type="button" id="search-open" aria-label="Search doctors, hospitals, services" aria-haspopup="dialog">
        <span class="sbt-water" aria-hidden="true"></span>
        <span class="sbt-icon">${icons.search}</span>
        <span class="sbt-label">Search specialists, clinics…</span>
      </button>
      <a class="btn btn--solid btn--nav-appointment" href="#/doctors">
        <span class="btn-inner">
          <span class="btn-text">Book Appointment</span>
          <span class="btn-arrow">${icons.arrowRight}</span>
        </span>
      </a>
    </div>
  </div>
  <div class="mega" id="mega" aria-label="Page sections" inert></div>
  <div class="mega-backdrop" id="mega-backdrop" aria-hidden="true"></div>
</header>`;

export const updateActiveNav = (): void => {
  const path = currentRoute().path;
  // Doctor and hospital pages belong to "Our Doctors" in the menu.
  const signedIn = document.body.classList.contains("is-app");
  const active =
    path === "welcome"
      ? "home"
      : path === "doctor"
        ? "doctors"
        : path === "clinic"
          ? signedIn
            ? "clinics"
            : "doctors"
          : ["appointment", "reschedule"].includes(path)
            ? "appointments"
            : path === "clinics" && !signedIn
              ? "doctors"
              : path;
  document.querySelectorAll<HTMLAnchorElement>(".nav-link").forEach((link) => {
    const isActive = link.dataset.route === active;
    link.classList.toggle("is-active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
};
