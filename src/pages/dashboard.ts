import { friendlyError, getSession } from "../auth";
import { formatDuration, isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { clinicPhoto } from "../components/clinicCard";
import { photoImg } from "../cloudinary";
import { getCachedCatalog, loadCatalog } from "../catalog";
import { isSuperAdmin } from "../applications";
import { icons } from "../icons";
import { computeQueueEstimate } from "../queueEstimator";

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

const isCachedSuperAdmin = (): boolean => {
  try {
    return localStorage.getItem("daktarly_is_super_admin") === "1";
  } catch {
    return false;
  }
};

export const renderDashboard = (): string => {
  const session = getSession();
  const cachedList = session ? getCachedAppointments(session.uid) : null;
  const catalog = getCachedCatalog();
  const isSuper = isCachedSuperAdmin();
  const bodyHtml = cachedList && catalog ? paint(cachedList, catalog, isSuper) : `<p class="dr-empty">Loading your activity…</p>`;

  return `
<div class="wrap dash-page-wrap">
  <header class="dash-hero-card ap-hero-card">
    <div class="hero-badge">
      <span class="hero-badge-text">${isSuper ? "Administrator Dashboard" : "Personal Health Journey"}</span>
    </div>
    <h1>${isSuper ? "Administrator Overview" : "My Dashboard"}</h1>
    <p class="lead">${isSuper ? "System statistics, platform providers, verified specialists, and hospital network activity." : "Your upcoming appointments, doctor consultation records, and hospital care journey."}</p>
  </header>
  <div id="db-body" class="dash-body-wrap">${bodyHtml}</div>
</div>`;
};

const upcomingRow = (a: Appointment, docPhoto?: string): string => {
  const est = computeQueueEstimate(a);
  return `
<li class="dash-upcoming-item">
  <div class="dash-upcoming-card">
    <div class="duc-left">
      <div class="duc-avatar">
        ${docPhoto ? photoImg(docPhoto, { w: 96, h: 96, alt: a.doctorName }) : avatar}
      </div>
      <div class="duc-info">
        <strong><a href="#/appointment/${esc(a.id)}">${esc(a.doctorName)}</a></strong>
        <span>${esc(a.specialty)} · ${esc(a.hospital)}</span>
        <small class="duc-time">${icons.clock} ${esc(whenText(a))}</small>
      </div>
    </div>
    <div class="duc-right">
      <div class="dash-ai-timer dash-ait--${est.status}">
        <span class="dash-ait-tag">AI Queue Timer</span>
        <strong class="dash-ait-val">${esc(est.badge)}</strong>
      </div>
      <div class="dash-token-badge">
        <span class="dash-token-lbl">TOKEN</span>
        <strong class="dash-token-num"><span class="dash-token-hash">#</span>${a.token}</strong>
      </div>
      <a class="nav-pill" href="#/appointment/${esc(a.id)}">Details ↗</a>
    </div>
  </div>
</li>`;
};

const paint = (all: Appointment[], catalog: Awaited<ReturnType<typeof loadCatalog>>, isSuper = false): string => {
  const now = new Date();
  const upcoming = all.filter((a) => isUpcoming(a, now));
  const visits = all
    .filter((a) => ["booked", "completed"].includes(a.status) && !["no-show", "rejected"].includes(a.visit) && !isUpcoming(a, now))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime() || b.date.localeCompare(a.date));

  const docPhotoMap = new Map((catalog?.doctors ?? []).filter((d) => d.photo).map((d) => [d.id, d.photo!]));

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

  // Super admin fallback preview for doctors & hospitals if no personal visits exist yet
  const superAdminDoctorRows = catalog.doctors.slice(0, 6).map((d) => `
    <li class="dash-history-item">
      <div class="dash-stack-card">
        <span class="dash-history__photo">${d.photo ? photoImg(d.photo, { w: 128, h: 128, alt: "" }) : avatar}</span>
        <span class="dash-history__main">
          <strong><a href="#/doctor/${esc(d.id)}">${esc(d.name)}</a></strong>
          <span>${esc(d.specialty)} · ${esc(d.hospital || d.area || "Dhaka")}</span>
          <small>Verified Specialist · ${esc(d.area || "Dhaka")}</small>
        </span>
        <a class="dash-stack-open" href="#/doctor/${esc(d.id)}" aria-label="Inspect ${esc(d.name)} profile">
          <span>Profile</span><span aria-hidden="true">↗</span>
        </a>
      </div>
    </li>`);

  const superAdminHospitalRows = catalog.clinics.slice(0, 6).map((c) => `
    <li class="dash-history-item">
      <div class="dash-stack-card dash-stack-card--hospital">
        <a class="dash-history__photo dash-history__photo--hospital" href="#/clinic/${esc(c.id)}" aria-label="Open hospital profile">
          ${clinicPhoto(c)}
        </a>
        <span class="dash-history__main">
          <strong><a href="#/clinic/${esc(c.id)}">${esc(c.name)}</a></strong>
          <span>${esc(c.kind)} · ${esc(c.area)}</span>
          <small>Partner Healthcare Facility · Active Registry</small>
          <a class="dash-hospital-profile-link" href="#/clinic/${esc(c.id)}">View hospital profile →</a>
        </span>
        <a class="dash-stack-open" href="#/clinic/${esc(c.id)}" aria-label="View ${esc(c.name)} details">
          <span>View Profile</span><span aria-hidden="true">↗</span>
        </a>
      </div>
    </li>`);

  const statCards = isSuper
    ? `
<dl class="dash-stats">
  <div><dt>Verified Doctors</dt><dd>${catalog.doctors.length}</dd></div>
  <div><dt>Partner Hospitals</dt><dd>${catalog.clinics.length}</dd></div>
  <div><dt>Specialties</dt><dd>${new Set(catalog.doctors.map((d) => d.specialty).filter(Boolean)).size}</dd></div>
  <div><dt>Platform Status</dt><dd>Live<small> Sync</small></dd></div>
</dl>`
    : `
<dl class="dash-stats">
  <div><dt>Visits</dt><dd>${visits.length}</dd></div>
  <div><dt>Doctors seen</dt><dd>${doctors.length}</dd></div>
  <div><dt>Hospitals visited</dt><dd>${hospitals.length}</dd></div>
  <div><dt>Time with doctors</dt><dd>${Math.round(all.reduce((t, a) => t + (a.durationSec || 0), 0) / 60)}<small> min</small></dd></div>
</dl>`;

  const adminActionsSection = isSuper
    ? `
<section class="dash-section profile-card-block">
  <div class="dash-section-head">
    <div class="dash-section-title-col">
      <span class="tag">Administration</span>
      <h2>Quick Management Actions</h2>
      <p class="doc-note">Direct access to provider registries, directory verification, and platform tools.</p>
    </div>
  </div>
  <div class="dash-admin-actions-grid">
    <a class="dash-admin-action-card" href="#/admin">
      <div class="daac-icon">${icons.shield}</div>
      <div class="daac-info">
        <strong>List of Doctors &amp; Clinics</strong>
        <span>Manage verified listings and remove inactive providers</span>
      </div>
      <span class="daac-arrow">→</span>
    </a>
    <a class="dash-admin-action-card" href="#/clinics">
      <div class="daac-icon">${icons.hospital}</div>
      <div class="daac-info">
        <strong>Partner Hospitals</strong>
        <span>Explore all hospital branches, facilities &amp; departments</span>
      </div>
      <span class="daac-arrow">→</span>
    </a>
    <a class="dash-admin-action-card" href="#/doctors/find">
      <div class="daac-icon">${icons.stethoscope}</div>
      <div class="daac-info">
        <strong>Specialist Directory</strong>
        <span>Search all active doctors by chamber, date &amp; area</span>
      </div>
      <span class="daac-arrow">→</span>
    </a>
    <a class="dash-admin-action-card" href="#/chat">
      <div class="daac-icon">${icons.spark}</div>
      <div class="daac-info">
        <strong>AI Assistant Console</strong>
        <span>Review medical guidance bot &amp; triage interactions</span>
      </div>
      <span class="daac-arrow">→</span>
    </a>
  </div>
</section>`
    : "";

  const upcomingSection = `
<section class="dash-section profile-card-block">
  <div class="dash-section-head">
    <div class="dash-section-title-col">
      <span class="tag">Schedule</span>
      <h2>Upcoming Consultations</h2>
      <p class="doc-note">Confirmed appointments and active session tokens.</p>
    </div>
    <span class="dash-count-tag">${upcoming.length} Scheduled</span>
  </div>
  ${
    upcoming.length
      ? `<ul class="dash-list" tabindex="0" role="region" aria-label="Upcoming appointments">${upcoming.map((a) => upcomingRow(a, docPhotoMap.get(a.doctorId))).join("")}</ul>`
      : `<div class="dash-empty-card">
          <span class="dash-empty-icon">${icons.calendar}</span>
          <p>No upcoming appointments scheduled. <a class="text-link" href="#/doctors/find">Find a doctor</a> to book one.</p>
        </div>`
  }
</section>`;

  const docRowsToRender = doctorRows.length ? doctorRows : isSuper ? superAdminDoctorRows : [];
  const doctorSection = `
<section class="dash-section profile-card-block">
  <div class="dash-section-head">
    <div class="dash-section-title-col">
      <span class="tag">Doctors</span>
      <h2>${isSuper && !doctorRows.length ? "Platform Doctors Overview" : "Doctors I Have Seen"}</h2>
      <p class="doc-note">${isSuper && !doctorRows.length ? "Overview of verified medical specialists currently active on the platform." : "Each doctor is shown as a visit stack. Open the stack to see every appointment separately."}</p>
    </div>
    <span class="dash-count-tag">${docRowsToRender.length} Doctors</span>
  </div>
  ${
    docRowsToRender.length
      ? `<ul class="dash-list" tabindex="0" role="region" aria-label="Doctors seen">${docRowsToRender.join("")}</ul>`
      : `<div class="dash-empty-card">
          <span class="dash-empty-icon">${icons.stethoscope}</span>
          <p>No visits yet. The doctors you see appear here after your first appointment.</p>
        </div>`
  }
</section>`;

  const hospRowsToRender = hospitalRows.length ? hospitalRows : isSuper ? superAdminHospitalRows : [];
  const hospitalSection = `
<section class="dash-section profile-card-block">
  <div class="dash-section-head">
    <div class="dash-section-title-col">
      <span class="tag">Facilities</span>
      <h2>${isSuper && !hospitalRows.length ? "Partner Hospitals Overview" : "Hospitals I Have Visited"}</h2>
      <p class="doc-note">${isSuper && !hospitalRows.length ? "Overview of partner healthcare centers and diagnostic clinics across Dhaka." : "Open a hospital profile from its name or image, or open its visit stack to review the doctors you saw there."}</p>
    </div>
    <span class="dash-count-tag">${hospRowsToRender.length} Hospitals</span>
  </div>
  ${
    hospRowsToRender.length
      ? `<ul class="dash-list" tabindex="0" role="region" aria-label="Hospitals visited">${hospRowsToRender.join("")}</ul>`
      : `<div class="dash-empty-card">
          <span class="dash-empty-icon">${icons.hospital}</span>
          <p>No hospitals yet. They appear here after your first appointment.</p>
        </div>`
  }
</section>`;

  return `
${statCards}
${adminActionsSection}
${upcomingSection}
${doctorSection}
${hospitalSection}
`;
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

  void Promise.all([myAppointments(), loadCatalog(), isSuperAdmin()])
    .then(([all, catalog, isSuper]) => {
      const session = getSession();
      if (session) setCachedAppointments(session.uid, all);
      try {
        if (isSuper) localStorage.setItem("daktarly_is_super_admin", "1");
        else localStorage.removeItem("daktarly_is_super_admin");
      } catch {
        // ignore
      }

      // Update hero header text to reflect super admin vs personal patient dashboard dynamically
      const heroBadge = document.querySelector<HTMLElement>(".dash-hero-card .hero-badge-text");
      const heroH1 = document.querySelector<HTMLElement>(".dash-hero-card h1");
      const heroLead = document.querySelector<HTMLElement>(".dash-hero-card .lead");
      if (heroBadge && heroH1 && heroLead) {
        heroBadge.textContent = isSuper ? "Administrator Dashboard" : "Personal Health Journey";
        heroH1.textContent = isSuper ? "Administrator Overview" : "My Dashboard";
        heroLead.textContent = isSuper
          ? "System statistics, platform providers, verified specialists, and hospital network activity."
          : "Your upcoming appointments, doctor consultation records, and hospital care journey.";
      }

      if (!body.isConnected) return;
      body.innerHTML = paint(all, catalog, isSuper);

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
