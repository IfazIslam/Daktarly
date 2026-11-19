import { friendlyError } from "../auth";
import { formatDuration, isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { photoImg } from "../cloudinary";
import { loadCatalog } from "../catalog";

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

const clock = (ms: number): string =>
  ms > 0
    ? new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "Not recorded";

const visitDetail = (a: Appointment, index: number): string => `
  <li class="dash-visit">
    <div class="dash-visit__heading"><strong>Visit ${index + 1}</strong><span>${when(a.date)}</span></div>
    <div class="dash-visit__facts">
      <span><b>Checked in</b>${a.checkedInAt ? clock(a.checkedInAt) : "Not checked in"}</span>
      <span><b>Consultation duration</b>${a.durationSec > 0 ? formatDuration(a.durationSec) : a.visit === "checked-in" ? "Still checked in" : "Not recorded"}</span>
      ${a.checkedOutAt ? `<span><b>Checked out</b>${clock(a.checkedOutAt)}</span>` : ""}
      ${a.feeCharged > 0 ? `<span><b>Consultation fee</b>৳${a.feeCharged.toLocaleString("en")}</span>` : ""}
    </div>
  </li>`;

const paint = (all: Appointment[], catalog: Awaited<ReturnType<typeof loadCatalog>>): string => {
  const now = new Date();
  const upcoming = all.filter((a) => isUpcoming(a, now));
  // Historical appointments are grouped by doctor and hospital. Keep every appointment in each group's history.
  const visits = all.filter((a) => ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, now))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime() || b.date.localeCompare(a.date));

  const doctors = [...new Set(visits.map((v) => v.doctorId))].map((id) => {
    const mine = visits.filter((v) => v.doctorId === id);
    const doctor = catalog.doctors.find((d) => d.id === id);
    return { a: mine[0], visits: mine, photo: doctor?.photo ?? "" };
  });
  const hospitals = [...new Set(visits.map((v) => v.clinicId || v.hospital))].map((id) => {
    const mine = visits.filter((v) => (v.clinicId || v.hospital) === id);
    const clinic = catalog.clinics.find((c) => c.id === id);
    const doctorIds = [...new Set(mine.map((v) => v.doctorId))];
    return {
      a: mine[0],
      visits: mine,
      photo: clinic?.photo ?? "",
      doctors: doctorIds.map((doctorId) => ({
        a: mine.find((v) => v.doctorId === doctorId)!,
        visits: mine.filter((v) => v.doctorId === doctorId),
        photo: catalog.doctors.find((d) => d.id === doctorId)?.photo ?? "",
      })),
    };
  });

  const list = (label: string, rows: string[], empty: string): string =>
    rows.length
      ? `<ul class="dash-list" tabindex="0" role="region" aria-label="${label}">${rows.join("")}</ul>`
      : `<p class="dr-empty">${empty}</p>`;

  const doctorRows = doctors.map((r) => `
    <li class="dash-history-item">
      <details class="dash-history">
        <summary>
          <span class="dash-history__photo">${r.photo ? photoImg(r.photo, { w: 112, h: 112, alt: "" }) : avatar}</span>
          <span class="dash-history__main">
            <strong><a href="#/doctor/${esc(r.a.doctorId)}">${esc(r.a.doctorName)}</a></strong>
            <span>${esc(r.a.specialty)}</span>
            <small>${plural(r.visits.length, "visit")} · Last visited ${when(r.a.date)}</small>
          </span>
          <span class="dash-history__toggle" aria-hidden="true">＋</span>
        </summary>
        <ol class="dash-visit-list">${r.visits.map((a, i) => visitDetail(a, r.visits.length - i)).join("")}</ol>
      </details>
    </li>`);

  const hospitalRows = hospitals.map((r) => `
    <li class="dash-history-item">
      <details class="dash-history dash-history--hospital">
        <summary>
          <span class="dash-history__photo dash-history__photo--hospital">${r.photo ? photoImg(r.photo, { w: 112, h: 112, alt: "" }) : `<span class="dash-hospital-placeholder">＋</span>`}</span>
          <span class="dash-history__main">
            <strong>${r.a.clinicId ? `<a href="#/clinic/${esc(r.a.clinicId)}">${esc(r.a.hospital)}</a>` : esc(r.a.hospital)}</strong>
            <span>${esc(r.a.area)}</span>
            <small>${plural(r.visits.length, "visit")} · ${plural(r.doctors.length, "doctor")} · Last visited ${when(r.a.date)}</small>
          </span>
          <span class="dash-history__toggle" aria-hidden="true">＋</span>
        </summary>
        <div class="dash-hospital-doctors">
          ${r.doctors.map((d) => `
            <details class="dash-hospital-doctor">
              <summary>
                <span class="dash-history__photo">${d.photo ? photoImg(d.photo, { w: 88, h: 88, alt: "" }) : avatar}</span>
                <span class="dash-history__main"><strong>${esc(d.a.doctorName)}</strong><span>${esc(d.a.specialty)}</span><small>${plural(d.visits.length, "visit")}</small></span>
              </summary>
              <ol class="dash-visit-list">${d.visits.map((a, i) => visitDetail(a, d.visits.length - i)).join("")}</ol>
            </details>`).join("")}
        </div>
      </details>
    </li>`);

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
    <div class="svc-head"><h2>Doctors I have seen</h2><p class="doc-note">Select a doctor to see every visit, check-in time and consultation duration.</p></div>
    ${list("Doctors I have seen", doctorRows, "No visits yet. The doctors you see appear here after your first appointment.")}
  </div>
</section>

<section class="svc svc--last">
  <div class="svc-row">
    <div class="svc-head"><h2>Hospitals I have visited</h2><p class="doc-note">Open a hospital to see the doctors you visited there and each visit record.</p></div>
    ${list("Hospitals I have visited", hospitalRows, "No hospitals yet. They appear here after your first appointment.")}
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

  void Promise.all([myAppointments(), loadCatalog()])
    .then(([all, catalog]) => {
      if (!body.isConnected) return;
      body.innerHTML = paint(all, catalog);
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
