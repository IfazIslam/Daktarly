import { friendlyError, getSession } from "../auth";
import { BookingError, BOOK_DAYS_AHEAD, bookAppointment, formatDay, seatsLeft, sessionStart, sessionWindows } from "../booking";
import type { Appointment } from "../booking";
import type { Doctor, Slot } from "../doctorsData";
import { toISO } from "../auth";
import { initCombo } from "./combo";
import { initDatePicker, renderDateField } from "./datepicker";
import { esc } from "./doctorCard";

// "Book an appointment": choose a doctor (on a hospital page), a date the doctor sits, and a session.
// The same widget is used on doctor pages, hospital pages and when rescheduling.

export interface BookingOptions {
  doctors: Doctor[]; // the doctors that can be chosen
  doctorId?: string; // fixed doctor (doctor page and rescheduling)
  source: "database" | "sample";
  reschedule?: Appointment; // the appointment being moved
}

export const renderBooking = (title = "Book an appointment"): string => `
<section class="pf-block bk" id="bk-root" data-section="book">
  <h2>${title}</h2>
  <div id="bk-body"></div>
</section>`;

const slotOrder: Slot[] = ["morning", "afternoon", "evening"];

export const initBooking = (root: HTMLElement, o: BookingOptions): void => {
  const body = root.querySelector<HTMLElement>("#bk-body")!;
  const session = getSession();

  if (!session) {
    body.innerHTML = `<p class="bk-hint">Log in to book. You will get a token number for your place in the queue.</p>
      <div class="svc-actions"><a class="btn btn--solid btn--plain" href="#/login"><span class="btn-inner"><span class="btn-text">Log in to book</span></span></a></div>`;
    return;
  }
  if (o.source === "sample") {
    body.innerHTML = `<p class="bk-hint">Booking is not available right now. Please try again later.</p>`;
    console.warn("Booking needs the doctors in Firestore. Run `npm run seed` (see FIREBASE_SETUP.md).");
    return;
  }
  if (!o.doctors.length) {
    body.innerHTML = `<p class="bk-hint">No doctors from this place can be booked yet.</p>`;
    return;
  }

  const fixed = o.doctors.find((d) => d.id === o.doctorId) ?? (o.doctors.length === 1 ? o.doctors[0] : null);
  let doctor: Doctor | null = fixed;
  let date = "";
  let slot: Slot | "" = "";

  const choose =
    o.doctors.length > 1 && !fixed
      ? `<div class="field combo combo--select" data-combo="bk-doc">
           <label class="field-label" for="bk-doc-input">Doctor</label>
           <input id="bk-doc-input" type="text" readonly placeholder="Choose a doctor" role="combobox" aria-expanded="false" aria-controls="list-bk-doc" />
           <ul class="combo-list" id="list-bk-doc" role="listbox"></ul>
         </div>`
      : "";

  body.innerHTML = `
    ${o.reschedule ? `<p class="bk-hint">You are moving your appointment on <strong>${esc(formatDay(o.reschedule.date))}</strong>. It is cancelled only when the new booking is confirmed.</p>` : ""}
    <div class="bk-fields">
      ${choose}
      ${renderDateField("bk-date", "Date", "date", doctor ? "Choose a date" : "Choose a doctor first")}
    </div>
    <div class="bk-sessions" id="bk-sessions" aria-live="polite"><p class="bk-hint">Choose a date to see the sessions.</p></div>
    <p class="bk-summary" id="bk-summary" hidden></p>
    <p class="auth-msg" id="bk-msg" role="alert"></p>
    <button class="btn btn--solid btn--plain" type="button" id="bk-confirm" disabled><span class="btn-inner"><span class="btn-text">${o.reschedule ? "Confirm new time" : "Confirm booking"}</span></span></button>`;

  const sessions = body.querySelector<HTMLElement>("#bk-sessions")!;
  const summary = body.querySelector<HTMLElement>("#bk-summary")!;
  const msg = body.querySelector<HTMLElement>("#bk-msg")!;
  const confirm = body.querySelector<HTMLButtonElement>("#bk-confirm")!;
  const dateRoot = body.querySelector<HTMLElement>("[data-datepick]")!;
  const dateInput = dateRoot.querySelector<HTMLInputElement>("input")!;

  const say = (text: string): void => {
    msg.textContent = text;
  };

  const showSummary = (): void => {
    confirm.disabled = !(doctor && date && slot);
    if (doctor && date && slot) {
      const w = sessionWindows[slot];
      summary.hidden = false;
      summary.innerHTML = `${esc(doctor.name)} · ${esc(formatDay(date))} · ${w.name}, ${w.time}<br /><span>Fee ৳${doctor.fee.toLocaleString("en")}, paid at the hospital. You get your token when you confirm.</span>`;
    } else {
      summary.hidden = true;
    }
  };

  const loadSessions = async (): Promise<void> => {
    slot = "";
    showSummary();
    if (!doctor || !date) {
      sessions.innerHTML = `<p class="bk-hint">Choose a date to see the sessions.</p>`;
      return;
    }
    const d = doctor;
    sessions.innerHTML = `<p class="bk-hint">Loading sessions…</p>`;
    try {
      const left = await seatsLeft(d, date);
      if (doctor !== d) return; // another doctor was chosen meanwhile
      const now = Date.now();
      sessions.innerHTML = `<div class="opts opts--stack" role="radiogroup" aria-label="Session">${slotOrder
        .filter((s) => d.slots.includes(s))
        .map((s) => {
          const w = sessionWindows[s];
          const seats = left[s] ?? 0;
          const closed = sessionStart(date, s).getTime() <= now;
          const off = closed || seats === 0;
          const note = closed ? "Closed" : seats === 0 ? "Full" : `${seats} ${seats === 1 ? "seat" : "seats"} left`;
          return `<label class="opt opt--session${off ? " is-off" : ""}"><input type="radio" name="session" value="${s}"${off ? " disabled" : ""} /><span><strong>${w.name}</strong> ${w.time}<em>${note}</em></span></label>`;
        })
        .join("")}</div>`;
    } catch (e) {
      sessions.innerHTML = `<p class="bk-hint">${esc(friendlyError(e))}</p>`;
    }
  };

  const picker = initDatePicker(dateRoot, {
    min: toISO(new Date()),
    max: toISO(new Date(Date.now() + BOOK_DAYS_AHEAD * 86400000)),
    startAt: "day",
    format: "short",
    isDisabled: (d) => !doctor || !doctor.days.includes(d.getDay()),
    onChange: (iso) => {
      date = iso;
      say("");
      void loadSessions();
    },
  });

  const setDoctor = (d: Doctor | null): void => {
    doctor = d;
    picker.set("");
    date = "";
    dateInput.disabled = !d;
    dateInput.placeholder = d ? "Choose a date" : "Choose a doctor first";
    say("");
    void loadSessions();
  };
  dateInput.disabled = !doctor;

  const combo = body.querySelector<HTMLElement>("[data-combo]");
  if (combo) {
    const labels = o.doctors.map((d) => `${d.name} · ${d.specialty}`);
    initCombo(combo, labels, { readonly: true });
    combo.querySelector("input")!.addEventListener("change", (e) => {
      const i = labels.indexOf((e.target as HTMLInputElement).value);
      setDoctor(i >= 0 ? o.doctors[i] : null);
    });
  }

  sessions.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.name === "session") {
      slot = input.value as Slot;
      say("");
      showSummary();
    }
  });

  confirm.addEventListener("click", async () => {
    if (!doctor || !date || !slot) return;
    confirm.disabled = true;
    say("");
    try {
      const made = await bookAppointment(doctor, date, slot, o.reschedule);
      location.hash = `#/appointment/${made.id}?${o.reschedule ? "rescheduled" : "booked"}`;
    } catch (e) {
      say(e instanceof BookingError ? e.message : friendlyError(e));
      confirm.disabled = false;
      void loadSessions(); // the seat numbers may have changed
    }
  });
};
