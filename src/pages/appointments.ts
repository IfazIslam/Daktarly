import { friendlyError, getSession } from "../auth";
import { BookingError, CANCEL_HOURS, canChange, cancelAppointment, isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { photoImg } from "../cloudinary";
import { getCachedCatalog, loadCatalog } from "../catalog";
import { icons } from "../icons";

type Kind = "upcoming" | "past" | "cancelled";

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

const row = (a: Appointment, kind: Kind, doctorPhoto?: string): string => `
<li class="ap-card ${kind === "cancelled" ? "is-cancelled" : ""}" data-id="${esc(a.id)}">
  <div class="ap-card-left">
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
      <div class="ap-time-row">
        <span class="ap-time-icon">${icons.clock}</span>
        <span class="ap-time-text">${esc(whenText(a))}</span>
      </div>
    </div>
  </div>
  <div class="ap-card-actions">
    ${
      kind === "upcoming"
        ? canChange(a)
          ? `<a class="btn btn--solid btn--sm" href="#/reschedule/${esc(a.id)}">
               <span class="btn-inner"><span class="btn-text">Reschedule</span></span>
             </a>
             <button class="btn btn--ghost btn--sm btn--danger-ghost" type="button" data-cancel>
               <span class="btn-inner"><span class="btn-text">Cancel Visit</span></span>
             </button>`
          : `<span class="ap-lock-note">${icons.shield} Changes locked (under ${CANCEL_HOURS}h)</span>`
        : kind === "past"
          ? `<a class="btn btn--solid btn--sm" href="#/doctor/${esc(a.doctorId)}">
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

  const load = async (): Promise<void> => {
    try {
      const [all, catalog] = await Promise.all([myAppointments(), loadCatalog()]);
      if (session) {
        setCachedAppointments(session.uid, all);
      }
      if (!body.isConnected) return;
      const doctorPhotos = new Map(catalog.doctors.filter((d) => d.photo).map((d) => [d.id, d.photo!]));
      body.innerHTML = buildSections(all, doctorPhotos);
    } catch (e) {
      console.error(e);
      if (body.isConnected) {
        body.innerHTML = `<p class="dr-empty">${esc(friendlyError(e))}</p>`;
      }
    }
  };

  body.addEventListener("click", async (e) => {
    const t = e.target as Element;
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
  return () => undefined;
};
