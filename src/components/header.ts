import { icons } from "../icons";
import { org } from "../config";
import { routes, currentRoute } from "../router";
import { getSession } from "../auth";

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
      <button class="account-btn" type="button" aria-haspopup="true" aria-label="Profile">
        <span class="account-mobile-avatar" aria-hidden="true"></span>
        <span class="account-desktop-icon">${icons.user}</span>
        <span class="account-label">My Account</span>
        <span class="account-desktop-chevron">${icons.chevron}</span>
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

export const syncHeaderNav = (): void => {
  const session = getSession();
  const nav = document.querySelector<HTMLElement>(".site-header .nav");
  const navActions = document.querySelector<HTMLElement>(".site-header .nav-actions");
  if (!nav || !navActions) return;

  const isHospital = session?.role === "hospital_admin" || Boolean(session?.clinicId);
  const isDoctor = session?.role === "doctor_admin" && !isHospital;
  const hash = location.hash.split("?")[0] || "#/home";
  const path = currentRoute().path;
  const sub = hash.split("/")[2] || "";

  if (isDoctor) {
    // Doctor Navigation: Home, Queue, Patient View
    const isHome = path === "staff" && (!sub || sub === "home");
    const isQueue = path === "staff" && sub === "queue";
    const isPatient = path === "staff" && sub === "patient";

    nav.innerHTML = `
      <a class="nav-link${isHome ? " is-active" : ""}" href="#/staff" data-route="staff-home"${isHome ? ' aria-current="page"' : ""}>Home</a>
      <a class="nav-link${isQueue ? " is-active" : ""}" href="#/staff/queue" data-route="staff-queue"${isQueue ? ' aria-current="page"' : ""}>Queue</a>
      <a class="nav-link${isPatient ? " is-active" : ""}" href="#/staff/patient" data-route="staff-patient"${isPatient ? ' aria-current="page"' : ""}>Patient View</a>
    `;
    navActions.style.display = "flex";
    const navBookBtn = navActions.querySelector<HTMLElement>(".btn--nav-appointment");
    if (navBookBtn) navBookBtn.style.display = "none";
    nav.style.display = "flex";
    document.body.classList.add("has-staff-nav");
    document.body.classList.remove("is-focus");
  } else if (isHospital) {
    // Hospital Navigation: Home, Dashboard, List of Doctors, Find a Doctor
    const isHome = path === "staff" && (!sub || sub === "home" || sub === "hospital");
    const isDashboard = path === "staff" && sub === "dashboard";
    const isDoctors = path === "staff" && sub === "doctors";
    const isFind = path === "staff" && sub === "find";

    nav.innerHTML = `
      <a class="nav-link${isHome ? " is-active" : ""}" href="#/staff" data-route="staff-home"${isHome ? ' aria-current="page"' : ""}>Home</a>
      <a class="nav-link${isDashboard ? " is-active" : ""}" href="#/staff/dashboard" data-route="staff-dashboard"${isDashboard ? ' aria-current="page"' : ""}>Dashboard</a>
      <a class="nav-link${isDoctors ? " is-active" : ""}" href="#/staff/doctors" data-route="staff-doctors"${isDoctors ? ' aria-current="page"' : ""}>List of Doctors</a>
      <a class="nav-link${isFind ? " is-active" : ""}" href="#/staff/find" data-route="staff-find"${isFind ? ' aria-current="page"' : ""}>Find a Doctor</a>
    `;
    navActions.style.display = "flex";
    const navBookBtn = navActions.querySelector<HTMLElement>(".btn--nav-appointment");
    if (navBookBtn) navBookBtn.style.display = "none";
    nav.style.display = "flex";
    document.body.classList.add("has-staff-nav");
    document.body.classList.remove("is-focus");
  } else {
    // Patient / Visitor Navigation
    navActions.style.display = "";
    const navBookBtn = navActions.querySelector<HTMLElement>(".btn--nav-appointment");
    if (navBookBtn) navBookBtn.style.display = "";
    nav.style.display = "";
    document.body.classList.remove("has-staff-nav");
    const signedIn = Boolean(session);
    const path = currentRoute().path;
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

    nav.innerHTML = routes
      .filter((r) => r.inNav)
      .filter((r) => !r.audience || (r.audience === "in" && signedIn) || (r.audience === "out" && !signedIn))
      .map((r) => {
        const isActive = r.path === active;
        return `<a class="nav-link${isActive ? " is-active" : ""}" href="#/${r.path}" data-route="${r.path}"${isActive ? ' aria-current="page"' : ""}>${r.label}</a>`;
      })
      .join("");
  }
};

export const updateActiveNav = (): void => {
  syncHeaderNav();
};
