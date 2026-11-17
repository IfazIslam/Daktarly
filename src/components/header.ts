import { icons } from "../icons";
import { org } from "../config";
import { routes, currentRoute } from "../router";
import { button } from "./button";

export const renderHeader = (): string => `
<header class="site-header">
  <div class="topbar">
    <div class="contact">
      <a class="contact-item contact-phone" href="tel:${org.phoneHref}">${icons.phone}<span>${org.phone}</span></a>
      <a class="contact-item" href="mailto:${org.email}">${icons.mail}<span>${org.email}</span></a>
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
    <a class="back-link btn btn--ghost" id="back-link" href="#/chat"><span class="btn-inner"><span class="back-icon">${icons.arrowLeft}</span><span class="btn-text">Back</span></span></a>
    <a class="logo" href="#/home">Daktarly</a>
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
      <button class="search-btn" type="button" id="search-open" aria-label="Search doctors and services" aria-haspopup="dialog">${icons.search}</button>
      ${button("Book Appointment", "#/doctors", "solid")}
    </div>
  </div>
  <div class="mega" id="mega" aria-label="Page sections" inert></div>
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
