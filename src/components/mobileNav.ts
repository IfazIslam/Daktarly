import { icons } from "../icons";
import { currentRoute } from "../router";
import { getSession } from "../auth";
import { openAuth } from "./auth";

export const renderMobileNav = (): string => `
<nav class="mobile-nav" id="mobile-nav" aria-label="Mobile Navigation">
  <div class="mobile-nav-inner">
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
  const path = currentRoute().path;
  const session = getSession();
  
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

  document.querySelectorAll<HTMLElement>(".mobile-nav-item[data-mobile-route]").forEach((item) => {
    const route = item.dataset.mobileRoute;
    const isActive = route === activeKey;
    item.classList.toggle("is-active", isActive);
    if (isActive) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  const accountLink = document.querySelector<HTMLAnchorElement>("#mobile-account-link");
  if (accountLink) {
    if (session) {
      accountLink.setAttribute("href", "#/appointments");
      accountLink.querySelector(".mobile-nav-label")!.textContent = session.firstName || "Account";
    } else {
      accountLink.setAttribute("href", "#/login");
      accountLink.querySelector(".mobile-nav-label")!.textContent = "Log In";
    }
  }
};

export const initMobileNav = (): void => {
  const accountLink = document.querySelector<HTMLAnchorElement>("#mobile-account-link");
  accountLink?.addEventListener("click", (e) => {
    if (!getSession()) {
      e.preventDefault();
      openAuth("login");
    }
  });

  updateActiveMobileNav();
};
