import { button } from "../components/button";

export const serviceSections: [string, string][] = [
  ["how-it-works", "How it works"],
  ["booking", "Appointment booking"],
  ["live-queue", "Live wait time"],
  ["doctors", "Hospitals and doctors"],
  ["ratings", "Ratings and reviews"],
  ["chat", "AI chat"],
  ["partners", "For hospitals"],
];

const points = (items: string[]): string =>
  `<ul class="points">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

const step = (n: string, title: string, text: string): string =>
  `<div class="step"><span class="step-num">${n}</span><h3>${title}</h3><p>${text}</p></div>`;

const row = (id: string, title: string, body: string, tag = ""): string => `
<section class="svc" data-section="${id}">
  <div class="wrap">
    <div class="svc-row">
      <div class="svc-head">${tag}<h2>${title}</h2></div>
      <div class="svc-body">${body}</div>
    </div>
  </div>
</section>`;

const example = `
  <div class="example" aria-label="Example of the live wait screen">
    <p class="example-label">Example · Dr. Nusrat Jahan, General Medicine</p>
    <dl>
      <div><dt>Until your turn</dt><dd>2h 15m</dd></div>
      <div><dt>Your serial</dt><dd>No. 8</dd></div>
      <div><dt>Patients ahead</dt><dd>7</dd></div>
      <div><dt>Arrive by</dt><dd>6:40 PM</dd></div>
    </dl>
  </div>`;

export const renderServices = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>Services</h1>
    <p class="lead">Daktarly is a universal booking platform for hospitals and doctors in Bangladesh. Book an appointment, see how long you will really wait, and read honest ratings before you choose.</p>
    <nav class="chips" aria-label="Services sections">
      ${serviceSections.map(([id, label]) => `<a class="chip" href="#/services/${id}">${label}</a>`).join("")}
    </nav>
  </header>
</div>

<section class="svc" data-section="how-it-works">
  <div class="wrap">
    <div class="svc-row svc-row--stack">
      <div class="svc-head"><h2>How Daktarly works</h2></div>
      <div class="svc-body">
        <p>Four steps take you from “I need a doctor” to a visit you can plan your day around.</p>
        <div class="steps">
          ${step("01", "Find", "Search by doctor, specialty, hospital or symptom, and compare ratings and fees.")}
          ${step("02", "Book", "Pick an open slot on the doctor’s calendar and confirm. Your serial number arrives at once.")}
          ${step("03", "Track", "Watch a live countdown to your turn and see when you should leave home.")}
          ${step("04", "Visit and rate", "See the doctor, then rate the visit so the next patient can choose better.")}
        </div>
      </div>
    </div>
  </div>
</section>

${row(
  "booking",
  "Book from your phone, not a phone queue",
  `<p>In most places an appointment still means calling a number, queueing in person or hoping a serial number holds. On Daktarly you choose a doctor, pick a slot and get your confirmation online.</p>
   ${points([
     "Real slots, set by each doctor",
     "A confirmed serial number the moment you book",
     "Change or cancel without calling anyone",
     "One account for every registered hospital",
   ])}
   <div class="svc-actions">${button("Order Now", "#/login", "link")}${button("How it works", "#/services/how-it-works", "link-ink")}</div>`,
)}

${row(
  "live-queue",
  "Know when to leave home",
  `<p>Book tonight and Daktarly shows a live countdown to your turn tomorrow: how many patients are ahead of you and roughly when you should arrive. The estimate updates as the doctor’s day unfolds, so a slow morning does not leave you sitting in a waiting room.</p>
   ${points([
     "A countdown to your turn",
     "A suggested arrival time",
     "Updates as earlier appointments finish",
     "A reminder when you are almost next",
   ])}
   ${example}`,
)}

${row(
  "doctors",
  "One platform, many hospitals",
  `<p>Hospitals register on Daktarly and add their own doctors. Doctors who practise at several hospitals can list them all on one profile. Patients see what each hospital offers and how its patients rate it, all in the same place.</p>
   ${points([
     "Profiles with specialty, hospital, chamber hours and fees",
     "Hospital pages listing departments and services",
     "Doctors who work at several hospitals appear once",
     "Side-by-side comparison before you book",
   ])}
   <div class="svc-actions">${button("Meet our doctors", "#/doctors", "link")}</div>`,
)}

${row(
  "ratings",
  "Choose with real feedback",
  `<p>After a visit, patients rate the doctor and the hospital. Only people who completed a booked appointment can review, so ratings come from real visits. Each rating also reflects how accurate the wait estimate was.</p>
   ${points([
     "Reviews from verified visits only",
     "Separate ratings for doctors and hospitals",
     "A wait-time accuracy score",
     "Doctors can reply, but not delete",
   ])}`,
)}

${row(
  "chat",
  "Ask before you book",
  `<p>Not sure which kind of doctor you need? Describe how you feel in the chat and Daktarly will suggest a specialty to look for and answer questions about the platform. During development the assistant runs on Google’s Gemini through Google AI Studio.</p>
   <p>It does not diagnose and it is not for emergencies. If it is urgent, go to the nearest hospital or call 999.</p>
   <div class="svc-actions">${button("Open chat", "#/chat", "link-ink")}</div>`,
  '<span class="tag">Coming soon</span>',
)}

${row(
  "partners",
  "For hospitals and doctors",
  `<p>Daktarly grows through verified partners. Read how registration works, apply with your details and documents, and once our team has verified everything you can add your doctors, services and schedules.</p>
   ${points([
     "Apply from the footer of any page",
     "Every hospital and doctor is verified",
     "Add doctors, departments and schedules once approved",
     "Reach patients across the country",
   ])}
   <div class="svc-actions">${button("Register your hospital or practice", "#/partners/apply", "link")}</div>`,
)}

<section class="svc svc--last">
  <div class="wrap">
    <div class="svc-row">
      <div class="svc-head"><h2>Ready to book your next appointment?</h2></div>
      <div class="svc-body">
        <p>Log in to find a doctor and see how long you will wait.</p>
        <div class="svc-actions">${button("Order Now", "#/login", "link")}</div>
      </div>
    </div>
  </div>
</section>`;
