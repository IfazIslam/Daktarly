import { friendlyError } from "../auth";
import { BookingError, CANCEL_HOURS, canChange, cancelAppointment, isUpcoming, myAppointments, whenText } from "../booking";
import type { Appointment } from "../booking";
import { avatar, esc } from "../components/doctorCard";
import { photoImg } from "../cloudinary";
import { loadCatalog } from "../catalog";

type Kind = "upcoming" | "past" | "cancelled";

const row = (a: Appointment, kind: Kind, doctorPhoto?: string): string => `
<li class="ap" data-id="${esc(a.id)}">
  <div class="ap-token"><span>Token</span><strong>${a.token}</strong></div>
  <div class="ap-main">
    <div class="ap-doctor">
      <div class="ap-doctor-photo">${doctorPhoto ? photoImg(doctorPhoto, { w: 96, h: 96, alt: a.doctorName }) : avatar}</div>
      <div class="ap-doctor-info">
        <strong><a href="#/appointment/${esc(a.id)}">${esc(a.doctorName)}</a></strong>
        <span>${esc(a.specialty)} · ${a.clinicId ? `<a href="#/clinic/${esc(a.clinicId)}">${esc(a.hospital)}</a>` : esc(a.hospital)}</span>
        <span>${esc(whenText(a))}</span>
      </div>
    </div>
  </div>
  <div class="ap-actions">${
    kind === "upcoming"
      ? canChange(a)
        ? `<a class="link-btn" href="#/reschedule/${esc(a.id)}">Reschedule</a><button class="link-btn" type="button" data-cancel>Cancel</button>`
        : `<span class="ap-note">Cannot be changed in the last ${CANCEL_HOURS} hours</span>`
      : kind === "past"
        ? `<a class="link-btn" href="#/doctor/${esc(a.doctorId)}">Book again</a>`
        : `<span class="ap-note">Cancelled</span>`
  }</div>
  <div class="ap-confirm" hidden>
    <span>Cancel this appointment?</span>
    <button class="link-btn" type="button" data-yes>Yes, cancel it</button>
    <button class="link-btn" type="button" data-no>Keep it</button>
    <span class="auth-msg" role="alert"></span>
  </div>
</li>`;

const section = (title: string, items: Appointment[], kind: Kind, empty: string, photos: Map<string, string>): string => `
<section class="svc">
  <div class="svc-row">
    <div class="svc-head"><h2>${title}</h2></div>
    ${items.length ? `<ul class="ap-list">${items.map((a) => row(a, kind, photos.get(a.doctorId))).join("")}</ul>` : `<p class="dr-empty">${empty}</p>`}
  </div>
</section>`;

export const renderAppointments = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>My appointments</h1>
    <p class="lead">Your tokens and visits. You can cancel or reschedule up to ${CANCEL_HOURS} hours before a session starts.</p>
  </header>
  <div id="ap-body"><p class="dr-empty">Loading your appointments…</p></div>
</div>`;

export const initAppointments = (): (() => void) => {
  const body = document.querySelector<HTMLElement>("#ap-body")!;

  const load = async (): Promise<void> => {
    try {
      const [all, catalog] = await Promise.all([myAppointments(), loadCatalog()]);
      if (!body.isConnected) return;
      const doctorPhotos = new Map(catalog.doctors.filter((d) => d.photo).map((d) => [d.id, d.photo!]));
      const now = new Date();
      const upcoming = all.filter((a) => isUpcoming(a, now));
      const past = all.filter((a) => ["booked", "completed"].includes(a.status) && !isUpcoming(a, now)).reverse();
      const cancelled = all.filter((a) => a.status === "cancelled").reverse();
      body.innerHTML =
        section("Upcoming", upcoming, "upcoming", `No upcoming appointments. <a class="text-link" href="#/doctors/find">Find a doctor</a> to book one.`, doctorPhotos) +
        (past.length ? section("Past", past, "past", "", doctorPhotos) : "") +
        (cancelled.length ? section("Cancelled", cancelled, "cancelled", "", doctorPhotos) : "");
    } catch (e) {
      console.error(e);
      body.innerHTML = `<p class="dr-empty">${esc(friendlyError(e))}</p>`;
    }
  };

  body.addEventListener("click", async (e) => {
    const t = e.target as Element;
    const li = t.closest<HTMLElement>(".ap");
    if (!li) return;
    const confirmBox = li.querySelector<HTMLElement>(".ap-confirm")!;
    if (t.closest("[data-cancel]")) confirmBox.hidden = false;
    if (t.closest("[data-no]")) confirmBox.hidden = true;
    if (t.closest("[data-yes]")) {
      const msg = confirmBox.querySelector<HTMLElement>(".auth-msg")!;
      const all = await myAppointments();
      const a = all.find((x) => x.id === li.dataset.id);
      if (!a) return;
      confirmBox.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        await cancelAppointment(a);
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
