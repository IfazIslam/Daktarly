import { friendlyError, getSession } from "../auth";
import { formatDuration, isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { clinicPhoto } from "../components/clinicCard";
import { photoImg } from "../cloudinary";
import { getCachedCatalog, loadCatalog } from "../catalog";

const getCachedAppointments = (uid: string): Appointment[] | null => {
  try {
    const raw = localStorage.getItem(`daktarly_cached_appointments_${uid}`);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    return list.map((a: Record<string, unknown>) => ({
      ...a,
      startsAt: new Date(String(a.startsAt)),
      createdAt: new Date(String(a.createdAt)),
      cancelledAt: a.cancelledAt ? new Date(String(a.cancelledAt)) : undefined,
    })) as unknown as Appointment[];
  } catch {
    return null;
  }
};

const setCachedAppointments = (uid: string, list: Appointment[]): void => {
  try {
    localStorage.setItem(`daktarly_cached_appointments_${uid}`, JSON.stringify(list));
  } catch {
    // ignore
  }
};

const when = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

const clock = (ms: number): string =>
  ms > 0
    ? new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "Not recorded";

export const renderDashboard = (): string => {
  const session = getSession();
  const cachedList = session ? getCachedAppointments(session.uid) : null;
  const catalog = getCachedCatalog();
  const bodyHtml = cachedList && catalog ? paint(cachedList, catalog) : `<p class="dr-empty">Loading your activity…</p>`;

  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>Dashboard</h1>
    <p class="lead">Your upcoming appointments and the doctors and hospitals you have visited.</p>
  </header>
  <div id="db-body">${bodyHtml}</div>
</div>`;
};

const upcomingRow = (a: Appointment): string => `
<li>
  <div><strong><a href="#/appointment/${esc(a.id)}">${esc(a.doctorName)}</a></strong><span>${esc(a.specialty)} · ${esc(a.hospital)}</span><span>${esc(whenText(a))}</span></div>
  <div class="dash-meta"><span>Token</span><span class="dash-token">${a.token}</span></div>
</li>`;

const paint = (all: Appointment[], catalog: Awaited<ReturnType<typeof loadCatalog>>): string => {
  const now = new Date();
  const upcoming = all.filter((a) => isUpcoming(a, now));
  const visits = all
    .filter((a) => ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, now))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime() || b.date.localeCompare(a.date));

  const doctors = [...new Set(visits.map((v) => v.doctorId))].map((id) => {
    const mine = visits.filter((v) => v.doctorId === id);
    const doctor = catalog.doctors.find((d) => d.id === id);
    return { id, a: mine[0], visits: mine, photo: doctor?.photo ?? "" };
  });
  const hospitals = [...new Set(visits.map((v) => v.clinicId || v.hospital))].map((id) => {
    const mine = visits.filter((v) => (v.clinicId || v.hospital) === id);
    const clinic = catalog.clinics.find((c) => c.id === id || c.name.trim().toLowerCase() === mine[0].hospital.trim().toLowerCase());
    const doctorIds = [...new Set(mine.map((v) => v.doctorId))];
    return {
      id, a: mine[0], visits: mine, clinic,
      doctors: doctorIds.map((doctorId) => {
        const doctor = catalog.doctors.find((d) => d.id === doctorId);
        return { id: doctorId, a: mine.find((v) => v.doctorId === doctorId)!, visits: mine.filter((v) => v.doctorId === doctorId), photo: doctor?.photo ?? "" };
      }),
    };
  });

  const list = (label: string, rows: string[], empty: string): string =>
    rows.length ? `<ul class="dash-list" tabindex="0" role="region" aria-label="${label}">${rows.join("")}</ul>` : `<p class="dr-empty">${empty}</p>`;

  const doctorRows = doctors.map((r) => `
    <li class="dash-history-item">
      <div class="dash-stack-card">
        <span class="dash-history__photo">${r.photo ? photoImg(r.photo, { w: 128, h: 128, alt: "" }) : avatar}</span>
        <span class="dash-history__main">
          <strong><a href="#/doctor/${esc(r.id)}">${esc(r.a.doctorName)}</a></strong>
          <span>${esc(r.a.specialty)}</span>
          <small>${plural(r.visits.length, "visit")} · Last visited ${when(r.a.date)}</small>
        </span>
        <button class="dash-stack-open" type="button" data-history-doctor="${esc(r.id)}" aria-label="View ${esc(r.visits.length.toString())} visits with ${esc(r.a.doctorName)}">
          <span class="dash-stack-count">${r.visits.length}</span><span>View visit history</span><span aria-hidden="true">↗</span>
        </button>
      </div>
    </li>`);

  const hospitalRows = hospitals.map((r) => `
    <li class="dash-history-item">
      <div class="dash-stack-card dash-stack-card--hospital">
        <a class="dash-history__photo dash-history__photo--hospital" href="${r.clinic ? `#/clinic/${esc(r.clinic.id)}` : "#/clinics"}" aria-label="Open hospital profile">
          ${r.clinic ? clinicPhoto(r.clinic) : `<span class="dash-hospital-placeholder">＋</span>`}
        </a>
        <span class="dash-history__main">
          <strong><a href="${r.clinic ? `#/clinic/${esc(r.clinic.id)}` : "#/clinics"}">${esc(r.a.hospital)}</a></strong>
          <span>${esc(r.a.area)}</span>
          <small>${plural(r.visits.length, "visit")} · ${plural(r.doctors.length, "doctor")} · Last visited ${when(r.a.date)}</small>
          <a class="dash-hospital-profile-link" href="${r.clinic ? `#/clinic/${esc(r.clinic.id)}` : "#/clinics"}">View hospital profile →</a>
        </span>
        <button class="dash-stack-open" type="button" data-history-hospital="${esc(r.id)}" aria-label="View visits at ${esc(r.a.hospital)}">
          <span class="dash-stack-count">${r.visits.length}</span><span>View visit history</span><span aria-hidden="true">↗</span>
        </button>
      </div>
    </li>`);

  return `
<dl class="dash-stats">
  <div><dt>Visits</dt><dd>${visits.length}</dd></div>
  <div><dt>Doctors seen</dt><dd>${doctors.length}</dd></div>
  <div><dt>Hospitals visited</dt><dd>${hospitals.length}</dd></div>
  <div><dt>Time with doctors</dt><dd>${Math.round(all.reduce((t, a) => t + (a.durationSec || 0), 0) / 60)}<small> min</small></dd></div>
</dl>
<section class="svc"><div class="svc-row"><div class="svc-head"><h2>Upcoming appointments</h2></div>
${list("Upcoming appointments", upcoming.map(upcomingRow), `No upcoming appointments. <a class="text-link" href="#/doctors/find">Find a doctor</a> to book one.`)}</div></section>
<section class="svc"><div class="svc-row"><div class="svc-head"><h2>Doctors I have seen</h2><p class="doc-note">Each doctor is shown as a visit stack. Open the stack to see every appointment separately.</p></div>
${list("Doctors I have seen", doctorRows, "No visits yet. The doctors you see appear here after your first appointment.")}</div></section>
<section class="svc svc--last"><div class="svc-row"><div class="svc-head"><h2>Hospitals I have visited</h2><p class="doc-note">Open a hospital profile from its name or image, or open its visit stack to review the doctors you saw there.</p></div>
${list("Hospitals I have visited", hospitalRows, "No hospitals yet. They appear here after your first appointment.")}</div></section>`;
};

const visitRows = (visits: Appointment[]): string => visits.map((a, i) => `
  <article class="dash-modal-visit">
    <div class="dash-modal-visit__top"><span class="dash-modal-visit__number">VISIT ${visits.length - i}</span><strong>${when(a.date)}</strong></div>
    <div class="dash-modal-visit__grid">
      <div><small>Checked in</small><strong>${a.checkedInAt ? clock(a.checkedInAt) : "Not recorded"}</strong></div>
      <div><small>Consultation fee</small><strong>${a.feeCharged > 0 ? `৳${a.feeCharged.toLocaleString("en")}` : "Not recorded"}</strong></div>
      <div><small>Total duration</small><strong>${a.durationSec > 0 ? formatDuration(a.durationSec) : a.visit === "checked-in" ? "In progress" : "Not recorded"}</strong></div>
    </div>
  </article>`).join("");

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
      const session = getSession();
      if (session) setCachedAppointments(session.uid, all);
      if (!body.isConnected) return;
      body.innerHTML = paint(all, catalog);
      const closeModal = (): void => {
        document.querySelector("#dash-history-modal")?.remove();
        document.body.classList.remove("dash-modal-open");
      };
      const openModal = (title: string, subtitle: string, photo: string, rows: string, profileHref = ""): void => {
        closeModal();
        const modal = document.createElement("div");
        modal.id = "dash-history-modal";
        modal.className = "dash-history-modal";
        modal.innerHTML = `
          <button class="dash-modal-backdrop" type="button" data-modal-close aria-label="Close visit history"></button>
          <section class="dash-modal-panel" role="dialog" aria-modal="true" aria-labelledby="dash-modal-title">
            <header class="dash-modal-header">
              <button class="dash-modal-close" type="button" data-modal-close aria-label="Close">×</button>
              <div class="dash-modal-identity">${photo}<div><h2 id="dash-modal-title">${esc(title)}</h2><p>${esc(subtitle)}</p>${profileHref ? `<a href="${profileHref}">View profile →</a>` : ""}</div></div>
            </header>
            <div class="dash-modal-content"><div class="dash-modal-section-title"><h3>Visit history</h3><span>${rows ? "Most recent first" : ""}</span></div>${rows || `<p class="dr-empty">No visit records available.</p>`}</div>
          </section>`;
        document.body.append(modal);
        document.body.classList.add("dash-modal-open");
        modal.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
        modal.querySelector<HTMLElement>(".dash-modal-close")?.focus();
      };
      body.querySelectorAll<HTMLButtonElement>("[data-history-doctor]").forEach((button) => {
        button.addEventListener("click", () => {
          const item = all.filter((a) => a.doctorId === button.dataset.historyDoctor && ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, nowForHistory)).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
          const doctor = catalog.doctors.find((d) => d.id === button.dataset.historyDoctor);
          const first = item[0];
          if (!first) return;
          openModal(first.doctorName, first.specialty, doctor?.photo ? photoImg(doctor.photo, { w: 180, h: 180, alt: "" }) : avatar, visitRows(item), `#/doctor/${esc(first.doctorId)}`);
        });
      });
      body.querySelectorAll<HTMLButtonElement>("[data-history-hospital]").forEach((button) => {
        button.addEventListener("click", () => {
          const id = button.dataset.historyHospital!;
          const item = all.filter((a) => (a.clinicId || a.hospital) === id && ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, nowForHistory)).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
          const first = item[0];
          if (!first) return;
          const clinic = catalog.clinics.find((c) => c.id === id || c.name.trim().toLowerCase() === first.hospital.trim().toLowerCase());
          const doctorGroups = [...new Set(item.map((a) => a.doctorId))].map((doctorId) => {
            const docVisits = item.filter((a) => a.doctorId === doctorId);
            const doctor = catalog.doctors.find((d) => d.id === doctorId);
            return `<section class="dash-modal-doctor"><div class="dash-modal-doctor__head">${doctor?.photo ? photoImg(doctor.photo, { w: 96, h: 96, alt: "" }) : avatar}<div><strong>${esc(docVisits[0].doctorName)}</strong><span>${esc(docVisits[0].specialty)} · ${plural(docVisits.length, "visit")}</span><a href="#/doctor/${esc(doctorId)}">Doctor profile →</a></div></div>${visitRows(docVisits)}</section>`;
          }).join("");
          openModal(first.hospital, `${first.area} · ${plural(item.length, "visit")}`, clinic ? clinicPhoto(clinic, true) : "", doctorGroups, clinic ? `#/clinic/${esc(clinic.id)}` : "#/clinics");
        });
      });
      const nowForHistory = new Date();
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
