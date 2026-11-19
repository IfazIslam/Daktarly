import { friendlyError } from "../auth";
import { isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { esc } from "../components/doctorCard";

const when = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

export const renderDashboard = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>Dashboard</h1>
    <p class="lead">Your upcoming appointments and the doctors and hospitals you have visited.</p>
  </header>
  <div id="db-body"><p class="dr-empty">Loading your activity…</p></div>
</div>`;

const upcomingRow = (a: Appointment): string => `
<li>
  <div><strong><a href="#/appointment/${esc(a.id)}">${esc(a.doctorName)}</a></strong><span>${esc(a.specialty)} · ${esc(a.hospital)}</span><span>${esc(whenText(a))}</span></div>
  <div class="dash-meta"><span>Token</span><span class="dash-token">${a.token}</span></div>
</li>`;

const paint = (all: Appointment[]): string => {
  const now = new Date();
  const upcoming = all.filter((a) => isUpcoming(a, now));
  // A past, uncancelled appointment counts as a visit.
  const visits = all.filter((a) => ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, now)).reverse(); // newest first

  const doctorIds = [...new Set(visits.map((v) => v.doctorId))];
  const doctors = doctorIds.map((id) => {
    const mine = visits.filter((v) => v.doctorId === id);
    return { a: mine[0], count: mine.length };
  });
  const hospitalIds = [...new Set(visits.map((v) => v.clinicId || v.hospital))];
  const hospitals = hospitalIds.map((id) => {
    const mine = visits.filter((v) => (v.clinicId || v.hospital) === id);
    return { a: mine[0], count: mine.length };
  });

  const list = (label: string, rows: string[], empty: string): string =>
    rows.length
      ? `<ul class="dash-list" tabindex="0" role="region" aria-label="${label}">${rows.join("")}</ul>`
      : `<p class="dr-empty">${empty}</p>`;

  return `
<dl class="dash-stats">
  <div><dt>Visits</dt><dd>${visits.length}</dd></div>
  <div><dt>Doctors seen</dt><dd>${doctors.length}</dd></div>
  <div><dt>Hospitals visited</dt><dd>${hospitals.length}</dd></div>
  <div><dt>Time with doctors</dt><dd>${Math.round(all.reduce((t, a) => t + (a.durationSec || 0), 0) / 60)}<small> min</small></dd></div>
</dl>

<section class="svc">
  <div class="svc-row">
    <div class="svc-head"><h2>Upcoming appointments</h2></div>
    ${list(
      "Upcoming appointments",
      upcoming.map(upcomingRow),
      `No upcoming appointments. <a class="text-link" href="#/doctors/find">Find a doctor</a> to book one.`,
    )}
  </div>
</section>

<section class="svc">
  <div class="svc-row">
    <div class="svc-head"><h2>Doctors I have seen</h2></div>
    ${list(
      "Doctors I have seen",
      doctors.map(
        (r) => `<li>
          <div><strong><a href="#/doctor/${esc(r.a.doctorId)}">${esc(r.a.doctorName)}</a></strong><span>${esc(r.a.specialty)}</span></div>
          <div class="dash-meta"><span>${plural(r.count, "visit")}</span><span>Last: ${when(r.a.date)}</span></div>
        </li>`,
      ),
      "No visits yet. The doctors you see appear here after your first appointment.",
    )}
  </div>
</section>

<section class="svc svc--last">
  <div class="svc-row">
    <div class="svc-head"><h2>Hospitals I have visited</h2></div>
    ${list(
      "Hospitals I have visited",
      hospitals.map(
        (r) => `<li>
          <div><strong>${r.a.clinicId ? `<a href="#/clinic/${esc(r.a.clinicId)}">${esc(r.a.hospital)}</a>` : esc(r.a.hospital)}</strong><span>${esc(r.a.area)}</span></div>
          <div class="dash-meta"><span>${plural(r.count, "visit")}</span><span>Last: ${when(r.a.date)}</span></div>
        </li>`,
      ),
      "No hospitals yet. They appear here after your first appointment.",
    )}
  </div>
</section>`;
};

// The lists scroll when they hold more rows than fit. A soft fade at the bottom shows there is more.
export const initDashboard = (): (() => void) => {
  const body = document.querySelector<HTMLElement>("#db-body")!;
  const listeners: { list: HTMLElement; onScroll: () => void }[] = [];

  const update = (list: HTMLElement): void => {
    list.classList.toggle("has-more", list.scrollHeight - list.scrollTop - list.clientHeight > 4);
  };
  const onResize = (): void => listeners.forEach(({ list }) => update(list));

  void myAppointments()
    .then((all) => {
      if (!body.isConnected) return;
      body.innerHTML = paint(all);
      for (const list of body.querySelectorAll<HTMLElement>(".dash-list")) {
        const onScroll = (): void => update(list);
        list.addEventListener("scroll", onScroll);
        listeners.push({ list, onScroll });
        update(list);
      }
    })
    .catch((e) => {
      console.error(e);
      body.innerHTML = `<p class="dr-empty">${esc(friendlyError(e))}</p>`;
    });

  window.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    listeners.forEach(({ list, onScroll }) => list.removeEventListener("scroll", onScroll));
  };
};
