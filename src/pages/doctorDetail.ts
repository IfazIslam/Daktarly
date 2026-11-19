import { avatar, esc } from "../components/doctorCard";
import { initBooking, renderBooking } from "../components/booking";
import { photoImg } from "../cloudinary";
import { initReviews, renderReviews } from "../components/reviews";
import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import { getSession, isStaff } from "../auth";
import { slotLabels } from "../doctorsData";
import type { Doctor } from "../doctorsData";
import { currentSection } from "../router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { hospitalInvite, ApplyError } from "../applications";
import { initReport, initReportAdminOnly, renderReport } from "../components/report";

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// The next date (today or later) on which the doctor sits, e.g. "Sunday, 15 November".
const nextAvailable = (d: Doctor): string => {
  const now = new Date();
  for (let i = 0; i < 14; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (d.days.includes(day.getDay())) {
      const label = day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
      return i === 0 ? `Today, ${label}` : label;
    }
  }
  return "";
};

const slotsText = (d: Doctor): string => d.slots.map((s) => slotLabels[s] ?? s).join(", ");

const block = (title: string, body: string): string => `
<section class="pf-block">
  <h2>${title}</h2>
  ${body}
</section>`;

const page = (d: Doctor): string => {
  const next = nextAvailable(d);
  const preview = isStaff(getSession());
  // Signed-in patients get the Back button in the header, so no second link is needed.
  const back = getSession() ? "" : `<a class="ulink ulink--ink back-inline" href="#/doctors/find">${icons.arrowLeft}<span>All doctors</span></a>`;
  return `
<div class="wrap">
  <header class="doc-hero dd-hero">
    <div class="dd-copy">
      ${back}
      <h1>${esc(d.name)}</h1>
      <p class="lead">${esc(d.specialty)} · ${d.clinicId ? `<a class="text-link" href="#/clinic/${esc(d.clinicId)}">${esc(d.hospital)}</a>` : esc(d.hospital)}</p>
      <div class="svc-actions">
        ${getSession()?.role === "hospital_admin" ? `<button class="btn btn--solid btn--plain" type="button" id="dd-invite"><span class="btn-inner"><span class="btn-text">Invite to our hospital</span></span></button><p class="auth-msg" id="dd-invite-msg" role="status"></p>` : preview ? `<p class="doc-note">This is how patients see your page. Booking is hidden while you preview.</p>` : `<button class="btn btn--solid btn--plain" type="button" id="dd-book"><span class="btn-inner"><span class="btn-text">Book appointment</span></span></button>`}
      </div>
    </div>
    <div class="dd-photo">${d.photo ? photoImg(d.photo, { w: 416, h: 416, eager: true }) : avatar}</div>
  </header>

  <dl class="dash-stats">
    <div><dt>Rating</dt><dd id="dd-rating">${d.rating > 0 ? d.rating.toFixed(1) : "New"}</dd><dd class="dd-sub" id="dd-rating-sub">${d.rating > 0 ? "Sample rating" : "No reviews yet"}</dd></div>
    <div><dt>Consultation fee</dt><dd>৳${d.fee.toLocaleString("en")}</dd>${d.feeFollowUp ? `<dd class="dd-sub">Follow-up within ${d.followUpDays ?? 15} days: ৳${d.feeFollowUp.toLocaleString("en")}</dd>` : ""}</div>
    <div><dt>Experience</dt><dd>${d.experience}</dd><dd class="dd-sub">${d.experience === 1 ? "year" : "years"}</dd></div>
    <div><dt>Patients treated</dt><dd id="dd-treated">${(d.treated ?? 0).toLocaleString("en")}</dd><dd class="dd-sub" id="dd-treated-sub">${d.treated ? "seen through Daktarly" : "none yet"}</dd></div>
  </dl>

  <div class="pf-grid">
    <div class="pf-main">
      ${preview ? "" : renderBooking(`Book an appointment with ${esc(d.name)}`)}

      ${block(
        "About",
        `<p>${esc(d.about)}</p>
         ${d.bio ? `<blockquote class="pf-quote"><p>${esc(d.bio)}</p><footer>In ${esc(d.name.replace(/^Dr\.\s*/, "Dr. "))}’s own words</footer></blockquote>` : ""}`,
      )}

      ${d.treats.length ? block("What I treat", `<ul class="points">${d.treats.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`) : ""}

      ${block(
        "Qualifications",
        `<ul class="dd-facts">
           <li><span>Degrees</span><strong>${esc(d.degrees)}</strong></li>
           <li><span>Specialty</span><strong>${esc(d.specialty)}</strong></li>
           <li><span>Experience</span><strong>${d.experience} ${d.experience === 1 ? "year" : "years"}</strong></li>
         </ul>`,
      )}

      ${block(
        "Availability",
        `${next ? `<p class="dd-next">Next available: <strong>${next}</strong></p>` : `<p>No chamber days are listed yet.</p>`}
         <ul class="dd-facts">
           ${dayNames
             .map((name, i) =>
               d.days.includes(i)
                 ? `<li><span>${name}</span><strong>${slotsText(d)}</strong></li>`
                 : `<li class="is-off"><span>${name}</span><strong>Not available</strong></li>`,
             )
             .join("")}
         </ul>`,
      )}

      ${block(
        "Where to find the doctor",
        `<p>${d.clinicId ? `<a class="text-link" href="#/clinic/${esc(d.clinicId)}">${esc(d.hospital)}</a>` : esc(d.hospital)}, ${esc(d.area)}, Dhaka</p>
         `,
      )}
    </div>

    <aside class="pf-side">
      ${renderReviews(`What patients say`)}
    </aside>
  </div>

  ${isStaff(getSession()) ? "" : renderReport()}
</div>`;
};

export const renderDoctorDetail = (): string => `<div id="dd-root"><div class="wrap"><p class="dr-empty">Loading…</p></div></div>`;

export const initDoctorDetail = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#dd-root")!;
  const id = currentSection();

  void loadCatalog().then(async (catalog) => {
    if (!root.isConnected) return; // the person already left this page
    const doctor = catalog.doctors.find((d) => d.id === id);
    if (!doctor) {
      // A doctor suspended by Daktarly is hidden from the lists. Only the administrator can still open the page.
      const hidden = db && id ? await getDoc(doc(db, "doctors", id)).catch(() => null) : null;
      const until = (hidden?.data()?.suspendedUntil as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      if (!root.isConnected) return;
      if (hidden?.exists() && until > Date.now()) {
        const name = String(hidden.data()?.name ?? "This doctor");
        document.title = `${name} · Daktarly`;
        root.innerHTML = `<div class="wrap"><header class="doc-hero"><h1>${esc(name)}</h1><p class="lead">This doctor is temporarily unavailable.</p><div class="svc-actions"><a class="ulink" href="#/doctors/find"><span>Find a doctor</span>${icons.arrowRight}</a></div></header><div id="rp-admin"></div></div>`;
        initReportAdminOnly(root.querySelector<HTMLElement>("#rp-admin")!, { id, name });
        return;
      }
      document.title = "Doctor not found · Daktarly";
      root.innerHTML = `<div class="wrap"><header class="doc-hero"><h1>Doctor not found</h1><p class="lead">We could not find this doctor. They may have been removed.</p><div class="svc-actions"><a class="ulink" href="#/doctors/find"><span>Find a doctor</span>${icons.arrowRight}</a></div></header></div>`;
      return;
    }
    document.title = `${doctor.name} · Daktarly`;
    root.innerHTML = page(doctor);

    const inviteButton = root.querySelector<HTMLButtonElement>("#dd-invite");
    inviteButton?.addEventListener("click", async () => {
      if (!window.confirm(`Invite ${doctor.name} to join your hospital? They will receive an email and must approve before being listed.`)) return;
      inviteButton.disabled = true;
      const message = root.querySelector<HTMLElement>("#dd-invite-msg");
      if (message) message.textContent = "Sending invitation…";
      try {
        await hospitalInvite(doctor.id);
        if (message) message.textContent = `Invitation sent to ${doctor.name}.`;
        inviteButton.textContent = "Invitation sent";
      } catch (error) {
        if (message) message.textContent = error instanceof ApplyError ? error.message : "The invitation could not be sent. Please try again.";
        inviteButton.disabled = false;
      }
    });

    root.querySelector("#dd-book")?.addEventListener("click", () => {
      root.querySelector("#bk-root")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    const bookingBox = root.querySelector<HTMLElement>("#bk-root");
    if (bookingBox) initBooking(bookingBox, { doctors: [doctor], doctorId: doctor.id, source: catalog.source });

    // The saved copy of the doctor list can be a few minutes old, so the treated count is always read fresh.
    if (db) {
      void getDoc(doc(db, "doctors", doctor.id))
        .then((snap) => {
          const n = Number(snap.data()?.treated ?? 0);
          if (!root.isConnected || !Number.isFinite(n)) return;
          root.querySelector("#dd-treated")!.textContent = n.toLocaleString("en");
          root.querySelector("#dd-treated-sub")!.textContent = n ? "seen through Daktarly" : "none yet";
        })
        .catch((e) => console.warn("Could not read the treated count:", e));
    }

    const reportBox = root.querySelector<HTMLElement>("#rp-root");
    if (reportBox) initReport(reportBox, { id: doctor.id, name: doctor.name });

    // Once patient reviews exist, the rating shown is their average instead of the sample number.
    initReviews(root.querySelector<HTMLElement>("#rv-root")!, {
      type: "doctor",
      id: doctor.id,
      name: doctor.name,
      onSummary: (s) => {
        if (!s.count) return;
        root.querySelector("#dd-rating")!.textContent = s.average.toFixed(1);
        root.querySelector("#dd-rating-sub")!.textContent = `${s.count} patient ${s.count === 1 ? "review" : "reviews"}`;
      },
    });
  });

  return () => undefined;
};
