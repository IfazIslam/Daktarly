import { getSession } from "../auth";
import { isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { renderReco } from "../components/recoSection";
import { esc } from "../components/doctorCard";
import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import { loadClinicSummaries } from "../reviews";
import type { Summary } from "../reviews";

// The home page for signed-in patients: it acts like an app, not an introduction.
// The introduction (what Daktarly offers) is still available at #/welcome and from the footer.

const greeting = (): string => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const actions = [
  { href: "#/doctors/find", title: "Find a doctor", text: "Search by place, date, hospital or name", icon: icons.stethoscope },
  { href: "#/clinics", title: "Hospitals & clinics", text: "Browse hospitals, their doctors and reviews", icon: icons.hospital },
  { href: "#/appointments", title: "My appointments", text: "Your tokens and upcoming visits", icon: icons.calendar },
  { href: "#/chat", title: "Ask the assistant", text: "Describe how you feel and get guidance", icon: icons.spark },
];

export const renderAppHome = (): string => {
  const p = getSession();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return `
<section class="app-hero">
  <div class="wrap">
    <p class="app-date">${today}</p>
    <h1 class="app-hello">${greeting()}, <span class="cx-name">${esc(p?.firstName ?? "")}</span></h1>
    <p class="lead">What care do you need today?</p>
    <nav class="qa" aria-label="Quick actions">
      ${actions
        .map(
          (a) =>
            `<a class="qa-item" href="${a.href}">
              <span class="qa-icon-wrap">${a.icon}</span>
              <span class="qa-content">
                <span class="qa-title">${a.title}${icons.arrowRight}</span>
                <span class="qa-text">${a.text}</span>
              </span>
            </a>`,
        )
        .join("")}
    </nav>
  </div>
</section>

<section class="app-next" id="app-next">
  <div class="wrap">
    <div class="dr-results-head"><h2>Your next appointment</h2><p><a class="text-link" href="#/appointments">All appointments</a></p></div>
    <p class="dr-empty">Loading…</p>
  </div>
</section>

<section class="dr-reco" id="app-reco" hidden></section>`;
};

const nextCard = (a: Appointment): string => `
<div class="ap-next">
  <div class="tok tok--small"><span>Token</span><strong>${a.token}</strong></div>
  <div class="ap-main">
    <strong><a href="#/appointment/${esc(a.id)}">${esc(a.doctorName)}</a></strong>
    <span>${esc(a.specialty)} · ${esc(a.hospital)}</span>
    <span>${esc(whenText(a))}</span>
  </div>
  <a class="ulink" href="#/appointment/${esc(a.id)}"><span>View</span>${icons.arrowRight}</a>
</div>`;

export const initAppHome = (): (() => void) => {
  const next = document.querySelector<HTMLElement>("#app-next .wrap")!;
  const reco = document.querySelector<HTMLElement>("#app-reco")!;
  let ratings = new Map<string, Summary>();

  void myAppointments()
    .then((all) => {
      if (!next.isConnected) return;
      const upcoming = all.filter((a) => isUpcoming(a))[0];
      const head = next.querySelector(".dr-results-head")!.outerHTML;
      next.innerHTML =
        head +
        (upcoming
          ? nextCard(upcoming)
          : `<p class="dr-empty">You have no upcoming appointments. <a class="text-link" href="#/doctors/find">Find a doctor</a> to book one.</p>`);
    })
    .catch(() => {
      next.querySelector(".dr-empty")!.textContent = "Your appointments could not be loaded right now.";
    });

  void loadCatalog().then((catalog) => {
    const session = getSession();
    if (!reco.isConnected || !session) return;
    reco.hidden = false;
    reco.innerHTML = renderReco(session, catalog, ratings);
    void loadClinicSummaries()
      .then((m) => {
        ratings = m;
        if (reco.isConnected) reco.innerHTML = renderReco(session, catalog, ratings);
      })
      .catch(() => undefined);
  });

  return () => undefined;
};
