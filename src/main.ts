import "@fontsource-variable/manrope";
import "./style.css";
import "./theme-redesign.css";
import { renderHeader, updateActiveNav } from "./components/header";
import { renderFooter } from "./components/footer";
import { renderMobileNav, initMobileNav, updateActiveMobileNav } from "./components/mobileNav";
import { renderInstallModal, initInstallModal } from "./components/installModal";
import { renderSearch, initSearch } from "./components/search";
import { initMega } from "./components/mega";
import { initFaq } from "./components/faq";
import { renderHome, initHome } from "./home";
import { renderServices } from "./pages/services";
import { renderAbout } from "./pages/about";
import { renderCommunity } from "./pages/community";
import { renderChat, initChat } from "./pages/chat";
import { renderPartners, initPartners } from "./pages/partners";
import { renderReview, initReview } from "./pages/review";
import { renderAdminList, initAdminList } from "./pages/adminList";
import { renderStaff, initStaff } from "./pages/staff";
import { renderAuth, initAuth, openAuth } from "./components/auth";
import { renderDoctors, initDoctors } from "./pages/doctors";
import { renderFaqPage } from "./pages/faq";
import { renderDashboard, initDashboard } from "./pages/dashboard";
import { renderProfile, initProfile } from "./pages/profile";
import { renderAppHome, initAppHome } from "./pages/appHome";
import { renderAppointments, initAppointments } from "./pages/appointments";
import { renderAppointment, initAppointment } from "./pages/appointment";
import { renderReschedule, initReschedule } from "./pages/reschedule";
import { renderDoctorDetail, initDoctorDetail } from "./pages/doctorDetail";
import { renderClinics, initClinics } from "./pages/clinics";
import { renderClinicDetail, initClinicDetail } from "./pages/clinicDetail";
import { renderHotline } from "./pages/hotline";
import { initAccountMenu, initButtonPointer, initScrollbar, syncAccountMenu } from "./ui";
import { authAwarePages, currentRoute, currentSection, idPages, isFocusPage, memberPages, patientPages } from "./router";
import { getPending, getSession, isAuthReady, isStaff, startAuth } from "./auth";
import { retryPendingPhoto } from "./photos";

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `${renderHeader()}<main class="page" id="page"></main>${renderFooter()}${renderMobileNav()}${renderInstallModal()}${renderSearch()}${renderAuth()}`;

const page = document.querySelector<HTMLElement>("#page")!;
const backLink = document.querySelector<HTMLAnchorElement>("#back-link")!;

interface Page {
  render: () => string;
  init?: () => () => void;
}

// Pages with real content. Any other route shows its title for now.
const pages: Record<string, Page> = {
  // Signed-in patients get the app home; everyone else the introduction, which is also at #/welcome.
  home: {
    render: () => (getSession() ? renderAppHome() : renderHome()),
    init: () => (getSession() ? initAppHome() : initHome()),
  },
  welcome: { render: renderHome, init: initHome },
  appointments: { render: renderAppointments, init: initAppointments },
  appointment: { render: renderAppointment, init: initAppointment },
  reschedule: { render: renderReschedule, init: initReschedule },
  services: { render: renderServices },
  doctors: { render: renderDoctors, init: initDoctors },
  about: { render: renderAbout, init: initFaq },
  community: { render: renderCommunity },
  chat: { render: renderChat, init: initChat },
  partners: { render: renderPartners, init: initPartners },
  faq: { render: renderFaqPage, init: initFaq },
  dashboard: { render: renderDashboard, init: initDashboard },
  doctor: { render: renderDoctorDetail, init: initDoctorDetail },
  clinics: { render: renderClinics, init: initClinics },
  clinic: { render: renderClinicDetail, init: initClinicDetail },
  profile: { render: renderProfile, init: initProfile },
  review: { render: renderReview, init: initReview },
  staff: { render: renderStaff, init: initStaff },
  admin: { render: renderAdminList, init: initAdminList },
  hotline: { render: renderHotline },
};

let cleanup: (() => void) | null = null;
let lastPath = "";
let lastSection = "";

// The pages visited, so the Back button returns to the one before (not always the same page).
const trail: string[] = [];
let goingBack = false;

const scrollToSection = (section: string, smooth: boolean): void => {
  const target = section ? document.querySelector<HTMLElement>(`[data-section="${section}"]`) : null;
  if (target?.classList.contains("faq-item") && !target.classList.contains("is-open")) {
    target.classList.add("is-open");
    target.querySelector(".faq-q")?.setAttribute("aria-expanded", "true");
  }
  if (target) target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  else window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
};

