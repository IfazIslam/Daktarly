import { friendlyError, getSession } from "../auth";
import { BookingError, CANCEL_HOURS, canChange, cancelAppointment, formatDay, isUpcoming, myAppointments, sessionWindows, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { photoImg } from "../cloudinary";
import { getCachedCatalog, loadCatalog } from "../catalog";
import { icons } from "../icons";
import { computeQueueEstimate } from "../queueEstimator";

type Kind = "upcoming" | "past" | "cancelled";

const openScheduleSheet = (a: Appointment, photo?: string): void => {
  const existing = document.querySelector("#ap-sheet-modal");
  existing?.remove();

  const w = sessionWindows[a.session];
  const kind = a.status === "cancelled" ? "cancelled" : isUpcoming(a) ? "upcoming" : "past";
  const statusLabel = kind === "upcoming" ? "Confirmed · Active" : kind === "past" ? "Completed Visit" : "Cancelled";
  const est = computeQueueEstimate(a);

  const modal = document.createElement("div");
  modal.id = "ap-sheet-modal";
  modal.className = "ap-sheet-modal is-open";
  modal.innerHTML = `
    <div class="ap-sheet-backdrop" data-sheet-close></div>
    <div class="ap-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="ap-sheet-title">
      <div class="ap-sheet-handle-bar"><span class="ap-sheet-handle"></span></div>

      <div class="ap-sheet-head">
        <div class="ap-sheet-title-col">
          <span class="ap-sheet-tag">CONSULTATION SCHEDULE</span>
          <h3 id="ap-sheet-title">Appointment Details</h3>
        </div>
        <button class="ap-sheet-close-btn" type="button" data-sheet-close aria-label="Close schedule details">${icons.close}</button>
      </div>

      <div class="ap-sheet-doctor-card">
        <div class="ap-sheet-doc-avatar">
          ${photo ? photoImg(photo, { w: 96, h: 96, alt: a.doctorName }) : avatar}
        </div>
        <div class="ap-sheet-doc-meta">
          <strong>${esc(a.doctorName)}</strong>
          <span>${esc(a.specialty)} · ${esc(a.hospital)}</span>
        </div>
        <div class="ap-sheet-token-tile">
          <span class="ap-st-lbl">TOKEN</span>
          <strong class="ap-st-num">#${a.token}</strong>
        </div>
      </div>

      ${
        kind !== "cancelled"
          ? `
      <div class="ap-sheet-ai-timer ap-sat--${est.status}">
        <div class="ap-sat-top">
          <div class="ap-sat-badge">
            <span class="ap-sat-dot"></span>
            <span>AI LIVE QUEUE ESTIMATE</span>
          </div>
          <span class="ap-sat-pace">~${est.paceMin}m / patient</span>
        </div>
        <div class="ap-sat-main">
          <div class="ap-sat-time">${esc(est.mobileHeader)}</div>
          <div class="ap-sat-eta">${esc(est.estimatedTurnText)}</div>
        </div>
        <div class="ap-sat-advice">
          <div class="ap-sat-row">
            <span class="ap-sat-icon">🚗</span>
            <span><strong>Departure Advice:</strong> ${esc(est.departureText)}</span>
          </div>
          <div class="ap-sat-row">
            <span class="ap-sat-icon">👥</span>
            <span><strong>Queue Position:</strong> ${esc(est.queueAheadText)}</span>
          </div>
        </div>
      </div>`
          : ""
      }

      <div class="ap-sheet-grid">
        <div class="ap-sheet-item">
          <span class="ap-si-icon">${icons.calendar}</span>
          <div class="ap-si-text">
            <span class="ap-si-lbl">Appointment Date</span>
            <strong>${esc(formatDay(a.date))}</strong>
          </div>
        </div>

        <div class="ap-sheet-item">
          <span class="ap-si-icon">${icons.clock}</span>
          <div class="ap-si-text">
            <span class="ap-si-lbl">Session &amp; Time Window</span>
            <strong>${esc(w.name)} (${esc(w.time)})</strong>
          </div>
        </div>

        <div class="ap-sheet-item">
          <span class="ap-si-icon">${icons.shield}</span>
          <div class="ap-si-text">
            <span class="ap-si-lbl">Status</span>
            <strong class="ap-status-tag ap-status--${kind}">${statusLabel}</strong>
          </div>
        </div>

        <div class="ap-sheet-item">
          <span class="ap-si-icon">${icons.hospital}</span>
          <div class="ap-si-text">
            <span class="ap-si-lbl">Hospital &amp; Area</span>
            <strong>${esc(a.hospital)}, ${esc(a.area)}</strong>
          </div>
        </div>

        <div class="ap-sheet-item ap-sheet-item--full">
          <span class="ap-si-icon">৳</span>
          <div class="ap-si-text">
            <span class="ap-si-lbl">Consultation Fee</span>
            <strong>৳${a.fee.toLocaleString("en")} (Payable directly at the hospital)</strong>
          </div>
        </div>
      </div>

      <div class="ap-sheet-tip">
        <p>Please present token <strong>#${a.token}</strong> to clinic reception staff upon arrival.</p>
      </div>

      <div class="ap-sheet-actions">
        <button class="btn btn--solid btn--block btn--plain" type="button" data-sheet-close>
          <span class="btn-inner"><span class="btn-text">Done</span></span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const close = () => {
    modal.classList.remove("is-open");
    setTimeout(() => modal.remove(), 280);
    document.removeEventListener("keydown", onKey);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);

  modal.querySelectorAll("[data-sheet-close]").forEach((btn) => btn.addEventListener("click", close));
};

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
  } catch {}
};

const row = (a: Appointment, kind: Kind, doctorPhoto?: string): string => {
  const est = computeQueueEstimate(a);
  return `
<li class="ap-card ${kind === "cancelled" ? "is-cancelled" : ""}" data-id="${esc(a.id)}">
  <div class="ap-card-top">
    <div class="ap-token-badge">
      <span class="ap-token-lbl">TOKEN</span>
      <strong class="ap-token-num">${a.token}</strong>
    </div>
    <div class="ap-doctor-avatar">
      ${doctorPhoto ? photoImg(doctorPhoto, { w: 96, h: 96, alt: a.doctorName }) : avatar}
    </div>
    <div class="ap-doctor-info">
      <div class="ap-doctor-name-row">
        <h3><a href="#/appointment/${esc(a.id)}" class="ap-doctor-name">${esc(a.doctorName)}</a></h3>
        <span class="ap-status-pill ap-status--${kind}">${kind === "upcoming" ? "Confirmed" : kind === "past" ? "Completed" : "Cancelled"}</span>
      </div>
      <div class="ap-meta-row">
        <span class="ap-pill ap-pill--specialty">${esc(a.specialty)}</span>
        <span class="ap-pill ap-pill--hospital">${a.clinicId ? `<a href="#/clinic/${esc(a.clinicId)}">${esc(a.hospital)}</a>` : esc(a.hospital)}</span>
      </div>
    </div>

    ${
      kind !== "cancelled"
        ? `
    <div class="ap-ai-timer ap-ait--${est.status}" aria-label="AI Estimated Consultation Time">
      <div class="ap-ait-top">
        <span class="ap-ait-dot"></span>
        <span class="ap-ait-tag">AI Queue ETA</span>
      </div>
      <div class="ap-ait-time">${esc(est.badge)}</div>
      <div class="ap-ait-note">${esc(est.note)}</div>
    </div>`
        : ""
    }
  </div>

  <button class="ap-schedule-bar" type="button" data-schedule-id="${esc(a.id)}" aria-label="View consultation schedule &amp; time details">
    <div class="ap-sb-left">
      <span class="ap-sb-icon">${icons.clock}</span>
      <div class="ap-sb-content">
        <span class="ap-sb-label">CONSULTATION SCHEDULE</span>
        <span class="ap-sb-val ap-sb-val--desktop">${esc(whenText(a))} &bull; <strong class="ap-sb-est">${esc(est.estimatedTurnText)}</strong></span>
        <span class="ap-sb-val ap-sb-val--mobile">${esc(formatDay(a.date).split(",")[0])} · ${esc(est.mobileChip)}</span>
      </div>
    </div>
    <span class="ap-sb-arrow" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M7 17L17 7M17 7H7M17 7V17"/>
      </svg>
    </span>
  </button>

  <div class="ap-card-actions">
    ${
      kind === "upcoming"
        ? canChange(a)
          ? `<a class="btn btn--solid btn--sm btn--plain ap-action-btn" href="#/reschedule/${esc(a.id)}">
               <span class="btn-inner"><span class="btn-text">Reschedule</span></span>
             </a>
             <button class="btn btn--ghost btn--sm btn--plain btn--danger-ghost ap-action-btn" type="button" data-cancel>
               <span class="btn-inner"><span class="btn-text">Cancel Visit</span></span>
             </button>`
          : `<span class="ap-lock-note">${icons.shield} Changes locked (under ${CANCEL_HOURS}h)</span>`
        : kind === "past"
          ? `<a class="btn btn--solid btn--sm btn--plain ap-action-btn" href="#/doctor/${esc(a.doctorId)}">
               <span class="btn-inner"><span class="btn-text">Book Again</span></span>
             </a>`
          : `<span class="ap-cancelled-note">Cancelled</span>`
    }
  </div>
  <div class="ap-confirm-box" hidden style="display: none;">
    <div class="ap-confirm-inner">
      <span>Are you sure you want to cancel this appointment token?</span>
      <div class="ap-confirm-btns">
        <button class="btn btn--solid btn--sm btn--danger" type="button" data-yes>
          <span class="btn-inner"><span class="btn-text">Yes, Cancel</span></span>
        </button>
        <button class="btn btn--ghost btn--sm" type="button" data-no>
          <span class="btn-inner"><span class="btn-text">Keep Token</span></span>
        </button>
      </div>
      <span class="auth-msg" role="alert"></span>
    </div>
  </div>
</li>`;
};

const emptyCard = `
<div class="ap-empty-state">
  <div class="ap-empty-icon">${icons.calendar}</div>
  <h3>No Upcoming Appointments</h3>
  <p>You have no scheduled doctor visits right now. Search across top specialists and hospitals in Dhaka to book your consultation token.</p>
  <a class="btn btn--solid" href="#/doctors">
    <span class="btn-inner">
      <span class="btn-text">Explore Doctors &amp; Book</span>
      <span class="btn-arrow">${icons.arrow}</span>
    </span>
  </a>
</div>`;

const buildSections = (all: Appointment[], photos: Map<string, string>): string => {
  const now = new Date();
  const upcoming = all.filter((a) => isUpcoming(a, now));
  const past = all.filter((a) => ["booked", "completed"].includes(a.status) && !isUpcoming(a, now)).reverse();
  const cancelled = all.filter((a) => a.status === "cancelled").reverse();

  let out = "";
  if (upcoming.length) {
    out += `
    <section class="ap-section">
      <div class="ap-section-head">
        <h2>Upcoming Consultations</h2>
        <span class="ap-count-tag">${upcoming.length} Active</span>
      </div>
      <ul class="ap-cards-list">${upcoming.map((a) => row(a, "upcoming", photos.get(a.doctorId))).join("")}</ul>
    </section>`;
  } else {
    out += emptyCard;
  }

  if (past.length) {
    out += `
    <section class="ap-section">
      <div class="ap-section-head">
        <h2>Past Consultations</h2>
        <span class="ap-count-tag ap-count--muted">${past.length} Completed</span>
      </div>
      <ul class="ap-cards-list">${past.map((a) => row(a, "past", photos.get(a.doctorId))).join("")}</ul>
    </section>`;
  }

  if (cancelled.length) {
    out += `
    <section class="ap-section">
      <div class="ap-section-head">
        <h2>Cancelled Tokens</h2>
        <span class="ap-count-tag ap-count--muted">${cancelled.length} Cancelled</span>
      </div>
      <ul class="ap-cards-list">${cancelled.map((a) => row(a, "cancelled", photos.get(a.doctorId))).join("")}</ul>
    </section>`;
  }

  return out;
};

export const renderAppointments = (): string => {
  const session = getSession();
  const cachedList = session ? getCachedAppointments(session.uid) : null;
  const catalog = getCachedCatalog();
  const doctorPhotos = new Map((catalog?.doctors ?? []).filter((d) => d.photo).map((d) => [d.id, d.photo!]));
  const bodyHtml = cachedList ? buildSections(cachedList, doctorPhotos) : `<p class="dr-empty">Loading your appointments…</p>`;

  return `
<div class="wrap appointments-page-wrap">
  <header class="ap-hero-card">
    <div class="hero-badge">
      <span class="hero-badge-text">Personal Health Journey</span>
    </div>
    <h1>My Appointments &amp; Tokens</h1>
    <p class="lead">View your live tokens, upcoming consultations, and past visits. You can cancel or reschedule up to ${CANCEL_HOURS} hours before a session starts.</p>
  </header>
  <div id="ap-body" class="ap-body-wrap">${bodyHtml}</div>
</div>`;
};

export const initAppointments = (): (() => void) => {
  const body = document.querySelector<HTMLElement>("#ap-body")!;
  const session = getSession();
  const cachedList = session ? getCachedAppointments(session.uid) : null;
  let currentAppointments: Appointment[] = cachedList ?? [];
  let currentDoctorPhotos = new Map((getCachedCatalog()?.doctors ?? []).filter((d) => d.photo).map((d) => [d.id, d.photo!]));

  const load = async (): Promise<void> => {
    try {
      const [all, catalog] = await Promise.all([myAppointments(), loadCatalog()]);
      if (session) {
        setCachedAppointments(session.uid, all);
      }
      currentAppointments = all;
      currentDoctorPhotos = new Map(catalog.doctors.filter((d) => d.photo).map((d) => [d.id, d.photo!]));
      if (!body.isConnected) return;
      body.innerHTML = buildSections(all, currentDoctorPhotos);
    } catch (e) {
      console.error(e);
      if (body.isConnected) {
        body.innerHTML = `<p class="dr-empty">${esc(friendlyError(e))}</p>`;
      }
    }
  };

  body.addEventListener("click", async (e) => {
    const t = e.target as Element;

    // Schedule details sheet trigger (especially on mobile)
    const scheduleBtn = t.closest<HTMLElement>("[data-schedule-id]");
    if (scheduleBtn) {
      const id = scheduleBtn.dataset.scheduleId;
      const a = currentAppointments.find((x) => x.id === id);
      if (a) {
        openScheduleSheet(a, currentDoctorPhotos.get(a.doctorId));
        return;
      }
    }

    const li = t.closest<HTMLElement>(".ap-card");
    if (!li) return;
    const confirmBox = li.querySelector<HTMLElement>(".ap-confirm-box");
    if (!confirmBox) return;
    if (t.closest("[data-cancel]")) {
      confirmBox.hidden = false;
      confirmBox.style.display = "flex";
    }
    if (t.closest("[data-no]")) {
      confirmBox.hidden = true;
      confirmBox.style.display = "none";
    }
    if (t.closest("[data-yes]")) {
      const msg = confirmBox.querySelector<HTMLElement>(".auth-msg")!;
      const all = await myAppointments();
      const a = all.find((x) => x.id === li.dataset.id);
      if (!a) return;
      confirmBox.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        await cancelAppointment(a);
        confirmBox.hidden = true;
        confirmBox.style.display = "none";
        await load();
      } catch (err) {
        msg.textContent = err instanceof BookingError ? err.message : friendlyError(err);
        confirmBox.querySelectorAll("button").forEach((b) => (b.disabled = false));
      }
    }
  });

  void load();
  // Trigger background check for any 1-day advance reminder emails
  fetch("/api/appointments/reminders").catch(() => {});
  return () => undefined;
};
