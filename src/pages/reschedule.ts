import { BookingError, CANCEL_HOURS, canChange, getAppointment, whenText } from "../booking";
import { initBooking, renderBooking } from "../components/booking";
import { esc } from "../components/doctorCard";
import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import { currentSection } from "../router";

export const renderReschedule = (): string => `<div id="rs-root"><div class="wrap"><p class="dr-empty">Loading…</p></div></div>`;

export const initReschedule = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#rs-root")!;
  const id = currentSection();

  void Promise.all([getAppointment(id), loadCatalog()]).then(([appointment, catalog]) => {
    if (!root.isConnected) return;
    const stop = (title: string, text: string): void => {
      root.innerHTML = `<div class="wrap"><header class="doc-hero"><h1>${title}</h1><p class="lead">${text}</p><div class="svc-actions"><a class="ulink" href="#/appointments"><span>My appointments</span>${icons.arrowRight}</a></div></header></div>`;
    };
    if (!appointment) return stop("Appointment not found", "We could not find this appointment.");
    if (!canChange(appointment)) {
      return stop("This appointment cannot be changed", `An appointment can only be rescheduled up to ${CANCEL_HOURS} hours before it starts, and only if it is still active.`);
    }
    const doctor = catalog.doctors.find((d) => d.id === appointment.doctorId);
    if (!doctor) return stop("Doctor not found", "This doctor is no longer listed.");

    root.innerHTML = `
<div class="wrap">
  <header class="doc-hero">
    <h1>Reschedule</h1>
    <p class="lead">${esc(doctor.name)} · currently ${esc(whenText(appointment))}</p>
  </header>
  <div class="pf-grid"><div class="pf-main">${renderBooking("Choose a new time")}</div></div>
</div>`;
    initBooking(root.querySelector<HTMLElement>("#bk-root")!, { doctors: [doctor], doctorId: doctor.id, source: catalog.source, reschedule: appointment });
  }).catch((e) => {
    console.error(e);
    root.innerHTML = `<div class="wrap"><p class="dr-empty">${e instanceof BookingError ? esc(e.message) : "Something went wrong. Please try again."}</p></div>`;
  });

  return () => undefined;
};