const render = (): void => {
  // Wait until we know whether someone is signed in (Firebase answers a moment after the page loads).
  if (!isAuthReady()) return;
  let route = currentRoute();

  // #/login and #/signup open the sliding panel on top of the current page instead of a separate page.
  if (route.path === "login" || route.path === "signup") {
    openAuth(route.path);
    history.replaceState(null, "", lastPath ? `#/${lastPath}` : "#/home");
    if (lastPath) return;
    route = currentRoute();
  }

  // #/stafflogin opens the staff (doctor and hospital admin) log in on top of the current page.
  if (route.path === "stafflogin") {
    openAuth("staff");
    history.replaceState(null, "", lastPath ? `#/${lastPath}` : "#/home");
    if (lastPath) return;
    route = currentRoute();
  }

  // Doctor and hospital admins have their own panel, but can explore the public doctor directory and profiles.
  const staffCanExplore = ["doctor", "doctors", "clinic", "clinics"].includes(route.path) && ["doctor_admin", "hospital_admin"].includes(getSession()?.role ?? "");
  if (isStaff(getSession()) && patientPages.includes(route.path) && !staffCanExplore) {
    location.hash = "#/staff";
    return;
  }

  // My appointments, Dashboard and My profile are for signed-in users only.
  const signedIn = Boolean(getSession());
  if (memberPages.includes(route.path) && !signedIn) {
    location.hash = "#/home";
    return;
  }
  const section = currentSection();
  // The doctor's three tabs (Home, Queue, Patient view) have no Back button; only the pages opened from the
  // profile menu (Admin panel, Dashboard) do.
  const isStaffUser = isStaff(getSession());
  const staffTab = route.path === "staff" && isStaffUser;
  const focus = isFocusPage(route.path, signedIn) && !staffTab && !isStaffUser;

  // Same page, different section: just scroll. (A doctor or hospital page with another id is a new page.)
  const otherId = idPages.includes(route.path) && section !== lastSection;
  if (route.path === lastPath && !otherId) {
    scrollToSection(section, true);
    updateActiveNav();
    updateActiveMobileNav();
    return;
  }
  lastPath = route.path;
  lastSection = section;

  // Focus pages show only a Back button instead of the logo and menu.
  document.body.classList.toggle("is-focus", focus);
  document.body.classList.toggle("is-chat-page", route.path === "chat");
  const here = location.hash.split("?")[0];
  if (!goingBack && trail[trail.length - 1] !== here) trail.push(here);
  if (trail.length > 30) trail.shift();
  goingBack = false;
  backLink.setAttribute("href", trail.length > 1 ? trail[trail.length - 2] : "#/home");

  cleanup?.();
  cleanup = null;

  const content = pages[route.path];
  page.classList.toggle("page--full", Boolean(content));

  if (content) {
    page.innerHTML = content.render();
    cleanup = content.init?.() ?? null;
  } else {
    page.innerHTML = `<div class="stack"><h1 class="page-title">${route.label}</h1>${
      route.soon ? '<p class="soon">Coming soon</p>' : ""
    }</div>`;
  }

  page.classList.remove("page-enter");
  void page.offsetWidth; // restart the entrance animation
  page.classList.add("page-enter");

  document.title = route.path === "home" ? "Daktarly" : `${route.label} · Daktarly`;
  updateActiveNav();
  updateActiveMobileNav();
  requestAnimationFrame(() => scrollToSection(section, false));
};

initAuth();
syncAccountMenu();
window.addEventListener("online", () => void retryPendingPhoto());

// Keeps pictures and the site's files in the browser for faster loading (production only).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e) => console.warn("Service worker not started:", e));
  });
}

window.addEventListener("daktarly-auth", () => {
  syncAccountMenu();
  updateActiveMobileNav();
  void retryPendingPhoto();
  const path = currentRoute().path;
  // Logging out on a members-only page goes back to the home page.
  if (!getSession() && memberPages.includes(path)) {
    location.hash = "#/home";
    return;
  }
  // Staff who just logged in (or are on a patient page) go to their panel, unless exploring directory.
  const staffCanExplore = ["doctor", "doctors", "clinic", "clinics"].includes(path) && ["doctor_admin", "hospital_admin"].includes(getSession()?.role ?? "");
  if (isStaff(getSession()) && patientPages.includes(path) && !staffCanExplore) {
    location.hash = "#/staff";
    return;
  }
  // Pages that look different when signed in are drawn again.
  if (authAwarePages.includes(path)) {
    lastPath = "";
    render();
  }
});

