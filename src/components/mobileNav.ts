import { icons } from "../icons";
import { currentRoute } from "../router";
import { getSession } from "../auth";
import { openAuth } from "./auth";

export const renderMobileNav = (): string => `
<nav class="mobile-nav" id="mobile-nav" aria-label="Mobile Navigation">
  <div class="mobile-nav-inner" id="mobile-nav-inner">
    <a class="mobile-nav-item" href="#/home" data-mobile-route="home">
      <span class="mobile-nav-icon-wrap">${icons.home}</span>
      <span class="mobile-nav-label">Home</span>
    </a>
    <a class="mobile-nav-item" href="#/doctors" data-mobile-route="doctors">
      <span class="mobile-nav-icon-wrap">${icons.stethoscope}</span>
      <span class="mobile-nav-label">Doctors</span>
    </a>
    <a class="mobile-nav-item" href="#/clinics" data-mobile-route="clinics">
      <span class="mobile-nav-icon-wrap">${icons.hospital}</span>
      <span class="mobile-nav-label">Clinics</span>
    </a>
    <a class="mobile-nav-item" href="#/chat" data-mobile-route="chat">
      <span class="mobile-nav-icon-wrap">${icons.chat}</span>
      <span class="mobile-nav-label">AI Chat</span>
    </a>
    <a class="mobile-nav-item" href="#/hotline" data-mobile-route="hotline">
      <span class="mobile-nav-icon-wrap">${icons.phone}</span>
      <span class="mobile-nav-label">Hotline</span>
    </a>
    <a class="mobile-nav-item" href="#/appointments" data-mobile-route="account" id="mobile-account-link">
      <span class="mobile-nav-icon-wrap">${icons.user}</span>
      <span class="mobile-nav-label">Account</span>
    </a>
  </div>
</nav>`;

