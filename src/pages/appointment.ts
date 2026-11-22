import { friendlyError } from "../auth";
import { elapsedSince } from "../clock";
import { BookingError, CANCEL_HOURS, canChange, cancelAppointment, formatDuration, getAppointment, isUpcoming, watchAppointment } from "../booking";
import { sessionWindows, formatDay } from "../booking";
import type { Appointment } from "../booking";
import { esc } from "../components/doctorCard";
import { icons } from "../icons";
import { currentSection } from "../router";
import { computeQueueEstimate } from "../queueEstimator";

const statusText = (a: Appointment): string =>
  a.status === "cancelled" ? "Cancelled" : isUpcoming(a) ? "Confirmed" : "Past visit";

const clock = (ms: number): string => {
  const t = elapsedSince(ms);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

// Where the patient is in the visit, set by the doctor's assistant. It follows the appointment live.
const visitBlock = (a: Appointment): string => {
  if (a.status === "cancelled") return "";
  if (a.visit === "checked-in") {
    return `<p class="ap-live"><strong>You are checked in.</strong> The doctor is seeing you now. Time so far: <span data-since="${a.checkedInAt}">${clock(a.checkedInAt)}</span></p>`;
  }
  if (a.visit === "done") {
    const kind = a.patientType === "follow-up" ? "follow-up visit" : "new patient visit";
    return `<p class="ap-live"><strong>Visit finished.</strong> Time with the doctor: ${formatDuration(a.durationSec)}. Fee charged: ৳${a.feeCharged.toLocaleString("en")} (${kind}).</p>`;
  }
  if (a.visit === "no-show") return `<p class="ap-live">You were marked as not arrived for this booking.</p>`;
  if (a.visit === "rejected") return `<p class="ap-live">The doctor could not see you for this booking.</p>`;
  return "";
};

const page = (a: Appointment, flag: string): string => {
  const w = sessionWindows[a.session];
  const title = flag === "booked" ? "Appointment confirmed" : flag === "rescheduled" ? "Appointment rescheduled" : "Appointment";
  const est = computeQueueEstimate(a);
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>${title}</h1>
    <p class="lead">${esc(a.doctorName)} · ${esc(formatDay(a.date))}</p>
  </header>

  <div class="ap-detail">
    <div class="tok" aria-label="Your token number">
      <span>Your token</span>
      <strong>${a.token}</strong>
      <p>Your place in the queue for this session.</p>
    </div>

    <div>
      <div id="ap-visit">${visitBlock(a)}</div>

      ${
        a.status !== "cancelled"
          ? `
      <div class="ap-sheet-ai-timer ap-sat--${est.status}" style="margin-bottom: 1.5rem;">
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

      <ul class="dd-facts">
        <li><span>Doctor</span><strong><a class="text-link" href="#/doctor/${esc(a.doctorId)}">${esc(a.doctorName)}</a></strong></li>
        <li><span>Specialty</span><strong>${esc(a.specialty)}</strong></li>
        <li><span>Hospital</span><strong>${a.clinicId ? `<a class="text-link" href="#/clinic/${esc(a.clinicId)}">${esc(a.hospital)}</a>` : esc(a.hospital)}, ${esc(a.area)}</strong></li>
        <li><span>Date</span><strong>${esc(formatDay(a.date))}</strong></li>
        <li><span>Session</span><strong>${w.name}, ${w.time}</strong></li>
        <li><span>Fee</span><strong>৳${a.fee.toLocaleString("en")}, paid at the hospital</strong></li>
        <li><span>Status</span><strong>${statusText(a)}</strong></li>
      </ul>

      ${
        a.status === "booked" && isUpcoming(a)
          ? `<p class="doc-note ap-tip">Please arrive 15 minutes before the session starts and tell the desk your token number. Live queue tracking is coming soon.</p>`
          : ""
      }

      <div class="svc-actions ap-buttons">
        ${
          canChange(a)
            ? `<a class="btn btn--solid btn--plain" href="#/reschedule/${esc(a.id)}"><span class="btn-inner"><span class="btn-text">Reschedule</span></span></a>
               <button class="link-btn" type="button" id="ap-cancel">Cancel appointment</button>`
            : isUpcoming(a)
              ? `<span class="ap-note">Cannot be changed in the last ${CANCEL_HOURS} hours</span>`
              : ""
        }
        <a class="ulink" href="#/appointments"><span>My appointments</span>${icons.arrowRight}</a>
      </div>
      <div class="ap-confirm" id="ap-confirm" hidden>
        <span>Cancel this appointment?</span>
        <button class="link-btn" type="button" id="ap-yes">Yes, cancel it</button>
        <button class="link-btn" type="button" id="ap-no">Keep it</button>
        <span class="auth-msg" id="ap-msg" role="alert"></span>
      </div>
    </div>
  </div>
</div>`;
};

export const renderAppointment = (): string => `<div id="ap-root"><div class="wrap"><p class="dr-empty">Loading…</p></div></div>`;

export const initAppointment = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#ap-root")!;
  const id = currentSection();
  const flag = location.hash.includes("?booked") ? "booked" : location.hash.includes("?rescheduled") ? "rescheduled" : "";

  const show = async (): Promise<void> => {
    const a = await getAppointment(id);
    if (!root.isConnected) return;
    if (!a) {
      root.innerHTML = `<div class="wrap"><header class="doc-hero"><h1>Appointment not found</h1><p class="lead">We could not find this appointment.</p><div class="svc-actions"><a class="ulink" href="#/appointments"><span>My appointments</span>${icons.arrowRight}</a></div></header></div>`;
      return;
    }
    root.innerHTML = page(a, flag);

    const box = root.querySelector<HTMLElement>("#ap-confirm")!;
    root.querySelector("#ap-cancel")?.addEventListener("click", () => (box.hidden = false));
    root.querySelector("#ap-no")?.addEventListener("click", () => (box.hidden = true));
    root.querySelector("#ap-yes")?.addEventListener("click", async () => {
      const msg = root.querySelector<HTMLElement>("#ap-msg")!;
      box.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        await cancelAppointment(a);
        await show();
      } catch (e) {
        msg.textContent = e instanceof BookingError ? e.message : friendlyError(e);
        box.querySelectorAll("button").forEach((b) => (b.disabled = false));
      }
    });
  };

  void show();

  // Follow the appointment live, and keep the timer running while the patient is checked in.
  const stopWatching = watchAppointment(id, (a) => {
    const box = root.querySelector<HTMLElement>("#ap-visit");
    if (box) box.innerHTML = visitBlock(a);
  });
  const tick = window.setInterval(() => {
    root.querySelectorAll<HTMLElement>("[data-since]").forEach((el) => (el.textContent = clock(Number(el.dataset.since))));
  }, 1000);
  return () => {
    stopWatching();
    window.clearInterval(tick);
  };
};