// Back: return to the page visited before this one.
backLink.addEventListener("click", (e) => {
  if (trail.length < 2) return;
  e.preventDefault();
  trail.pop();
  goingBack = true;
  location.hash = trail[trail.length - 1];
});

// Log in / Sign up links open the panel without leaving the page.
document.addEventListener("click", (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[href="#/login"], a[href="#/signup"]');
  if (!link) return;
  e.preventDefault();
  openAuth(link.getAttribute("href") === "#/signup" ? "signup" : "login");
});

window.addEventListener("hashchange", render);

startAuth().then(() => {
  syncAccountMenu();
  render();
  // Hide the loading screen once the site is ready (shown at least a moment so it does not flash).
  const loader = document.getElementById("boot-loader");
  setTimeout(() => {
    loader?.classList.add("is-finishing");
    setTimeout(() => loader?.classList.add("is-done"), 380);
  }, 700);
  void retryPendingPhoto(); // a picture that was waiting for a connection
  // Signed in earlier (for example with Google) but never gave their details: ask for them now.
  if (getPending()) openAuth("complete");
});

// Clicking a link to the section you are already at should still scroll there.
document.addEventListener("click", (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#/"]');
  if (link && link.getAttribute("href") === location.hash) render();
});

// The home hero fills the screen below the header.
const header = document.querySelector<HTMLElement>(".site-header")!;
const setHeaderHeight = (): void =>
  document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
new ResizeObserver(setHeaderHeight).observe(header);
setHeaderHeight();

initMega();
// Let service-section chips reveal their soft background from the pointer position.
document.addEventListener("pointermove", (event) => {
  const target = event.target as Element | null;
  const chip = target?.closest<HTMLElement>(".chips .chip");
  const navLink = target?.closest<HTMLElement>(".site-header .nav-link, .nav-pill");
  const pointerTarget = chip ?? navLink;
  if (!pointerTarget) return;
  const rect = pointerTarget.getBoundingClientRect();
  const x = `${event.clientX - rect.left}px`;
  const y = `${event.clientY - rect.top}px`;
  if (chip) {
    chip.style.setProperty("--chip-x", x);
    chip.style.setProperty("--chip-y", y);
  }
  if (navLink) {
    navLink.style.setProperty("--nav-x", x);
    navLink.style.setProperty("--nav-y", y);
  }
});

// Doctor and hospital cards: a click anywhere on the card opens its page, except on links and buttons
// (those keep doing their own job, for example "Book now" or the hospital link on a doctor card).
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const target = e.target as Element | null;
  if (!target || target.closest("a, button, input, select, textarea, label")) return;
  const card = target.closest<HTMLElement>(".dr-card, .cl-card");
  const href = card?.querySelector<HTMLAnchorElement>("h3 a")?.getAttribute("href");
  if (!card || !href || window.getSelection()?.toString()) return;
  window.location.hash = href.replace(/^#/, "");
});

// Text boxes: the outline stroke draws itself from the exact point the pointer enters,
// runs both ways around the box and meets at the far side.
const STROKE_BOXES = ".field input, .field select, .field textarea, .rv-form textarea, .cl-search input, .filters input, .auth-panel input, .auth-view input";
document.addEventListener("pointerover", (event) => {
  const box = (event.target as Element | null)?.closest<HTMLElement>(STROKE_BOXES);
  if (!box) return;
  const from = event.relatedTarget as Node | null;
  if (from && box.contains(from)) return;
  const rect = box.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const far = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
  box.style.setProperty("--fx", `${x}px`);
  box.style.setProperty("--fy", `${y}px`);
  box.style.setProperty("--sr-max", `${Math.max(1400, Math.ceil(far) + 12)}px`);
});

document.addEventListener("focusin", (event) => {
  const box = (event.target as Element | null)?.closest<HTMLElement>(STROKE_BOXES);
  if (!box) return;
  const rect = box.getBoundingClientRect();
  const x = rect.width ? rect.width / 2 : 160;
  const y = rect.height ? rect.height / 2 : 24;
  const far = Math.hypot(x, y);
  box.style.setProperty("--fx", `${x}px`);
  box.style.setProperty("--fy", `${y}px`);
  box.style.setProperty("--sr-max", `${Math.max(1400, Math.ceil(far) + 12)}px`);
});
initButtonPointer();
initAccountMenu();
initScrollbar();
initSearch();
initMobileNav();
initInstallModal();