export const updateActiveMobileNav = (): void => {
  const inner = document.querySelector<HTMLElement>("#mobile-nav-inner");
  if (!inner) return;

  const session = getSession();
  const role = session?.role;
  const hash = location.hash.split("?")[0] || "#/home";
  const sub = hash.split("/")[2] || "";

  if (role === "doctor_admin") {
    const isHome = hash === "#/staff" || hash === "#/staff/home";
    const isQueue = sub === "queue";
    const isPatient = sub === "patient";
    const isProfile = sub === "admin" || sub === "dashboard";

    inner.innerHTML = `
      <a class="mobile-nav-item${isHome ? " is-active" : ""}" href="#/staff" data-mobile-route="stf-home">
        <span class="mobile-nav-icon-wrap">${icons.home}</span>
        <span class="mobile-nav-label">Home</span>
      </a>
      <a class="mobile-nav-item${isQueue ? " is-active" : ""}" href="#/staff/queue" data-mobile-route="stf-queue">
        <span class="mobile-nav-icon-wrap">${icons.clock}</span>
        <span class="mobile-nav-label">Queue</span>
      </a>
      <a class="mobile-nav-item${isPatient ? " is-active" : ""}" href="#/staff/patient" data-mobile-route="stf-patient">
        <span class="mobile-nav-icon-wrap">${icons.user}</span>
        <span class="mobile-nav-label">Patient</span>
      </a>
      <a class="mobile-nav-item${isProfile ? " is-active" : ""}" href="#/staff/admin" data-mobile-route="stf-profile">
        <span class="mobile-nav-icon-wrap">${icons.shield}</span>
        <span class="mobile-nav-label">Profile</span>
      </a>
    `;
    return;
  }

  if (role === "hospital_admin") {
    const isHome = hash === "#/staff" || hash === "#/staff/home" || hash === "#/staff/hospital";
    const isDashboard = sub === "dashboard";
    const isDoctors = sub === "doctors";
    const isFind = sub === "find";
    const isEdit = sub === "admin" || sub === "edit";

    inner.innerHTML = `
      <a class="mobile-nav-item${isHome ? " is-active" : ""}" href="#/staff" data-mobile-route="hsp-home">
        <span class="mobile-nav-icon-wrap">${icons.hospital}</span>
        <span class="mobile-nav-label">Hospital</span>
      </a>
      <a class="mobile-nav-item${isDashboard ? " is-active" : ""}" href="#/staff/dashboard" data-mobile-route="hsp-dashboard">
        <span class="mobile-nav-icon-wrap">${icons.clock}</span>
        <span class="mobile-nav-label">Dashboard</span>
      </a>
      <a class="mobile-nav-item${isDoctors ? " is-active" : ""}" href="#/staff/doctors" data-mobile-route="hsp-doctors">
        <span class="mobile-nav-icon-wrap">${icons.stethoscope}</span>
        <span class="mobile-nav-label">Doctors</span>
      </a>
      <a class="mobile-nav-item${isFind ? " is-active" : ""}" href="#/staff/find" data-mobile-route="hsp-find">
        <span class="mobile-nav-icon-wrap">${icons.search}</span>
        <span class="mobile-nav-label">Find Doctors</span>
      </a>
      <a class="mobile-nav-item${isEdit ? " is-active" : ""}" href="#/staff/admin" data-mobile-route="hsp-edit">
        <span class="mobile-nav-icon-wrap">${icons.pen}</span>
        <span class="mobile-nav-label">Edit Details</span>
      </a>
    `;
    return;
  }

  // Patient / Visitor
  const path = currentRoute().path;
  let activeKey = "home";
  if (path === "home" || path === "welcome" || path === "appHome") {
    activeKey = "home";
  } else if (path === "doctors" || path === "doctor") {
    activeKey = "doctors";
  } else if (path === "clinics" || path === "clinic") {
    activeKey = "clinics";
  } else if (path === "chat") {
    activeKey = "chat";
  } else if (path === "hotline") {
    activeKey = "hotline";
  } else if (["appointments", "appointment", "profile", "dashboard", "staff", "admin"].includes(path)) {
    activeKey = "account";
  }

  inner.innerHTML = `
    <a class="mobile-nav-item${activeKey === "home" ? " is-active" : ""}" href="#/home" data-mobile-route="home">
      <span class="mobile-nav-icon-wrap">${icons.home}</span>
      <span class="mobile-nav-label">Home</span>
    </a>
    <a class="mobile-nav-item${activeKey === "doctors" ? " is-active" : ""}" href="#/doctors" data-mobile-route="doctors">
      <span class="mobile-nav-icon-wrap">${icons.stethoscope}</span>
      <span class="mobile-nav-label">Doctors</span>
    </a>
    <a class="mobile-nav-item${activeKey === "clinics" ? " is-active" : ""}" href="#/clinics" data-mobile-route="clinics">
      <span class="mobile-nav-icon-wrap">${icons.hospital}</span>
      <span class="mobile-nav-label">Clinics</span>
    </a>
    <a class="mobile-nav-item${activeKey === "chat" ? " is-active" : ""}" href="#/chat" data-mobile-route="chat">
      <span class="mobile-nav-icon-wrap">${icons.chat}</span>
      <span class="mobile-nav-label">AI Chat</span>
    </a>
    <a class="mobile-nav-item${activeKey === "hotline" ? " is-active" : ""}" href="#/hotline" data-mobile-route="hotline">
      <span class="mobile-nav-icon-wrap">${icons.phone}</span>
      <span class="mobile-nav-label">Hotline</span>
    </a>
    <a class="mobile-nav-item${activeKey === "account" ? " is-active" : ""}" href="${session ? "#/appointments" : "#/login"}" data-mobile-route="account" id="mobile-account-link">
      <span class="mobile-nav-icon-wrap">${icons.user}</span>
      <span class="mobile-nav-label">${session ? session.firstName || "Account" : "Log In"}</span>
    </a>
  `;

  const accountLink = inner.querySelector<HTMLAnchorElement>("#mobile-account-link");
  accountLink?.addEventListener("click", (e) => {
    if (!getSession()) {
      e.preventDefault();
      openAuth("login");
    }
  });
};

export const initMobileNav = (): void => {
  updateActiveMobileNav();
};
