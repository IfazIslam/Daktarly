import { doctorAvatar, esc } from "../components/doctorCard";
import { initBooking, renderBooking } from "../components/booking";
import { initReviews, renderReviews } from "../components/reviews";
import { icons } from "../icons";
import { loadCatalog } from "../catalog";
import { getSession, isStaff } from "../auth";
import { openCropper } from "../components/cropper";
import { slotLabels } from "../doctorsData";
import type { Doctor } from "../doctorsData";
import { currentSection } from "../router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { hospitalInvite, ApplyError, doctorCoverSave, isSuperAdmin } from "../applications";
import { initReport, initReportAdminOnly, renderReport } from "../components/report";
import { showTopToast } from "../components/toast";
import { uploadImage, UploadNetworkError } from "../cloudinary";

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

const getCoverPhoto = (doctorId: string): string => {
  try {
    return localStorage.getItem(`daktarly_cover_${doctorId}`) || "";
  } catch {
    return "";
  }
};

interface AuthViewInfo {
  canViewPhone: boolean;
  phone: string;
  viewerBadge: string;
}

const page = (d: Doctor, authInfo?: AuthViewInfo): string => {
  const next = nextAvailable(d);
  const preview = isStaff(getSession());
  const coverUrl = getCoverPhoto(d.id);
  const defaultCover = new URL("../image/7.jpg", import.meta.url).href;
  const activeCover = coverUrl || defaultCover;
  // Always show the All doctors back button for both guests and signed-in members
  const back = `<a class="back-inline" href="#/doctors">${icons.arrowLeft}<span>All doctors</span></a>`;
  
  return `
<div class="wrap doctor-profile-wrap">
  <!-- Doctor Cover Photo Banner -->
  <div class="doctor-cover-banner" id="doctor-cover-banner" style="background-image: url('${activeCover}')">
    <div class="dcb-overlay"></div>
    ${preview ? `
      <div class="dcb-edit-wrap">
        <label class="btn btn--solid dcb-edit-btn dcb-edit-btn--desktop" for="cover-upload-input">
          <span class="btn-inner">
            <span class="btn-icon">${icons.pen}</span>
            <span class="btn-text">Change Cover Photo</span>
          </span>
        </label>
        <button class="dcb-pen-btn" type="button" id="dcb-cover-pen-btn" aria-label="Change Cover Photo">
          ${icons.pen}
        </button>
        <input type="file" id="cover-upload-input" accept="image/*" style="display:none;" />
      </div>` : ""
    }
    <div class="dcb-status-badge">
      <span class="topbar-pulse"></span>
      <span>BMDC Registered &amp; Verified Specialist</span>
    </div>
  </div>

  <!-- Doctor Hero Profile Card -->
  <header class="doc-hero dd-hero-redesign">
    <div class="dd-photo-container">
      <div class="dd-avatar-ring">
        ${doctorAvatar(d, true, 416)}
      </div>
      <span class="dd-verified-icon" title="BMDC Verified Specialist">${icons.shield}</span>
    </div>

    <div class="dd-copy-main">
      ${back}
      <div class="dd-title-row">
        <h1>${esc(d.name)}</h1>
        <span class="dd-experience-pill">${d.experience} Years Experience</span>
      </div>
      ${authInfo?.canViewPhone && authInfo.phone ? `
        <div class="dd-confidential-contact" style="display:inline-flex; align-items:center; gap:0.5rem; background:rgba(30,130,76,0.08); border:1px solid rgba(30,130,76,0.25); border-radius:8px; padding:0.4rem 0.85rem; margin-top:0.6rem; color:#1b5e34; font-size:0.88rem;">
          <span style="display:inline-flex; vertical-align:middle;">${icons.phone}</span>
          <span style="font-weight:600;">Contact:</span>
          <a href="tel:${esc(authInfo.phone)}" style="font-weight:700; color:#1b5e34; text-decoration:underline;">${esc(authInfo.phone)}</a>
          <span style="font-size:0.75rem; background:rgba(30,130,76,0.15); border-radius:4px; padding:0.15rem 0.45rem; font-weight:600; margin-left:0.35rem;">${esc(authInfo.viewerBadge)}</span>
        </div>` : ""
      }
      <p class="dd-lead">
        <strong>${esc(d.specialty)}</strong> · ${d.clinicId ? `<a class="text-link" href="#/clinic/${esc(d.clinicId)}">${esc(d.hospital)}</a>` : esc(d.hospital)} · ${esc(d.area)}
      </p>

      <div class="dd-badges-row">
        <span class="dd-badge-item">${icons.shield} BMDC Verified</span>
        <span class="dd-badge-item">${icons.clock} Live Token Queue</span>
        <span class="dd-badge-item">${icons.star} ${(d.rating > 0 ? d.rating.toFixed(1) : "5.0")} (${d.reviews} Patient Reviews)</span>
      </div>

      <div class="svc-actions dd-actions">
        ${getSession()?.role === "hospital_admin"
          ? (authInfo?.canViewPhone && authInfo.phone
              ? `<a class="btn btn--solid btn--plain" href="tel:${esc(authInfo.phone)}" id="dd-call-doc" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.6rem 1.25rem;"><span class="btn-inner"><span class="btn-icon">${icons.phone}</span><span class="btn-text">Call Doctor (${esc(authInfo.phone)})</span></span></a>`
              : `<button class="btn btn--solid btn--plain" type="button" id="dd-invite"><span class="btn-inner"><span class="btn-text">Invite to our hospital</span></span></button><p class="auth-msg" id="dd-invite-msg" role="status"></p>`
            )
          : preview
            ? `<p class="doc-note">This is how patients see your page. Booking is hidden while you preview.</p>`
            : `<button class="btn btn--solid btn--plain dd-primary-book" type="button" id="dd-book"><span class="btn-inner"><span class="btn-text">Book Appointment Slot</span><span class="btn-arrow">${icons.arrowRight}</span></span></button>`
        }
      </div>
    </div>
  </header>

  <!-- Modern Quick Stats Cards Grid -->
  <div class="doctor-stats-grid">
    <div class="dr-stat-card">
      <span class="dsc-label">Patient Rating</span>
      <strong class="dsc-val" id="dd-rating">${d.rating > 0 ? d.rating.toFixed(1) : "5.0"} ${icons.star}</strong>
      <span class="dsc-sub" id="dd-rating-sub">${d.reviews > 0 ? `${d.reviews} verified reviews` : "Verified rating"}</span>
    </div>

    <div class="dr-stat-card">
      <span class="dsc-label">Consultation Fee</span>
      <strong class="dsc-val">৳${d.fee.toLocaleString("en")}</strong>
      <span class="dsc-sub">${d.feeFollowUp ? `Follow-up: ৳${d.feeFollowUp.toLocaleString("en")} (${d.followUpDays ?? 15}d)` : "Standard fee"}</span>
    </div>

    <div class="dr-stat-card">
      <span class="dsc-label">Experience</span>
      <strong class="dsc-val">${d.experience}y</strong>
      <span class="dsc-sub">${esc(d.degrees)}</span>
    </div>

    <div class="dr-stat-card">
      <span class="dsc-label">Patients Treated</span>
      <strong class="dsc-val" id="dd-treated">${(d.treated ?? 0).toLocaleString("en")}+</strong>
      <span class="dsc-sub" id="dd-treated-sub">Through Daktarly Network</span>
    </div>
  </div>

  <div class="pf-grid">
    <div class="pf-main">
      ${preview ? "" : renderBooking(`Book an appointment with ${esc(d.name)}`)}

      ${authInfo?.canViewPhone && authInfo.phone ? block(
        "Direct Contact (Confidential)",
        `<div class="dd-confidential-card" style="background:#f4fbf7; border:1px solid #c2e5d3; border-radius:12px; padding:1.2rem; display:flex; align-items:center; gap:1rem;">
           <div style="width:42px; height:42px; border-radius:50%; background:#e1f5eb; display:flex; align-items:center; justify-content:center; color:#1b5e34; flex-shrink:0;">
             ${icons.phone}
           </div>
           <div style="flex:1; min-width:0;">
             <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
               <span style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:#1b5e34; font-weight:700;">Direct Phone Number</span>
               <span style="font-size:0.72rem; background:rgba(27,94,52,0.12); color:#1b5e34; border-radius:4px; padding:0.1rem 0.4rem; font-weight:600;">${esc(authInfo.viewerBadge)}</span>
             </div>
             <div style="margin-top:0.25rem;">
               <a href="tel:${esc(authInfo.phone)}" style="font-size:1.15rem; font-weight:700; color:#1b5e34; text-decoration:none;">${esc(authInfo.phone)}</a>
             </div>
             <p style="margin:0.25rem 0 0; font-size:0.78rem; color:rgba(27,94,52,0.8);">
               This contact number is private and confidential. Patients cannot see it. Only you, your affiliated hospital, and platform super administrators can see this.
             </p>
           </div>
         </div>`
      ) : ""}

      ${block(
        "About Doctor",
        `<p>${esc(d.about)}</p>
         ${d.bio ? `<blockquote class="pf-quote"><p>${esc(d.bio)}</p><footer>In ${esc(d.name.replace(/^Dr\.\s*/, "Dr. "))}’s own words</footer></blockquote>` : ""}`,
      )}

      ${d.treats.length ? block("Specialized Treatments & Care", `<div class="treats-chips">${d.treats.map((t) => `<span class="treat-chip">${icons.check} ${esc(t)}</span>`).join("")}</div>`) : ""}

      ${block(
        "Qualifications & Degrees",
        `<ul class="dd-facts">
           <li><span>Degrees</span><strong>${esc(d.degrees)}</strong></li>
           <li><span>Specialty</span><strong>${esc(d.specialty)}</strong></li>
           <li><span>Clinical Experience</span><strong>${d.experience} ${d.experience === 1 ? "year" : "years"}</strong></li>
         </ul>`,
      )}

      ${block(
        "Chamber Schedule & Availability",
        `${next ? `<p class="dd-next">Next available: <strong>${next}</strong></p>` : `<p>No chamber days are listed yet.</p>`}
         <ul class="dd-facts">
           ${dayNames
             .map((name, i) =>
               d.days.includes(i)
                 ? `<li><span>${name}</span><strong>${slotsText(d)}</strong></li>`
                 : `<li class="is-off"><span>${name}</span><strong>Chamber Closed</strong></li>`,
             )
             .join("")}
         </ul>`,
      )}

      ${block(
        "Chamber Hospital Location",
        `<p>${d.clinicId ? `<a class="text-link" href="#/clinic/${esc(d.clinicId)}"><strong>${esc(d.hospital)}</strong></a>` : `<strong>${esc(d.hospital)}</strong>`}, ${esc(d.area)}, Dhaka</p>`,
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
    const session = getSession();
    let isSuper = false;
    try {
      isSuper = await isSuperAdmin();
    } catch {}

    let livePhone = doctor.phone || "";
    let staffUid = "";
    let addedBy = "";
    let liveClinicId = doctor.clinicId || "";
    let liveHospital = doctor.hospital || "";

    if (db) {
      try {
        const snap = await getDoc(doc(db, "doctors", doctor.id));
        if (snap.exists()) {
          const sData = snap.data();
          if (typeof sData.phone === "string" && sData.phone) livePhone = sData.phone;
          if (typeof sData.staffUid === "string") staffUid = sData.staffUid;
          if (typeof sData.addedBy === "string") addedBy = sData.addedBy;
          if (typeof sData.clinicId === "string") liveClinicId = sData.clinicId;
          if (typeof sData.hospital === "string") liveHospital = sData.hospital;
        }
      } catch (e) {
        console.warn("Could not read live doctor data:", e);
      }
    }

    const isOwnDoctor = Boolean(
      session?.role === "doctor_admin" &&
      ((session.doctorId && session.doctorId === doctor.id) || (staffUid && session.uid === staffUid))
    );

    let isAffiliatedHospital = false;
    if (session?.role === "hospital_admin") {
      let cachedDocIds: string[] = [];
      let cachedClinicId = "";
      let cachedClinicName = "";
      try {
        const cachedRaw = localStorage.getItem(`daktarly_cached_hospital_${session.uid}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          cachedClinicId = parsed.clinic?.id || "";
          cachedClinicName = parsed.clinic?.name || "";
          cachedDocIds = (parsed.doctors || []).map((docItem: { id: string }) => docItem.id);
          const cachedDoc = (parsed.doctors || []).find((docItem: { id: string; phone?: string }) => docItem.id === doctor.id);
          if (cachedDoc?.phone && !livePhone) {
            livePhone = cachedDoc.phone;
          }
        }
      } catch {}

      const activeClinicId = session.clinicId || cachedClinicId;
      const myClinic = catalog.clinics.find((c) => c.id === activeClinicId);
      const activeClinicName = (myClinic?.name || cachedClinicName).trim().toLowerCase();

      if (cachedDocIds.includes(doctor.id)) {
        isAffiliatedHospital = true;
      } else if (addedBy && session.uid === addedBy) {
        isAffiliatedHospital = true;
      } else if (activeClinicId && liveClinicId && activeClinicId === liveClinicId) {
        isAffiliatedHospital = true;
      } else if (activeClinicName && liveHospital && activeClinicName === liveHospital.trim().toLowerCase()) {
        isAffiliatedHospital = true;
      }
    }

    const resolvedPhone = (livePhone || doctor.phone || "").trim();
    const canViewPhone = isSuper || isOwnDoctor || isAffiliatedHospital;
    const viewerBadge = isSuper ? "Super Admin View" : isOwnDoctor ? "Your Profile" : "Affiliated Hospital View";

    document.title = `${doctor.name} · Daktarly`;
    root.innerHTML = page(doctor, { canViewPhone, phone: resolvedPhone, viewerBadge });

    // Cover upload handler for doctor
    const fileInput = root.querySelector<HTMLInputElement>("#cover-upload-input");
    const penBtn = root.querySelector<HTMLButtonElement>("#dcb-cover-pen-btn");
    penBtn?.addEventListener("click", () => fileInput?.click());

    fileInput?.addEventListener("change", async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        try {
          const cropped = await openCropper({
            file,
            aspectRatio: 16 / 9,
            title: "Crop Doctor Cover Banner",
            shape: "rect",
          });
          if (cropped) {
            const banner = root.querySelector<HTMLElement>("#doctor-cover-banner");
            if (banner) banner.style.backgroundImage = `url('${cropped}')`;
            showTopToast("Uploading cover photo to Cloudinary…");

            const res = await fetch(cropped);
            const blob = await res.blob();
            const uploaded = await uploadImage(blob);

            try {
              localStorage.setItem(`daktarly_cover_${doctor.id}`, uploaded.url);
            } catch {}
            if (banner) banner.style.backgroundImage = `url('${uploaded.url}')`;

            await doctorCoverSave(uploaded.url).catch(() => undefined);
            showTopToast("Doctor cover photo uploaded successfully!");
          }
        } catch (err) {
          console.error("Cover crop or upload failed:", err);
          showTopToast(err instanceof UploadNetworkError ? "Network error uploading photo. Please check your connection." : "Failed to upload cover photo. Please try again.");
        }
      }
      fileInput.value = "";
    });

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
