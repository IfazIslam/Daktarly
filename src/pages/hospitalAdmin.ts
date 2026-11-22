import {
  ApplyError,
  hospitalDoctorRemove,
  hospitalDoctorSave,
  hospitalFindDoctors,
  hospitalInvite,
  hospitalInviteCancel,
  hospitalLoad,
  hospitalSave,
  hospitalPatientsLoad,
  hospitalCoverSave,
} from "../applications";
import type {
  DoctorProfileForm,
  FoundDoctor,
  HospitalDoctor,
  HospitalForm,
  SentInvite,
  HospitalPatientRow,
  Visit,
} from "../applications";
import { formatDuration } from "../booking";
import { inOrder } from "../staffLive";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { avatar } from "../components/doctorCard";
import { places, slotLabels, getDoctorPhone } from "../doctorsData";
import { loadClinicSummaries } from "../reviews";
import { openCropper } from "../components/cropper";
import { icons } from "../icons";
import { showTopToast } from "../components/toast";
import { syncHeaderNav } from "../components/header";
import { updateActiveMobileNav } from "../components/mobileNav";
import { getSession } from "../auth";
import { syncAccountMenu } from "../ui";
import { formatCompactFee } from "./staff";

export const esc = (s: unknown): string =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const CATALOG_KEY = "daktarly.catalog.v1";

const taka = (n: number): string => `৳${Math.round(n).toLocaleString("en")}`;
const hhmm = (ms: number): string => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayLabel = (d: string): string => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const todayStr = (): string => new Date().toISOString().slice(0, 10);

const getClinicCover = (id: string, fallback?: string): string => {
  try {
    const val = localStorage.getItem(`clinic_cover_${id}`);
    if (val) return val;
  } catch {
    return "";
  }
  return fallback || "";
};

const setClinicCover = (id: string, url: string): void => {
  try {
    localStorage.setItem(`clinic_cover_${id}`, url);
  } catch {
    // storage quota or unavailable
  }
};

const getCachedHospital = (uid: string): { clinic: (HospitalForm & { id: string }) | null; doctors: HospitalDoctor[]; invites: SentInvite[] } | null => {
  try {
    const raw = localStorage.getItem(`daktarly_cached_hospital_${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const setCachedHospital = (uid: string, data: { clinic: (HospitalForm & { id: string }) | null; doctors: HospitalDoctor[]; invites: SentInvite[] }): void => {
  try {
    localStorage.setItem(`daktarly_cached_hospital_${uid}`, JSON.stringify(data));
  } catch {}
};

export const renderHospital = (_name: string): string => `
<div class="wrap hospital-admin-wrap">
  <!-- Hospital Cover Photo Banner -->
  <div class="hospital-cover-banner" id="hsp-cover-banner">
    <div class="hcb-photo-bg" id="hsp-cover-bg"></div>
    <div class="hcb-overlay"></div>
    <div class="dcb-edit-wrap">
      <label class="btn btn--solid dcb-edit-btn dcb-edit-btn--desktop" for="hsp-cover-file">
        <span class="btn-inner">
          <span class="btn-icon">${icons.pen}</span>
          <span class="btn-text">Change Cover Photo</span>
        </span>
      </label>
      <button class="dcb-pen-btn" type="button" id="hsp-cover-pen-btn" aria-label="Change Cover Photo">
        ${icons.pen}
      </button>
      <input type="file" id="hsp-cover-file" accept="image/*" style="display:none;" />
    </div>
    <div class="hcb-badge">
      <span class="topbar-pulse"></span>
      <span>Verified Partner Healthcare Facility</span>
    </div>
  </div>

  <!-- Redesigned Hero Header -->
  <header class="doc-hero hsp-hero-redesign">
    <div class="hsp-hero-main">
      <div class="hsp-avatar-box" id="hsp-avatar-box">
        <span class="hsp-avatar-inner">${icons.hospital}</span>
      </div>
      <div class="hsp-hero-info">
        <div class="hsp-title-row">
          <h1 id="hsp-title">Hospital space</h1>
          <span class="cd-kind-pill" id="hsp-kind-badge">Hospital</span>
        </div>
        <p class="hsp-lead" id="hsp-lead">Hospital workspace</p>
        <div class="hsp-meta-pills" id="hsp-meta-pills">
          <span class="hsp-pill-item"><span class="hsp-pill-icon">${icons.shield}</span> Verified Hospital Network</span>
          <span class="hsp-pill-item" id="hsp-phone-pill"><span class="hsp-pill-icon">${icons.phone}</span> Emergency Service</span>
          <span class="hsp-pill-item" id="hsp-rating-pill"><span class="hsp-pill-icon">${icons.star}</span> Rating &amp; Reviews</span>
        </div>
      </div>
    </div>
  </header>

  <div id="hsp-root"><p class="dr-empty">Loading your hospital workspace…</p></div>
</div>`;

const field = (label: string, name: string, value: string | number, extra = ""): string =>
  `<div class="field"><label class="field-label" for="hsp-${name}">${esc(label)}</label><input id="hsp-${name}" name="${name}" type="text" value="${esc(value)}" ${extra} /></div>`;

const textarea = (label: string, name: string, value: string, rows = 3, extra = ""): string =>
  `<div class="field"><label class="field-label" for="hsp-${name}">${esc(label)}</label><textarea id="hsp-${name}" name="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea></div>`;

const checks = (name: string, items: { value: string; label: string }[], chosen: (string | number)[]): string =>
  `<div class="stf-checks">${items
    .map(
      (i) =>
        `<label class="check"><input type="checkbox" name="${name}" value="${esc(i.value)}"${chosen.map(String).includes(i.value) ? " checked" : ""} /><span>${esc(i.label)}</span></label>`,
    )
    .join("")}</div>`;

const lines = (v: string): string[] =>
  v
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean);

const blankDoctor = (): HospitalDoctor => ({
  id: "",
  name: "",
  phone: "",
  specialty: "",
  degrees: "",
  experience: 0,
  about: "",
  bio: "",
  treats: [],
  hospital: "",
  area: "",
  fee: 0,
  feeFollowUp: 0,
  followUpDays: 15,
  days: [],
  slots: [],
  capacity: 20,
  photo: "",
});

export const initHospital = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#hsp-root");
  const title = document.querySelector<HTMLElement>("#hsp-title");
  const lead = document.querySelector<HTMLElement>("#hsp-lead");
  if (!root || !title || !lead) return () => undefined;

  let alive = true;
  let clinic: (HospitalForm & { id: string }) | null = null;
  let doctors: HospitalDoctor[] = [];
  let invites: SentInvite[] = [];
  let defaults = { name: "", phone: "" };
  let notice = "";
  let clinicRating = { average: 0, count: 0 };
  let stopLiveDashboard: (() => void) | null = null;

  const fresh = (): void => {
    try {
      localStorage.removeItem(CATALOG_KEY);
    } catch {
      /* storage unavailable */
    }
  };

  const updateBannerAndHeader = (): void => {
    if (!clinic) return;
    const cover = getClinicCover(clinic.id, clinic.cover);
    const banner = document.querySelector<HTMLElement>("#hsp-cover-banner");
    const bg = document.querySelector<HTMLElement>("#hsp-cover-bg");
    if (banner) {
      if (cover) {
        banner.style.backgroundImage = `url('${cover}')`;
        banner.style.backgroundSize = "cover";
        banner.style.backgroundPosition = "center";
        if (bg) bg.style.display = "none";
      } else if (clinic.photo) {
        banner.style.backgroundImage = `url('${clinic.photo}')`;
        banner.style.backgroundSize = "cover";
        banner.style.backgroundPosition = "center";
        if (bg) bg.style.display = "none";
      } else {
        banner.style.background = "linear-gradient(135deg, #1b3528 0%, #3f5a4b 100%)";
        if (bg) bg.style.display = "none";
      }
    }

    const avatarBox = document.querySelector<HTMLElement>("#hsp-avatar-box");
    if (avatarBox) {
      if (clinic.photo) {
        avatarBox.innerHTML = `<img src="${esc(clinic.photo)}" alt="${esc(clinic.name)}" class="hsp-avatar-img" />`;
      } else {
        avatarBox.innerHTML = `<span class="hsp-avatar-inner">${icons.hospital}</span>`;
      }
    }

    const kindBadge = document.querySelector<HTMLElement>("#hsp-kind-badge");
    if (kindBadge) kindBadge.textContent = clinic.kind || "Hospital";

    const phonePill = document.querySelector<HTMLElement>("#hsp-phone-pill");
    if (phonePill && clinic.phone) {
      phonePill.innerHTML = `<span class="hsp-pill-icon">${icons.phone}</span> ${esc(clinic.phone)}`;
    }

    const ratingPill = document.querySelector<HTMLElement>("#hsp-rating-pill");
    if (ratingPill) {
      ratingPill.innerHTML = `<span class="hsp-pill-icon">${icons.star}</span> ${clinicRating.count ? `${clinicRating.average.toFixed(1)} (${clinicRating.count})` : "New Partner"}`;
    }
  };

  // Wire Cover Photo Changes
  const coverFileInput = document.querySelector<HTMLInputElement>("#hsp-cover-file");
  const coverPenBtn = document.querySelector<HTMLButtonElement>("#hsp-cover-pen-btn");
  coverPenBtn?.addEventListener("click", () => coverFileInput?.click());

  coverFileInput?.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file && clinic) {
      try {
        const cropped = await openCropper({
          file,
          aspectRatio: 16 / 9,
          title: "Crop Hospital Cover Banner",
          shape: "rect",
        });
        if (cropped) {
          // 1. Immediate optimistic preview
          setClinicCover(clinic.id, cropped);
          updateBannerAndHeader();
          showTopToast("Uploading cover photo to Cloudinary…");

          // 2. Convert base64 data URL to Blob
          const res = await fetch(cropped);
          const blob = await res.blob();

          // 3. Upload to Cloudinary using same preset/cloud
          const uploaded = await uploadImage(blob);
          setClinicCover(clinic.id, uploaded.url);
          clinic.cover = uploaded.url;
          updateBannerAndHeader();

          // 4. Save to Firestore
          await hospitalCoverSave(uploaded.url).catch((err) => {
            console.warn("hospitalCoverSave backend sync failed:", err);
          });
          showTopToast("Hospital cover photo uploaded successfully!");
        }
      } catch (err) {
        console.error("Cover crop or upload failed:", err);
        showTopToast(err instanceof UploadNetworkError ? "Network error uploading photo. Please check your connection." : "Failed to upload cover photo. Please try again.");
      }
    }
    if (coverFileInput) coverFileInput.value = "";
  });

  const heading = (t: string, l: string): void => {
    title.textContent = t;
    lead.textContent = l;
  };

  const syncNav = (): void => {
    syncHeaderNav();
    updateActiveMobileNav();
  };

  const load = async (): Promise<void> => {
    const r = await hospitalLoad();
    if (!alive) return;
    clinic = r.clinic;
    doctors = r.doctors;
    invites = r.invites ?? [];
    defaults = { name: r.defaultName, phone: r.defaultPhone };

    const session = getSession();
    if (clinic?.name) {
      const accountLabel = document.querySelector<HTMLElement>(".account-btn .account-label") || document.querySelector<HTMLElement>(".account-btn span");
      const accountWho = document.querySelector<HTMLElement>(".account-who");
      if (accountLabel) accountLabel.textContent = clinic.name;
      if (accountWho) accountWho.textContent = `Signed in as ${clinic.name}`;
    }
    if (clinic?.photo && session) {
      session.photo = clinic.photo;
      try {
        localStorage.setItem(`daktarly_clinic_photo_${session.uid}`, clinic.photo);
      } catch {}
      syncAccountMenu();
    }
    if (clinic?.cover) {
      setClinicCover(clinic.id, clinic.cover);
    }
    if (session) {
      setCachedHospital(session.uid, { clinic, doctors, invites });
    }
    updateBannerAndHeader();
    syncNav();
  };

  // Modal to give hospital admin a direct call option and full contact controls
  const openDoctorCallModal = (docName: string, phone: string, docId: string): void => {
    document.querySelector("#hsp-call-modal-overlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "hsp-call-modal-overlay";
    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(17, 24, 21, 0.6);
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.25rem;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
    `;

    overlay.innerHTML = `
      <div class="hsp-call-modal-card" style="background:#fff; border-radius:18px; max-width:400px; width:100%; padding:1.75rem; box-shadow:0 16px 40px rgba(0,0,0,0.25); position:relative; text-align:center; border:1px solid rgba(30,130,76,0.18);">
        <button type="button" id="hsp-call-close" aria-label="Close dialog" style="position:absolute; top:1rem; right:1rem; background:rgba(0,0,0,0.06); border:none; border-radius:50%; width:32px; height:32px; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:1.1rem; color:#555;">&times;</button>
        
        <div style="width:60px; height:60px; border-radius:50%; background:linear-gradient(135deg, #e1f5eb, #c2e5d3); display:inline-flex; align-items:center; justify-content:center; color:#1b5e34; margin-bottom:1rem; box-shadow:0 4px 12px rgba(27,94,52,0.15);">
          <span style="font-size:1.6rem; display:inline-flex;">${icons.phone}</span>
        </div>

        <p class="tag" style="margin:0 0 0.35rem; color:#1b5e34; font-size:0.75rem; text-transform:uppercase; letter-spacing:0.06em; font-weight:700;">Doctor Direct Line</p>
        <h3 style="margin:0 0 0.4rem; font-size:1.25rem; color:#212a26;">${esc(docName)}</h3>
        <p style="margin:0 0 1.2rem; font-size:0.84rem; color:rgba(33,42,38,0.7);">Confidential contact number for hospital administration and direct communication.</p>

        <div style="background:#f4fbf7; border:1px solid #c2e5d3; border-radius:12px; padding:0.9rem; margin-bottom:1.25rem;">
          <a href="tel:${esc(phone)}" id="hsp-call-direct" style="font-size:1.35rem; font-weight:800; color:#1b5e34; text-decoration:none; letter-spacing:0.02em; display:block;">
            ${esc(phone)}
          </a>
        </div>

        <div style="display:flex; flex-direction:column; gap:0.65rem;">
          <a class="btn btn--solid btn--plain" href="tel:${esc(phone)}" id="hsp-call-now-btn" style="width:100%; justify-content:center; padding:0.75rem 1rem; font-size:0.95rem; font-weight:700;">
            <span class="btn-inner">
              <span class="btn-icon">${icons.phone}</span>
              <span class="btn-text">Call Now (${esc(phone)})</span>
            </span>
          </a>

          <button class="nav-pill" type="button" id="hsp-copy-btn" style="width:100%; justify-content:center; padding:0.65rem 1rem; font-size:0.88rem; font-weight:600;">
            Copy Number to Clipboard
          </button>

          <a class="nav-pill" href="#/doctor/${esc(docId)}" target="_blank" rel="noopener" style="width:100%; justify-content:center; padding:0.65rem 1rem; font-size:0.88rem; font-weight:600; opacity:0.85;">
            View Doctor's Public Profile &rarr;
          </a>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector("#hsp-call-close")?.addEventListener("click", close);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    const copyBtn = overlay.querySelector<HTMLButtonElement>("#hsp-copy-btn");
    copyBtn?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(phone);
        if (copyBtn) copyBtn.textContent = "✓ Copied to Clipboard!";
        showTopToast(`Copied ${phone} to clipboard`);
        setTimeout(() => {
          if (copyBtn) copyBtn.textContent = "Copy Number to Clipboard";
        }, 2500);
      } catch {
        showTopToast("Number: " + phone);
      }
    });
  };

  const wireCallButtons = (container: HTMLElement): void => {
    container.querySelectorAll<HTMLElement>("[data-call-btn]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const name = btn.dataset.callName || "Doctor";
        const num = btn.dataset.callNum || "";
        const id = btn.dataset.callId || "";
        if (num) openDoctorCallModal(name, num, id);
      });
    });
  };

  // Reusable doctor card item renderer
  const renderDoctorItem = (d: HospitalDoctor): string => {
    const phone = getDoctorPhone(d.id, d.phone, clinic?.phone || defaults.phone);
    return `
    <div class="hsp-doctor-card">
      <div class="hsp-dc-avatar">
        ${d.photo ? photoImg(d.photo, { w: 84, h: 84, alt: d.name }) : avatar}
      </div>
      <div class="hsp-dc-info">
        <div class="hsp-dc-top">
          <strong class="hsp-dc-name">${esc(d.name)}</strong>
          ${d.specialty ? `<span class="doc-spec-badge">${esc(d.specialty)}</span>` : ""}
        </div>
        <p class="hsp-dc-deg">${esc([d.degrees, d.experience ? `${d.experience} years experience` : ""].filter(Boolean).join(" · "))}</p>
        <div class="hsp-dc-phone" style="display:inline-flex; align-items:center; gap:0.4rem; font-size:0.86rem; color:var(--brand, #1b5e34); font-weight:700; margin:0.25rem 0;">
          <span style="display:inline-flex; vertical-align:middle; font-size:0.95rem;">${icons.phone}</span>
          <button type="button" class="hsp-phone-link-btn" data-call-btn data-call-id="${esc(d.id)}" data-call-name="${esc(d.name)}" data-call-num="${esc(phone)}" style="background:none; border:none; padding:0; font:inherit; color:inherit; font-weight:700; cursor:pointer; text-decoration:underline;">
            ${esc(phone)}
          </button>
        </div>
        <div class="hsp-dc-meta">
          ${d.fee ? `<span class="hsp-fee-pill">৳ ${esc(d.fee)}</span>` : ""}
          ${d.rating ? `<span class="hsp-rating-pill">★ ${d.rating.toFixed(1)} (${d.reviews ?? 0})</span>` : ""}
          ${d.linked ? `<span class="hsp-invite-tag">Joined by invitation</span>` : ""}
        </div>
      </div>
      <div class="hsp-dc-actions">
        <button class="nav-pill nav-pill--call" type="button" data-call-btn data-call-id="${esc(d.id)}" data-call-name="${esc(d.name)}" data-call-num="${esc(phone)}" title="Call Dr. ${esc(d.name)}" style="display:inline-flex; align-items:center; gap:0.35rem; color:#1b5e34; font-weight:700; border-color:rgba(30,130,76,0.35); background:rgba(30,130,76,0.08); cursor:pointer;">
          <span style="display:inline-flex; vertical-align:middle;">${icons.phone}</span>
          <span>Call</span>
        </button>
        <a class="nav-pill" href="#/doctor/${esc(d.id)}" target="_blank" rel="noopener">Public profile</a>
        ${d.linked ? "" : `<button class="nav-pill" type="button" data-edit="${esc(d.id)}">Edit</button>`}
        <button class="nav-pill nav-pill--danger" type="button" data-remove="${esc(d.id)}">Remove</button>
      </div>
    </div>`;
  };

  // ---------- Read-only hospital profile preview ----------

  const showHospitalPreview = (): void => {
    if (!clinic) return showHospitalEditor();
    heading(clinic.name, `${clinic.kind} · ${clinic.area || "Dhaka"}`);
    syncNav();
    updateBannerAndHeader();

    const top = [...doctors]
      .sort(
        (a, b) =>
          (b.rating ?? 0) - (a.rating ?? 0) ||
          (b.reviews ?? 0) - (a.reviews ?? 0) ||
          a.name.localeCompare(b.name),
      )
      .slice(0, 5);

    root.innerHTML = `
      <div class="hsp-preview-wrap">
        ${notice ? `<p class="auth-msg is-ok" role="status" style="margin-bottom:1.5rem;">${esc(notice)}</p>` : ""}

        <!-- Modern Stat Cards Grid -->
        <div class="hsp-stat-grid">
          <div class="hsp-stat-card">
            <div class="hsp-stat-icon">${icons.stethoscope}</div>
            <div class="hsp-stat-val">${doctors.length}</div>
            <div class="hsp-stat-lbl">Active Doctors</div>
          </div>
          <div class="hsp-stat-card">
            <div class="hsp-stat-icon">${icons.star}</div>
            <div class="hsp-stat-val">${clinicRating.count ? clinicRating.average.toFixed(1) : "New"}</div>
            <div class="hsp-stat-lbl">${clinicRating.count ? `${clinicRating.count} Patient Reviews` : "No Reviews Yet"}</div>
          </div>
          <div class="hsp-stat-card">
            <div class="hsp-stat-icon">${icons.hospital}</div>
            <div class="hsp-stat-val">${esc(clinic.kind)}</div>
            <div class="hsp-stat-lbl">${esc(clinic.area || "Dhaka")}</div>
          </div>
          <div class="hsp-stat-card">
            <div class="hsp-stat-icon">${icons.phone}</div>
            <div class="hsp-stat-val">${esc(clinic.phone || "Active")}</div>
            <div class="hsp-stat-lbl">Emergency &amp; Desk</div>
          </div>
        </div>

        <!-- Dashboard Live Overview Banner -->
        <div class="hsp-dash-cta-card" style="margin-bottom:2rem;">
          <div class="hsp-dash-cta-info">
            <div style="display:flex; align-items:center; gap:0.5rem; margin-bottom:0.35rem; flex-wrap:wrap;">
              <span class="dash-badge dash-badge--verified">${icons.shield} Live Facility Management</span>
              <span class="dash-badge dash-badge--token"><span class="topbar-pulse"></span> <span>Real-time Sync</span></span>
            </div>
            <h3 style="margin:0 0 0.35rem; font-size:1.15rem; color:var(--ink, #212a26);">Hospital Live Dashboard &amp; Patient Queue</h3>
            <p style="margin:0; font-size:0.88rem; color:rgba(33,42,38,0.7);">Monitor which doctor is seeing which patient in real time, check today's queue, and search facility patient records.</p>
          </div>
          <a class="btn btn--solid btn--primary" href="#/staff/dashboard" style="white-space:nowrap; text-decoration:none;">
            <span class="btn-inner">
              <span class="btn-text">Open Hospital Dashboard</span>
              <span class="btn-arrow">${icons.arrowRight}</span>
            </span>
          </a>
        </div>

        <!-- Overview Card -->
        <section class="profile-card-block">
          <div class="pcb-head" style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:1rem;">
            <div>
              <p class="tag">Overview</p>
              <h2>About ${esc(clinic.name)}</h2>
            </div>
            <button class="btn btn--solid btn--plain" type="button" data-manage style="padding:0.5rem 1.15rem; font-size:0.86rem;">
              <span class="btn-inner"><span class="btn-text">Edit Details</span><span class="btn-icon">${icons.pen}</span></span>
            </button>
          </div>
          <p class="hsp-about-text">${esc(clinic.about || "Hospital overview and detailed information have not been provided yet. Click Edit Details to complete your facility overview.")}</p>
          <div class="hsp-facts-row">
            <div class="hsp-fact-item">
              <span class="hsp-fact-icon">${icons.hospital}</span>
              <div><strong>Location</strong><span>${esc([clinic.address, clinic.area].filter(Boolean).join(", ")) || "Dhaka, Bangladesh"}</span></div>
            </div>
            ${
              clinic.hours.length
                ? `
            <div class="hsp-fact-item">
              <span class="hsp-fact-icon">${icons.clock}</span>
              <div><strong>Opening Hours</strong><span>${esc(clinic.hours.join(" · "))}</span></div>
            </div>`
                : ""
            }
            ${
              clinic.phone
                ? `
            <div class="hsp-fact-item">
              <span class="hsp-fact-icon">${icons.phone}</span>
              <div><strong>Direct Hotline</strong><span>${esc(clinic.phone)}</span></div>
            </div>`
                : ""
            }
          </div>
        </section>

        <!-- Services & Capabilities Card -->
        ${
          clinic.services.length || clinic.treatments.length
            ? `
        <section class="profile-card-block">
          <div class="pcb-head">
            <p class="tag">Clinical Capabilities</p>
            <h2>Services &amp; Specialties</h2>
          </div>
          ${
            clinic.services.length
              ? `
          <div style="margin-bottom: 1.5rem;">
            <h3 class="hsp-subhead">Departments &amp; Services</h3>
            <div class="hsp-tags-wrap">
              ${clinic.services.map((s) => `<span class="hsp-tag-badge">${esc(s)}</span>`).join("")}
            </div>
          </div>`
              : ""
          }
          ${
            clinic.treatments.length
              ? `
          <div>
            <h3 class="hsp-subhead">Procedures &amp; Treatments</h3>
            <div class="hsp-tags-wrap">
              ${clinic.treatments.map((t) => `<span class="hsp-tag-badge hsp-tag-badge--subtle">${esc(t)}</span>`).join("")}
            </div>
          </div>`
              : ""
          }
        </section>`
            : ""
        }

        <!-- Equipment & Guidelines Card -->
        ${
          clinic.advancements.length || clinic.limitations.length
            ? `
        <section class="profile-card-block">
          <div class="pcb-head">
            <p class="tag">Facility &amp; Guidelines</p>
            <h2>Strengths &amp; Patient Guidelines</h2>
          </div>
          <div class="profile-grid-2">
            ${
              clinic.advancements.length
                ? `
            <div>
              <h3 class="hsp-subhead">Key Equipment &amp; Strengths</h3>
              <ul class="points">
                ${clinic.advancements.map((a) => `<li>${esc(a)}</li>`).join("")}
              </ul>
            </div>`
                : ""
            }
            ${
              clinic.limitations.length
                ? `
            <div>
              <h3 class="hsp-subhead">Things Patients Should Know</h3>
              <ul class="points">
                ${clinic.limitations.map((l) => `<li>${esc(l)}</li>`).join("")}
              </ul>
            </div>`
                : ""
            }
          </div>
        </section>`
            : ""
        }

        <!-- Featured Doctors Section -->
        <section class="profile-card-block">
          <div class="pcb-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
            <div>
              <p class="tag">Medical Team</p>
              <h2>Doctors at ${esc(clinic.name)}</h2>
              <p class="doc-note">Featured practitioners on your hospital directory</p>
            </div>
            <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
              <button class="nav-pill" type="button" data-more>Manage Doctors (${doctors.length})</button>
              <button class="btn btn--solid btn--plain" type="button" data-add style="padding:0.5rem 1.1rem; font-size:0.86rem;">
                <span class="btn-inner"><span class="btn-text">+ Add Doctor</span></span>
              </button>
            </div>
          </div>
          ${
            top.length
              ? `
          <div class="hsp-doc-grid">
            ${top.map(renderDoctorItem).join("")}
          </div>`
              : `<p class="dr-empty">No doctors listed yet. Add doctors or invite practitioners from Daktarly to feature them here.</p>`
          }
        </section>
      </div>`;

    notice = "";
    root.querySelectorAll<HTMLElement>("[data-manage]").forEach((b) =>
      b.addEventListener("click", () => {
        location.hash = "#/staff/admin";
      }),
    );
    root.querySelectorAll<HTMLElement>("[data-more]").forEach((b) =>
      b.addEventListener("click", () => {
        location.hash = "#/staff/doctors";
      }),
    );
    root.querySelectorAll<HTMLElement>("[data-add]").forEach((b) => b.addEventListener("click", () => showDoctorForm(null)));
    root.querySelectorAll<HTMLElement>("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => showDoctorForm(doctors.find((d) => d.id === b.dataset.edit) ?? null)),
    );
    root.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((b) =>
      b.addEventListener("click", async () => {
        const d = doctors.find((x) => x.id === b.dataset.remove);
        if (!d) return;
        const ask = d.linked
          ? `Remove ${d.name} from your hospital? They stay on Daktarly with their own profile, but are no longer listed under your hospital.`
          : `Remove ${d.name} from your hospital? Their page is deleted and patients can no longer book them.`;
        if (!window.confirm(ask)) return;
        b.disabled = true;
        try {
          await hospitalDoctorRemove(d.id);
          fresh();
          await load();
          showTopToast(`${d.name} was removed`);
          if (alive) showHospitalPreview();
        } catch (e) {
          b.disabled = false;
          alert(e instanceof ApplyError ? e.message : "It could not be removed. Please try again.");
        }
      }),
    );
    wireCallButtons(root);

    void loadClinicSummaries()
      .then((ratings) => {
        if (!alive || !clinic) return;
        clinicRating = ratings.get(clinic.id) ?? { average: 0, count: 0 };
        const ratingPill = document.querySelector<HTMLElement>("#hsp-rating-pill");
        if (ratingPill) {
          ratingPill.innerHTML = `<span class="hsp-pill-icon">${icons.star}</span> ${clinicRating.count ? `${clinicRating.average.toFixed(1)} (${clinicRating.count})` : "New Partner"}`;
        }
      })
      .catch(() => undefined);
  };


  // Subscribe to live hospital patient rows (Firestore snapshot with fallback to polling)
  const subscribeHospitalRows = (clinicId: string, onRows: (rows: HospitalPatientRow[]) => void): (() => void) => {
    let stopped = false;
    let unsubscribe: (() => void) | null = null;
    let poll = 0;

    const startPolling = (): void => {
      if (stopped || poll) return;
      const tick = async (): Promise<void> => {
        try {
          const res = await hospitalPatientsLoad();
          if (!stopped && res.ok) onRows(res.rows);
        } catch {
          /* try again next tick */
        }
      };
      void tick();
      poll = window.setInterval(() => void tick(), 4000);
    };

    if (db && clinicId) {
      try {
        const base = collection(db, "appointments");
        const q = query(base, where("clinicId", "==", clinicId));
        unsubscribe = onSnapshot(
          q,
          (snap) => {
            if (stopped) return;
            const rows: HospitalPatientRow[] = snap.docs
              .filter((d) => d.data().status !== "cancelled")
              .map((d) => {
                const x = d.data();
                const whenMs = (v: unknown): number => {
                  const t = v as { toMillis?: () => number } | null | undefined;
                  return typeof t?.toMillis === "function" ? t.toMillis() : typeof v === "number" ? v : 0;
                };
                return {
                  id: d.id,
                  token: typeof x.token === "number" ? x.token : 0,
                  name: typeof x.patientName === "string" ? x.patientName : "Patient",
                  patientId: typeof x.patientId === "string" ? x.patientId : "",
                  session: typeof x.session === "string" ? x.session : "morning",
                  date: typeof x.date === "string" ? x.date : "",
                  visit: (x.visit === "in-session" ? "checked-in" : (x.visit || "waiting")) as Visit,
                  checkedInAt: whenMs(x.checkedInAt),
                  checkedOutAt: whenMs(x.checkedOutAt),
                  durationSec: typeof x.durationSec === "number" ? x.durationSec : 0,
                  patientType: typeof x.patientType === "string" ? x.patientType : "",
                  feeCharged: typeof x.feeCharged === "number" ? (x.feeCharged || (typeof x.fee === "number" ? x.fee : 0)) : (typeof x.fee === "number" ? x.fee : 0),
                  doctorId: typeof x.doctorId === "string" ? x.doctorId : "",
                  doctorName: typeof x.doctorName === "string" ? x.doctorName : "",
                  specialty: typeof x.specialty === "string" ? x.specialty : "",
                  clinicId: typeof x.clinicId === "string" ? x.clinicId : "",
                  patientPhone: typeof x.patientPhone === "string" ? x.patientPhone : (typeof x.phone === "string" ? x.phone : ""),
                };
              })
              .sort((a, b) => (a.date === b.date ? inOrder(b, a) : a.date < b.date ? 1 : -1));
            onRows(rows);
          },
          () => {
            unsubscribe?.();
            unsubscribe = null;
            startPolling();
          },
        );
      } catch {
        startPolling();
      }
    } else {
      startPolling();
    }

    return () => {
      stopped = true;
      unsubscribe?.();
      if (poll) window.clearInterval(poll);
    };
  };

  // ---------- Hospital Live Dashboard ----------
  const showHospitalDashboard = (selectedDocId?: string): void => {
    if (!clinic) return showHospitalEditor();
    const currentClinic = clinic;
    heading("Hospital Dashboard", `Real-time consultations, patient queues & records for ${currentClinic.name}.`);
    syncNav();
    updateBannerAndHeader();

    stopLiveDashboard?.();
    stopLiveDashboard = null;

    let activeDoctorDrilldown: string | null = selectedDocId || null;
    let latestHospitalRows: HospitalPatientRow[] = [];

    // Render container shell ONCE so typing in search is NEVER disrupted
    root.innerHTML = `
      <div class="hsp-dash-container" id="hsp-dash-root">
        <!-- Live Stat Cards Grid -->
        <dl class="dash-stats hsp-dash-stats" id="hsp-dash-stats">
          <div class="dash-stat-card"><dt>Today's Bookings</dt><dd id="hsp-stat-today-booked">--</dd></div>
          <div class="dash-stat-card"><dt>In Consultation Now</dt><dd id="hsp-stat-active-now" style="color:#1b5e34;">--</dd></div>
          <div class="dash-stat-card"><dt>Completed Today</dt><dd id="hsp-stat-today-done">--</dd></div>
          <div class="dash-stat-card"><dt>Hospital Doctors</dt><dd>${doctors.length}</dd></div>
          <div class="dash-stat-card dash-stat-card--fees dash-stat-card--clickable" id="hsp-btn-fees" role="button" tabindex="0" aria-label="View exact total recorded hospital fees" title="Click to view full breakdown">
            <dt>Total Fees Recorded <span class="dash-stat-info-badge" aria-hidden="true">&#9432;</span></dt>
            <dd id="hsp-stat-total-fees">--</dd>
            <span class="dash-stat-action-text">Click for exact total</span>
          </div>
        </dl>

        <!-- Doctor Drilldown Panel -->
        <div id="hsp-doctor-drilldown-panel" style="${activeDoctorDrilldown ? "display:block;" : "display:none;"} margin-bottom:2rem;"></div>

        <!-- Specialists Roster & Live Status Overview -->
        <section class="profile-card-block" id="hsp-roster-section" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
              <div>
                <p class="tag">Specialists &amp; Chambers</p>
                <h2>Hospital Doctors &amp; Active Status</h2>
                <p class="doc-note">Live consultation status of each specialist, patient queues, and individual logs.</p>
              </div>
              <span class="dash-badge dash-badge--token" style="font-size:0.8rem; padding:0.35rem 0.85rem;">
                ${doctors.length} Doctors Listed
              </span>
            </div>
          </div>
          <div class="hsp-doctor-roster-grid" id="hsp-doctor-roster">
            <p class="dr-empty" style="grid-column:1/-1;">Loading doctors…</p>
          </div>
        </section>

        <!-- Live Hospital Patient Queue (Who is seeing which patient right now) -->
        <section class="profile-card-block" id="hsp-today-queue-section" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
              <div>
                <p class="tag">Live Facility Queue</p>
                <h2>Today's Hospital Appointments</h2>
                <p class="doc-note">Real-time status of all patients booked across departments today.</p>
              </div>
              <span class="dash-badge dash-badge--verified" id="hsp-today-queue-badge" style="font-size:0.8rem; padding:0.35rem 0.85rem;">
                <span class="topbar-pulse"></span> <span>Live Sync</span>
              </span>
            </div>
          </div>
          <div id="hsp-today-queue-list">
            <p class="dr-empty">Loading today's queue…</p>
          </div>
        </section>

        <!-- Hospital Patient Verification Search Section -->
        <section class="profile-card-block dash-verify-section" id="hsp-verify-section" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
              <div>
                <p class="tag">Hospital Verification</p>
                <h2>Search Patient Records</h2>
                <p class="doc-note">Search patient history, assigned specialists, consultation fees, and duration across all hospital records.</p>
              </div>
              <span id="hsp-verify-count" class="dash-badge dash-badge--token" style="font-size:0.8rem; padding:0.35rem 0.85rem;">
                0 Records on File
              </span>
            </div>
          </div>

          <!-- Themed Search Bar -->
          <div class="dash-verify-search-wrap">
            <div class="dash-verify-search-box">
              <span class="dash-verify-icon">${icons.search}</span>
              <input
                type="text"
                id="hsp-verify-search-input"
                class="dash-verify-input"
                placeholder="Search by patient name, token, doctor, or date…"
                autocomplete="off"
                spellcheck="false"
                aria-label="Search patient records"
              />
              <button type="button" id="hsp-verify-clear-btn" class="dash-verify-clear-btn" aria-label="Clear search" style="display:none;">
                ${icons.close}
              </button>
            </div>
          </div>

          <!-- Results Container -->
          <div id="hsp-verify-results" class="dash-verify-results-container" style="margin-top:1.25rem;"></div>
        </section>
      </div>
    `;

    const statsTodayBooked = root.querySelector<HTMLElement>("#hsp-stat-today-booked");
    const statsActiveNow = root.querySelector<HTMLElement>("#hsp-stat-active-now");
    const statsTodayDone = root.querySelector<HTMLElement>("#hsp-stat-today-done");
    const statsTotalFees = root.querySelector<HTMLElement>("#hsp-stat-total-fees");

    const doctorRosterContainer = root.querySelector<HTMLElement>("#hsp-doctor-roster");
    const drilldownPanel = root.querySelector<HTMLElement>("#hsp-doctor-drilldown-panel");
    const todayQueueList = root.querySelector<HTMLElement>("#hsp-today-queue-list");
    const searchInput = root.querySelector<HTMLInputElement>("#hsp-verify-search-input");
    const clearBtn = root.querySelector<HTMLButtonElement>("#hsp-verify-clear-btn");
    const resultsContainer = root.querySelector<HTMLElement>("#hsp-verify-results");
    const verifyCountBadge = root.querySelector<HTMLElement>("#hsp-verify-count");

    const DEFAULT_HSP_PLACEHOLDER = "Search by patient name, token, doctor, or date…";

    const renderExpandedHospitalCard = (r: HospitalPatientRow): string => {
      const inTime = r.checkedInAt ? hhmm(r.checkedInAt) : "-";
      const outTime = r.checkedOutAt ? hhmm(r.checkedOutAt) : "-";
      const isInRoom = r.visit === "checked-in";
      const isDone = r.visit === "done";

      return `
        <div class="dash-expanded-patient-card">
          <div class="depc-header">
            <div class="depc-title-group">
              <div class="depc-badge-row">
                <span class="dash-badge ${isDone ? "dash-badge--verified" : isInRoom ? "dash-badge--status is-in-room" : "dash-badge--type"}">
                  ${isInRoom ? `<span class="topbar-pulse"></span> <span>In Room Now</span>` : isDone ? `${icons.check} Visited Patient` : "Booked Appointment"}
                </span>
                <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                ${r.doctorName ? `<span class="dash-badge dash-badge--type">Dr. ${esc(r.doctorName)}</span>` : ""}
              </div>
              <h3 class="depc-name">${esc(r.name)}</h3>
            </div>
            <div class="depc-fee-group">
              <span class="dash-meta-label">Consultation Fee</span>
              <span class="dash-token dash-token--fee">${taka(r.feeCharged)}</span>
            </div>
          </div>

          <div class="depc-details-grid">
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.calendar}</span> Visit Date</span>
              <strong class="depc-value">${esc(dayLabel(r.date))}</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.stethoscope}</span> Assigned Doctor</span>
              <strong class="depc-value">Dr. ${esc(r.doctorName || "Specialist")} ${r.specialty ? `(${esc(r.specialty)})` : ""}</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.clock}</span> Chamber Slot &amp; Duration</span>
              <strong class="depc-value">${esc(r.session.toUpperCase())} Slot ${r.durationSec ? `· ${formatDuration(r.durationSec)}` : isDone ? "· Completed" : ""}</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.check}</span> Consultation Timing</span>
              <strong class="depc-value">${inTime !== "-" ? `In: ${inTime}` : "Pending"} ${outTime !== "-" ? `· Out: ${outTime}` : ""}</strong>
            </div>
          </div>

          <div class="depc-stamp">
            <span class="depc-stamp-icon">${icons.shield}</span>
            <span><strong>Verified Hospital Record:</strong> Patient registered at ${esc(currentClinic.name)} with Dr. ${esc(r.doctorName || "Specialist")}.</span>
          </div>
        </div>`;
    };

    const updateHospitalSearch = (): void => {
      if (!resultsContainer) return;
      const q = (searchInput?.value || "").trim().toLowerCase();
      if (clearBtn) clearBtn.style.display = q ? "inline-flex" : "none";

      if (!q) {
        if (latestHospitalRows.length === 0) {
          resultsContainer.innerHTML = `
            <div class="dash-verify-empty-box" style="text-align:center; padding:2rem 1.25rem; background:rgba(63,90,75,0.03); border:1px dashed rgba(63,90,75,0.18); border-radius:16px;">
              <p style="margin:0 0 0.4rem; font-size:0.96rem; font-weight:750; color:var(--ink, #212a26);">No Hospital Records on File Yet</p>
              <p style="margin:0; font-size:0.85rem; color:rgba(33,42,38,0.65);">As patients book and consult with hospital specialists, searchable records will populate here.</p>
            </div>`;
        } else {
          const total = latestHospitalRows.length;
          const isScrollDesktop = total > 10;
          const isScrollMobile = total > 5;
          resultsContainer.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
              <span style="font-size:0.8rem; font-weight:750; color:var(--accent-deep, #273b30); text-transform:uppercase; letter-spacing:0.04em;">Recent Hospital Consultations (${total})</span>
              <span style="font-size:0.78rem; color:rgba(33,42,38,0.6);">${total > 10 ? "Scroll to view all · Type above to search all records" : "Type above to search all records"}</span>
            </div>
            <div class="dash-expanded-list ${isScrollDesktop ? "is-scrollable-desktop" : ""} ${isScrollMobile ? "is-scrollable-mobile" : ""}">
              ${latestHospitalRows.map(renderExpandedHospitalCard).join("")}
            </div>`;
        }
        return;
      }

      const matches = latestHospitalRows.filter((r) => {
        const name = r.name.toLowerCase();
        const tokenStr = String(r.token);
        const dateStr = r.date.toLowerCase();
        const dLabel = dayLabel(r.date).toLowerCase();
        const docName = (r.doctorName || "").toLowerCase();
        const spec = (r.specialty || "").toLowerCase();
        const phone = (r.patientPhone || "").toLowerCase();
        return (
          name.includes(q) ||
          tokenStr === q ||
          tokenStr.includes(q) ||
          docName.includes(q) ||
          spec.includes(q) ||
          dateStr.includes(q) ||
          dLabel.includes(q) ||
          phone.includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      });

      if (matches.length === 0) {
        resultsContainer.innerHTML = `
          <div class="dash-verify-empty-box" style="text-align:center; padding:2rem 1.25rem; background:rgba(63,90,75,0.03); border:1px dashed rgba(63,90,75,0.18); border-radius:16px;">
            <p style="margin:0 0 0.4rem; font-size:0.98rem; font-weight:750; color:var(--ink, #212a26);">No Patient Record Matches "${esc(searchInput?.value || "")}"</p>
            <p style="margin:0; font-size:0.84rem; color:rgba(33,42,38,0.65); max-width:24rem; margin:auto; line-height:1.4;">Try searching by token number, specialist name, or appointment date.</p>
          </div>`;
      } else {
        const totalMatches = matches.length;
        const isScrollDesktop = totalMatches > 10;
        const isScrollMobile = totalMatches > 5;
        resultsContainer.innerHTML = `
          <p style="margin:0 0 0.85rem; font-size:0.84rem; color:var(--accent-deep, #273b30); font-weight:750;">
            Found ${totalMatches} matching hospital patient ${totalMatches === 1 ? "record" : "records"}:
          </p>
          <div class="dash-expanded-list ${isScrollDesktop ? "is-scrollable-desktop" : ""} ${isScrollMobile ? "is-scrollable-mobile" : ""}">
            ${matches.map(renderExpandedHospitalCard).join("")}
          </div>`;
      }
    };

    // Placeholder disappears automatically when clicking/focusing into search
    searchInput?.addEventListener("focus", () => {
      searchInput.placeholder = "";
    });
    searchInput?.addEventListener("blur", () => {
      if (!searchInput.value.trim()) {
        searchInput.placeholder = DEFAULT_HSP_PLACEHOLDER;
      }
    });

    searchInput?.addEventListener("input", updateHospitalSearch);
    clearBtn?.addEventListener("click", () => {
      if (searchInput) {
        searchInput.value = "";
        searchInput.placeholder = DEFAULT_HSP_PLACEHOLDER;
        searchInput.focus();
      }
      updateHospitalSearch();
    });

    // Render detailed doctor drilldown view
    const renderDoctorDrilldown = (): void => {
      if (!drilldownPanel) return;
      if (!activeDoctorDrilldown) {
        drilldownPanel.style.display = "none";
        drilldownPanel.innerHTML = "";
        return;
      }

      const doc = doctors.find((d) => d.id === activeDoctorDrilldown);
      if (!doc) {
        drilldownPanel.style.display = "none";
        drilldownPanel.innerHTML = "";
        return;
      }

      const docRows = latestHospitalRows.filter((r) => r.doctorId === activeDoctorDrilldown);
      const today = todayStr();
      const docTodayRows = docRows.filter((r) => r.date === today);
      const activeInRoom = docRows.find((r) => r.visit === "checked-in");
      const docHistoryRows = docRows.filter((r) => r.visit === "done" || (r.date < today && r.visit !== "checked-in"));
      const docPhone = getDoctorPhone(doc.id, doc.phone, clinic?.phone || defaults.phone);

      drilldownPanel.style.display = "block";
      drilldownPanel.innerHTML = `
        <section class="profile-card-block hsp-drilldown-card">
          <div class="hsp-drilldown-topbar" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; flex-wrap:wrap; gap:0.5rem;">
            <button class="btn btn--solid btn--plain" type="button" id="hsp-drilldown-back" style="padding:0.45rem 1rem; font-size:0.86rem;">
              <span class="btn-inner">
                <span class="btn-icon">${icons.arrowLeft}</span>
                <span class="btn-text">Back to All Doctors</span>
              </span>
            </button>
            <span class="dash-badge dash-badge--token">Specialist Live Queue &amp; Patient Log</span>
          </div>

          <!-- Doctor Header Summary -->
          <div class="hsp-drilldown-header">
            <div class="hsp-drilldown-avatar">
              ${doc.photo ? photoImg(doc.photo, { w: 84, h: 84, alt: doc.name }) : avatar}
            </div>
            <div class="hsp-drilldown-info" style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <h2 style="margin:0; font-size:1.35rem; color:var(--ink, #212a26);">Dr. ${esc(doc.name)}</h2>
                <span class="doc-spec-badge">${esc(doc.specialty || "Specialist")}</span>
              </div>
              <p style="margin:0.25rem 0 0.65rem; color:rgba(33,42,38,0.7); font-size:0.9rem;">
                ${esc([doc.degrees, doc.experience ? `${doc.experience} years experience` : ""].filter(Boolean).join(" · "))}
              </p>
              <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                <span class="hsp-fee-pill">New Fee: ৳ ${esc(doc.fee)}</span>
                ${doc.feeFollowUp ? `<span class="hsp-fee-pill" style="opacity:0.85;">Follow-up: ৳ ${esc(doc.feeFollowUp)}</span>` : ""}
                <span class="dash-badge dash-badge--token">${docTodayRows.length} Booked Today</span>
                <span class="dash-badge dash-badge--verified">${docHistoryRows.length} Consultations Recorded</span>
              </div>
              <div style="display:flex; align-items:center; gap:0.4rem; margin-top:0.45rem; font-size:0.9rem; color:var(--brand, #1b5e34);">
                <span style="display:inline-flex; vertical-align:middle;">${icons.phone}</span>
                <strong>Direct Contact:</strong>
                <button type="button" class="hsp-phone-link-btn" data-call-btn data-call-id="${esc(doc.id)}" data-call-name="${esc(doc.name)}" data-call-num="${esc(docPhone)}" style="background:none; border:none; padding:0; font:inherit; color:var(--brand, #1b5e34); font-weight:700; cursor:pointer; text-decoration:underline;">
                  ${esc(docPhone)}
                </button>
                <button class="nav-pill nav-pill--call" type="button" data-call-btn data-call-id="${esc(doc.id)}" data-call-name="${esc(doc.name)}" data-call-num="${esc(docPhone)}" title="Call Dr. ${esc(doc.name)}" style="padding:0.2rem 0.6rem; font-size:0.8rem; margin-left:0.35rem; display:inline-flex; align-items:center; gap:0.3rem; color:#1b5e34; font-weight:700; border-color:rgba(30,130,76,0.35); background:rgba(30,130,76,0.08); cursor:pointer;">
                  <span style="display:inline-flex; vertical-align:middle;">${icons.phone}</span>
                  <span>Call</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Active Patient In Chamber Highlight -->
          ${
            activeInRoom
              ? `
            <div class="hsp-active-chamber-banner">
              <div style="display:flex; align-items:center; gap:0.75rem;">
                <span class="topbar-pulse"></span>
                <div>
                  <strong style="color:#1b5e34; font-size:0.92rem; letter-spacing:0.02em; text-transform:uppercase;">Currently in Consultation in Room</strong>
                  <p style="margin:0.2rem 0 0; font-size:1.05rem; font-weight:750; color:var(--ink, #212a26);">
                    ${esc(activeInRoom.name)} <span class="dash-badge dash-badge--token" style="margin-left:0.4rem;">Token #${activeInRoom.token}</span>
                  </p>
                  <span style="font-size:0.84rem; color:rgba(33,42,38,0.7);">
                    Checked in at ${hhmm(activeInRoom.checkedInAt)} · Elapsed: ${formatDuration(Math.max(0, Math.floor((Date.now() - activeInRoom.checkedInAt) / 1000)))}
                  </span>
                </div>
              </div>
              <div style="text-align:right;">
                <span class="dash-meta-label">Consultation Fee</span>
                <span class="dash-token dash-token--fee">${taka(activeInRoom.feeCharged || doc.fee)}</span>
              </div>
            </div>`
              : `
            <div class="hsp-idle-chamber-banner">
              <span>⚪ Consultation chamber is currently idle / ready for next patient.</span>
            </div>`
          }

          <!-- Today's Queue Section -->
          <div style="margin-top:2rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
              <h3 style="font-size:1.1rem; margin:0; color:var(--ink, #212a26);">Today's Patient Queue (${docTodayRows.length})</h3>
              <span style="font-size:0.82rem; color:rgba(33,42,38,0.6);">Real-time status for today</span>
            </div>
            ${
              docTodayRows.length
                ? `
              <ul class="dash-list">
                ${docTodayRows
                  .map(
                    (r) => `
                    <li class="dash-patient-item ${r.visit === "checked-in" ? "is-active-room" : ""}">
                      <div class="dash-patient-header">
                        <div class="dash-patient-main">
                          <strong class="dash-patient-name">${esc(r.name)}</strong>
                          <div class="dash-patient-tags">
                            <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                            <span class="dash-badge dash-badge--status ${r.visit === "checked-in" ? "is-in-room" : r.visit === "done" ? "is-done" : r.visit === "no-show" ? "is-noshow" : ""}">
                              ${r.visit === "checked-in" ? "🟢 In Room Now" : r.visit === "done" ? "Completed" : r.visit === "no-show" ? "Did Not Come" : "Waiting in Queue"}
                            </span>
                          </div>
                        </div>
                        <div class="dash-meta">
                          <span class="dash-meta-label">Fee Charged</span>
                          <span class="dash-token dash-token--fee">${taka(r.feeCharged || doc.fee)}</span>
                        </div>
                      </div>
                      <div class="dash-patient-footer">
                        <span class="dash-patient-detail">${esc(dayLabel(r.date))} · ${esc(r.session.toUpperCase())} Slot ${r.checkedInAt ? `· In: ${hhmm(r.checkedInAt)}` : ""} ${r.checkedOutAt ? `· Out: ${hhmm(r.checkedOutAt)}` : ""}</span>
                      </div>
                    </li>`,
                  )
                  .join("")}
              </ul>`
                : `<p class="dr-empty">No patients booked for Dr. ${esc(doc.name)} today.</p>`
            }
          </div>

          <!-- Doctor's Consultation History Section -->
          <div style="margin-top:2.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
              <h3 style="font-size:1.1rem; margin:0; color:var(--ink, #212a26);">Consultation History &amp; Durations (${docHistoryRows.length})</h3>
              <span style="font-size:0.82rem; color:rgba(33,42,38,0.6);">Completed visits, fees, and appointment durations</span>
            </div>
            ${
              docHistoryRows.length
                ? `
              <ul class="dash-list">
                ${docHistoryRows
                  .slice(0, 50)
                  .map(
                    (r) => `
                    <li class="dash-patient-item">
                      <div class="dash-patient-header">
                        <div class="dash-patient-main">
                          <strong class="dash-patient-name">${esc(r.name)}</strong>
                          <div class="dash-patient-tags">
                            <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                            <span class="dash-badge dash-badge--status is-done">Completed</span>
                            ${r.durationSec ? `<span class="dash-badge dash-badge--type">${formatDuration(r.durationSec)} duration</span>` : ""}
                          </div>
                        </div>
                        <div class="dash-meta">
                          <span class="dash-meta-label">Fee Charged</span>
                          <span class="dash-token dash-token--fee">${taka(r.feeCharged || doc.fee)}</span>
                        </div>
                      </div>
                      <div class="dash-patient-footer">
                        <span class="dash-patient-detail">${esc(dayLabel(r.date))} · ${esc(r.session.toUpperCase())} Slot ${r.checkedInAt ? `· In: ${hhmm(r.checkedInAt)}` : ""} ${r.checkedOutAt ? `· Out: ${hhmm(r.checkedOutAt)}` : ""}</span>
                      </div>
                    </li>`,
                  )
                  .join("")}
              </ul>`
                : `<p class="dr-empty">No previous completed consultations on record for Dr. ${esc(doc.name)}.</p>`
            }
          </div>
        </section>
      `;

      drilldownPanel.querySelector("#hsp-drilldown-back")?.addEventListener("click", () => {
        activeDoctorDrilldown = null;
        drilldownPanel.style.display = "none";
        drilldownPanel.innerHTML = "";
        document.querySelector("#hsp-roster-section")?.scrollIntoView({ behavior: "smooth" });
      });
      wireCallButtons(drilldownPanel);
    };

    const closeHospitalFeeModal = (): void => {
      document.querySelector("#hsp-fee-modal-wrap")?.remove();
      document.body.classList.remove("dash-modal-open");
    };

    const openHospitalFeeModal = (doneRows: HospitalPatientRow[], totalEarned: number): void => {
      closeHospitalFeeModal();
      const newPatients = doneRows.filter((r) => r.patientType !== "follow-up");
      const followUpPatients = doneRows.filter((r) => r.patientType === "follow-up");
      const newEarned = newPatients.reduce((sum, r) => sum + r.feeCharged, 0);
      const followUpEarned = followUpPatients.reduce((sum, r) => sum + r.feeCharged, 0);

      const modal = document.createElement("div");
      modal.id = "hsp-fee-modal-wrap";
      modal.className = "dash-history-modal";
      modal.innerHTML = `
        <button class="dash-modal-backdrop" type="button" data-modal-close aria-label="Close fee details"></button>
        <section class="dash-modal-panel dash-modal-panel--fee" role="dialog" aria-modal="true" aria-labelledby="hsp-fee-modal-title">
          <header class="dash-modal-header" style="display:flex; justify-content:space-between; align-items:center;">
            <div>
              <span class="dash-badge dash-badge--token" style="margin-bottom:0.35rem; display:inline-block;">Hospital Revenue Verification</span>
              <h2 id="hsp-fee-modal-title" style="margin:0; font-size:1.35rem; font-family:var(--font-serif, serif);">Total Recorded Fees</h2>
            </div>
            <button class="dash-modal-close" type="button" data-modal-close aria-label="Close" style="position:static;">×</button>
          </header>
          <div class="dash-modal-content">
            <div class="dash-fee-hero">
              <span class="dash-fee-hero-tag">Exact Lifetime Hospital Revenue</span>
              <div class="dash-fee-hero-val">${taka(totalEarned)} BDT</div>
              <p class="dash-fee-hero-sub">Total verified fees recorded across all ${doneRows.length} completed specialist consultations.</p>
            </div>
            <div class="dash-fee-breakdown">
              <div class="dmb-row">
                <span>Completed Consultations</span>
                <strong>${doneRows.length} patients</strong>
              </div>
              <div class="dmb-row">
                <span>New Patient Consultations (${newPatients.length})</span>
                <strong>${taka(newEarned)}</strong>
              </div>
              <div class="dmb-row">
                <span>Follow-Up Consultations (${followUpPatients.length})</span>
                <strong>${taka(followUpEarned)}</strong>
              </div>
              <div class="dmb-row dmb-row--total">
                <span>Total Recorded Revenue</span>
                <strong style="color:var(--accent);">${taka(totalEarned)} BDT</strong>
              </div>
            </div>
            <div style="margin-top:1.5rem; text-align:right;">
              <button class="btn btn--solid btn--primary" type="button" data-modal-close style="min-width:110px;">Close</button>
            </div>
          </div>
        </section>`;
      document.body.append(modal);
      document.body.classList.add("dash-modal-open");
      modal.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeHospitalFeeModal));
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          closeHospitalFeeModal();
          window.removeEventListener("keydown", onKeyDown);
        }
      };
      window.addEventListener("keydown", onKeyDown);
    };

    const paintDashboard = (allRows: HospitalPatientRow[]): void => {
      if (!alive) return;
      latestHospitalRows = allRows;
      const today = todayStr();
      const todayRows = allRows.filter((r) => r.date === today);
      const activeNowRows = allRows.filter((r) => r.visit === "checked-in");
      const doneRows = allRows.filter((r) => r.visit === "done");
      const todayDoneRows = todayRows.filter((r) => r.visit === "done");
      const totalEarned = doneRows.reduce((sum, r) => sum + r.feeCharged, 0);

      if (statsTodayBooked) statsTodayBooked.textContent = String(todayRows.length);
      if (statsActiveNow) statsActiveNow.textContent = String(activeNowRows.length);
      if (statsTodayDone) statsTodayDone.textContent = String(todayDoneRows.length);
      if (statsTotalFees) statsTotalFees.textContent = formatCompactFee(totalEarned);

      const hspFeeBtn = root.querySelector<HTMLElement>("#hsp-btn-fees");
      if (hspFeeBtn) {
        hspFeeBtn.onclick = () => openHospitalFeeModal(doneRows, totalEarned);
        hspFeeBtn.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openHospitalFeeModal(doneRows, totalEarned);
          }
        };
      }

      if (verifyCountBadge) {
        verifyCountBadge.textContent = `${allRows.length} Hospital ${allRows.length === 1 ? "Record" : "Records"} on File`;
      }

      // Render Doctor Roster Grid
      if (doctorRosterContainer) {
        if (!doctors.length) {
          doctorRosterContainer.innerHTML = `<p class="dr-empty" style="grid-column:1/-1;">No doctors listed in hospital directory yet.</p>`;
        } else {
          doctorRosterContainer.innerHTML = doctors
            .map((d) => {
              const docRows = allRows.filter((r) => r.doctorId === d.id);
              const docToday = docRows.filter((r) => r.date === today);
              const activeDocPatient = docRows.find((r) => r.visit === "checked-in");
              const phone = getDoctorPhone(d.id, d.phone, clinic?.phone || defaults.phone);

              return `
                <div class="hsp-roster-card">
                  <div class="hsp-roster-top">
                    <div class="hsp-roster-avatar">
                      ${d.photo ? photoImg(d.photo, { w: 58, h: 58, alt: d.name }) : avatar}
                    </div>
                    <div class="hsp-roster-meta">
                      <strong class="hsp-roster-name">Dr. ${esc(d.name)}</strong>
                      <span class="doc-spec-badge" style="margin-bottom:0.25rem;">${esc(d.specialty || "Specialist")}</span>
                      <div class="hsp-dc-phone" style="display:inline-flex; align-items:center; gap:0.35rem; font-size:0.82rem; color:var(--brand, #1b5e34); font-weight:700; margin:0.2rem 0;">
                        <span style="display:inline-flex; vertical-align:middle; font-size:0.95rem;">${icons.phone}</span>
                        <button type="button" class="hsp-phone-link-btn" data-call-btn data-call-id="${esc(d.id)}" data-call-name="${esc(d.name)}" data-call-num="${esc(phone)}" style="background:none; border:none; padding:0; font:inherit; color:inherit; font-weight:700; cursor:pointer; text-decoration:underline;">
                          ${esc(phone)}
                        </button>
                      </div>
                      <div style="font-size:0.82rem; color:rgba(33,42,38,0.65);">Fee: ৳ ${esc(d.fee)}</div>
                    </div>
                  </div>

                  <!-- Live In-Chamber Status Pill -->
                  <div class="hsp-live-pulse-badge ${activeDocPatient ? "is-active" : "is-idle"}">
                    ${
                      activeDocPatient
                        ? `<span class="topbar-pulse"></span> <span>In Room: <strong>${esc(activeDocPatient.name)}</strong> (#${activeDocPatient.token})</span>`
                        : "⚪ Chamber Idle / Available"
                    }
                  </div>

                  <!-- Quick Metrics -->
                  <div class="hsp-roster-metrics">
                    <span><strong>${docToday.length}</strong> Booked Today</span>
                    <span><strong>${docRows.length}</strong> Total Records</span>
                  </div>

                  <!-- Action Button to Open Doctor Queue & History Drilldown -->
                  <button class="btn btn--solid btn--plain btn--view-doc-history" type="button" data-drilldown-id="${esc(d.id)}" style="width:100%; justify-content:center; padding:0.55rem 1rem;">
                    <span class="btn-inner">
                      <span class="btn-icon">${icons.stethoscope}</span>
                      <span class="btn-text">View Doctor Queue &amp; History</span>
                    </span>
                  </button>
                </div>`;
            })
            .join("");

          // Wire drilldown click handlers
          doctorRosterContainer.querySelectorAll<HTMLButtonElement>("[data-drilldown-id]").forEach((btn) => {
            btn.addEventListener("click", () => {
              activeDoctorDrilldown = btn.dataset.drilldownId || null;
              renderDoctorDrilldown();
              drilldownPanel?.scrollIntoView({ behavior: "smooth" });
            });
          });
          wireCallButtons(doctorRosterContainer);
        }
      }

      // Render Live Today's Hospital Queue
      if (todayQueueList) {
        if (!todayRows.length) {
          todayQueueList.innerHTML = `<p class="dr-empty">No patient appointments booked in the hospital today.</p>`;
        } else {
          // Sort so in-room patients are at top, followed by waiting tokens
          const sortedToday = [...todayRows].sort((a, b) => {
            if (a.visit === "checked-in" && b.visit !== "checked-in") return -1;
            if (b.visit === "checked-in" && a.visit !== "checked-in") return 1;
            return inOrder(a, b);
          });

          todayQueueList.innerHTML = `
            <ul class="dash-list">
              ${sortedToday
                .map(
                  (r) => `
                <li class="dash-patient-item ${r.visit === "checked-in" ? "is-active-room" : ""}">
                  <div class="dash-patient-header">
                    <div class="dash-patient-main">
                      <strong class="dash-patient-name">${esc(r.name)}</strong>
                      <div class="dash-patient-tags">
                        <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                        <span class="dash-badge dash-badge--type">Dr. ${esc(r.doctorName || "Specialist")}</span>
                        <span class="dash-badge dash-badge--status ${r.visit === "checked-in" ? "is-in-room" : r.visit === "done" ? "is-done" : r.visit === "no-show" ? "is-noshow" : ""}">
                          ${r.visit === "checked-in" ? "🟢 In Room Now" : r.visit === "done" ? "Completed" : r.visit === "no-show" ? "Did Not Come" : "Waiting in Queue"}
                        </span>
                      </div>
                    </div>
                    <div class="dash-meta">
                      <span class="dash-meta-label">Fee</span>
                      <span class="dash-token dash-token--fee">${taka(r.feeCharged)}</span>
                    </div>
                  </div>
                  <div class="dash-patient-footer">
                    <span class="dash-patient-detail">${esc(r.session.toUpperCase())} Slot ${r.checkedInAt ? `· In: ${hhmm(r.checkedInAt)}` : ""} ${r.checkedOutAt ? `· Out: ${hhmm(r.checkedOutAt)}` : ""}</span>
                  </div>
                </li>`,
                )
                .join("")}
            </ul>`;
        }
      }

      if (activeDoctorDrilldown) renderDoctorDrilldown();
      updateHospitalSearch();
    };

    stopLiveDashboard = subscribeHospitalRows(currentClinic.id, (rows) => {
      paintDashboard(rows);
    });
  };

  // ---------- Doctors Tab ----------

  const showDoctors = (): void => {
    if (!clinic) return showHospitalEditor();
    heading("Doctors", `The medical specialists of ${clinic.name}. Each doctor appears on your hospital page and in Our Doctors.`);
    syncNav();
    updateBannerAndHeader();

    root.innerHTML = `
      <div class="profile-card-block">
        <div class="pcb-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
          <div>
            <p class="tag">Hospital Directory</p>
            <h2>Listed Doctors (${doctors.length})</h2>
            <p class="doc-note">Each doctor appears on your hospital's public profile and in Our Doctors for patient booking.</p>
          </div>
          <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
            <button class="nav-pill" type="button" data-find><span class="btn-icon" style="margin-right:0.35rem;">${icons.search}</span>Find &amp; Invite</button>
            <button class="btn btn--solid btn--plain" type="button" data-add>
              <span class="btn-inner"><span class="btn-text">+ Add a Doctor</span></span>
            </button>
          </div>
        </div>

        ${notice ? `<p class="auth-msg is-ok" role="status" style="margin-bottom:1rem;">${esc(notice)}</p>` : ""}
        <p class="auth-msg" id="hsp-msg" role="alert"></p>

        ${
          invites.length
            ? `
        <div class="hsp-invites-banner">
          <div class="hsp-ib-text">
            <span class="hsp-ib-icon">${icons.clock}</span>
            <span><strong>${invites.length} pending invitation${invites.length === 1 ? "" : "s"}</strong> awaiting doctor response</span>
          </div>
          <button class="nav-pill" type="button" data-view-invites>Review Invitations</button>
        </div>`
            : ""
        }

        ${
          doctors.length
            ? (() => {
                const groups = new Map<string, HospitalDoctor[]>();
                for (const d of doctors) {
                  const cats = [...new Set([d.specialty, ...d.treats].map((x) => x.trim()).filter(Boolean))];
                  for (const category of cats.length ? cats : ["Other doctors"])
                    groups.set(category, [...(groups.get(category) ?? []), d]);
                }
                return [...groups.entries()]
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(
                    ([category, list]) => `
                  <div class="hsp-category-group">
                    <h3 class="hsp-cat-heading">${esc(category)} <span class="hsp-cat-count">(${list.length})</span></h3>
                    <div class="hsp-doc-grid">
                      ${list.map(renderDoctorItem).join("")}
                    </div>
                  </div>
                `,
                  )
                  .join("");
              })()
            : `
          <div class="hsp-empty-state">
            <div class="hsp-empty-icon">${icons.stethoscope}</div>
            <h3>No Doctors Added Yet</h3>
            <p>Invite doctors who are already registered on Daktarly, or add and configure a new doctor profile directly.</p>
            <div style="display:flex; gap:0.75rem; justify-content:center; margin-top:1.25rem;">
              <button class="btn btn--solid btn--plain" type="button" data-add><span class="btn-inner"><span class="btn-text">Add a Doctor</span></span></button>
              <button class="nav-pill" type="button" data-find>Find &amp; Invite</button>
            </div>
          </div>
        `
        }
      </div>`;

    notice = "";
    root.querySelector("[data-add]")?.addEventListener("click", () => showDoctorForm(null));
    root.querySelectorAll<HTMLElement>("[data-find]").forEach((b) =>
      b.addEventListener("click", () => {
        location.hash = "#/staff/find";
      }),
    );
    root.querySelectorAll<HTMLElement>("[data-view-invites]").forEach((b) =>
      b.addEventListener("click", () => {
        location.hash = "#/staff/find";
      }),
    );
    root.querySelectorAll<HTMLElement>("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => showDoctorForm(doctors.find((d) => d.id === b.dataset.edit) ?? null)),
    );
    root.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((b) =>
      b.addEventListener("click", async () => {
        const d = doctors.find((x) => x.id === b.dataset.remove);
        if (!d) return;
        const ask = d.linked
          ? `Remove ${d.name} from your hospital? They stay on Daktarly with their own profile, but are no longer listed under your hospital.`
          : `Remove ${d.name} from your hospital? Their page is deleted and patients can no longer book them.`;
        if (!window.confirm(ask)) return;
        b.disabled = true;
        try {
          await hospitalDoctorRemove(d.id);
          fresh();
          await load();
          showTopToast(`${d.name} was removed`);
          if (alive) showDoctors();
        } catch (e) {
          b.disabled = false;
          root.querySelector<HTMLElement>("#hsp-msg")!.textContent =
            e instanceof ApplyError ? e.message : "It could not be removed. Please try again.";
        }
      }),
    );
    wireCallButtons(root);
  };

  // ---------- Find doctors already on Daktarly, and invite them ----------

  const showFind = (): void => {
    if (!clinic) return showHospitalEditor();
    heading("Find doctors", "Search certified doctors on Daktarly. When you invite one, they receive an invitation to join your hospital network.");
    syncNav();
    updateBannerAndHeader();

    root.innerHTML = `
      <div class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Network Expansion</p>
          <h2>Find &amp; Invite Doctors</h2>
          <p class="doc-note">Enter a doctor's name, specialty, or qualification to find verified practitioners.</p>
        </div>

        ${notice ? `<p class="auth-msg is-ok" role="status" style="margin-bottom:1rem;">${esc(notice)}</p>` : ""}
        <p class="auth-msg" id="hsp-msg" role="alert"></p>

        <div class="hsp-search-bar-wrap">
          <span class="hsp-sb-icon">${icons.search}</span>
          <input id="hsp-find-input" type="text" class="hsp-sb-input" placeholder="Search by doctor name, specialty, degrees, or area..." autocomplete="off" />
        </div>

        <div id="hsp-find-results" class="hsp-find-results"></div>

        ${
          invites.length
            ? `
        <div class="hsp-pending-section">
          <h3 class="hsp-cat-heading" style="margin-top:2.5rem;">Sent Invitations Awaiting Approval (${invites.length})</h3>
          <div class="hsp-doc-grid">
            ${invites
              .map(
                (i) => `
              <div class="hsp-doctor-card hsp-doctor-card--invite">
                <div class="hsp-dc-avatar"><span class="hsp-avatar-inner">${icons.user}</span></div>
                <div class="hsp-dc-info">
                  <strong class="hsp-dc-name">${esc(i.doctorName)}</strong>
                  <p class="hsp-dc-deg" style="color:var(--accent);">Invitation sent · Waiting for doctor's response</p>
                </div>
                <div class="hsp-dc-actions">
                  <button class="nav-pill nav-pill--danger" type="button" data-cancel="${esc(i.doctorId)}">Cancel Invitation</button>
                </div>
              </div>
            `,
              )
              .join("")}
          </div>
        </div>`
            : ""
        }
      </div>`;

    notice = "";
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const out = root.querySelector<HTMLElement>("#hsp-find-results")!;
    const input = root.querySelector<HTMLInputElement>("#hsp-find-input")!;
    const say = (t: string): void => void (msg.textContent = t);
    let found: FoundDoctor[] = [];

    const foundCard = (d: FoundDoctor): string => `
      <div class="hsp-doctor-card">
        <div class="hsp-dc-avatar">
          ${d.photo ? photoImg(d.photo, { w: 84, h: 84, alt: d.name }) : avatar}
        </div>
        <div class="hsp-dc-info">
          <div class="hsp-dc-top">
            <strong class="hsp-dc-name">${esc(d.name)}</strong>
            ${d.specialty ? `<span class="doc-spec-badge">${esc(d.specialty)}</span>` : ""}
          </div>
          <p class="hsp-dc-deg">${esc([d.degrees, d.experience ? `${d.experience} years experience` : ""].filter(Boolean).join(" · "))}</p>
          <p class="hsp-dc-deg" style="margin-top:0.15rem;">${esc([d.hospital, d.area].filter(Boolean).join(", "))}</p>
        </div>
        <div class="hsp-dc-actions">
          <a class="nav-pill" href="#/doctor/${esc(d.id)}" target="_blank" rel="noopener">View profile</a>
          <button class="btn btn--solid btn--plain" type="button" data-invite="${esc(d.id)}"${d.invited ? " disabled" : ""} style="padding:0.45rem 1rem; font-size:0.84rem;">
            <span class="btn-inner"><span class="btn-text">${d.invited ? "Invited" : "Invite to Hospital"}</span></span>
          </button>
        </div>
      </div>`;

    const paint = (): void => {
      out.innerHTML = found.length ? `<div class="hsp-doc-grid">${found.map(foundCard).join("")}</div>` : "";
    };

    let request = 0;
    const searchLive = async (): Promise<void> => {
      const q = input.value.trim();
      const ticket = ++request;
      if (q.length < 2) {
        found = [];
        out.innerHTML = "";
        say(q ? "Type at least two letters to search doctors." : "");
        return;
      }
      say("");
      out.innerHTML = `<p class="dr-empty">Searching doctors across Daktarly…</p>`;
      try {
        const result = await hospitalFindDoctors(q);
        if (!alive || ticket !== request) return;
        found = result;
        if (!found.length) {
          out.innerHTML = `<p class="dr-empty">No registered doctor matched "${esc(q)}". Doctors must have created their Daktarly profile first.</p>`;
        } else {
          paint();
        }
      } catch (err) {
        if (ticket !== request) return;
        out.innerHTML = "";
        say(err instanceof ApplyError ? err.message : "The search could not be completed. Please try again.");
      }
    };

    let debounce = 0;
    input.addEventListener("input", () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => void searchLive(), 220);
    });

    out.addEventListener("click", async (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-invite]");
      if (!b || b.disabled) return;
      const d = found.find((x) => x.id === b.dataset.invite);
      if (!d) return;
      if (!window.confirm(`Invite Dr. ${d.name} to join ${clinic!.name}? They will receive an email and appear on your list once approved.`)) return;
      b.disabled = true;
      say("");
      try {
        await hospitalInvite(d.id);
        await load();
        showTopToast(`Invitation sent to Dr. ${d.name}`);
        if (alive) showFind();
      } catch (err) {
        b.disabled = false;
        say(err instanceof ApplyError ? err.message : "The invitation could not be sent. Please try again.");
      }
    });

    root.querySelectorAll<HTMLButtonElement>("[data-cancel]").forEach((b) =>
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await hospitalInviteCancel(b.dataset.cancel!);
          await load();
          showTopToast("The invitation was cancelled");
          if (alive) showFind();
        } catch (err) {
          b.disabled = false;
          say(err instanceof ApplyError ? err.message : "It could not be cancelled. Please try again.");
        }
      }),
    );

    input.focus();
  };

  // ---------- Doctor Editor / Creator Form ----------

  const showDoctorForm = (d: HospitalDoctor | null): void => {
    const p = d ?? blankDoctor();
    const editing = Boolean(d);
    heading(editing ? "Edit Doctor" : "Add a Doctor", "These details are what patients see on the doctor's booking page.");
    syncNav();
    let blob: Blob | null = null;
    let preview = p.photo;

    root.innerHTML = `
    <form class="stf-form" id="hsp-form" novalidate>
      <!-- Photo Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Identity</p>
          <h2>Doctor Photo</h2>
          <p class="doc-note">Professional portrait shown on the doctor's public profile.</p>
        </div>
        <div class="stf-photo">
          <div class="avatar avatar--lg" id="hsp-avatar" style="width:100px; height:100px; border-radius:50%; overflow:hidden; border:2px solid rgba(63,90,75,0.2);"></div>
          <div class="stf-photo-actions">
            <button class="nav-pill" type="button" id="hsp-pick">Choose a photo</button>
            <button class="nav-pill nav-pill--danger" type="button" id="hsp-nophoto" hidden>Remove photo</button>
          </div>
          <input id="hsp-file" type="file" accept="image/*" hidden />
        </div>
      </section>

      <!-- Details Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Profile Information</p>
          <h2>About the Doctor</h2>
        </div>
        <div class="apply-grid">
          ${field("Full name", "name", p.name, 'autocomplete="off" placeholder="Dr. Full Name"')}
          ${field("Specialty", "specialty", p.specialty, 'placeholder="e.g. Cardiology, Neurology"')}
          ${field("Degrees & Qualifications", "degrees", p.degrees, 'placeholder="e.g. MBBS, FCPS, MD"')}
          <div class="field"><label class="field-label" for="hsp-experience">Years of Experience</label><input id="hsp-experience" name="experience" type="number" min="0" max="70" step="1" value="${esc(p.experience || "")}" inputmode="numeric" /></div>
          ${field("Contact number (Confidential)", "phone", p.phone || "", 'type="tel" autocomplete="tel" placeholder="e.g. 017XXXXXXXX"')}
        </div>
        <p class="doc-note" style="margin-top:0.5rem; color:rgba(33,42,38,0.7); font-size:0.84rem;">
          <strong style="color:#1b5e34;">Confidential:</strong> Only your hospital and platform super administrators can see this contact number. It is never displayed to patients.
        </p>
        ${textarea("Short summary (shown on the doctor's preview card)", "about", p.about, 2, 'maxlength="240"')}
        ${textarea("Detailed biography & background (optional)", "bio", p.bio, 4, 'maxlength="1500"')}
        ${field("Conditions and treatments", "treats", p.treats.join(", "), 'placeholder="Separate with commas, e.g. Hypertension, Heart Disease"')}
      </section>

      <!-- Fees Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Pricing</p>
          <h2>Consultation &amp; Follow-up Fees</h2>
        </div>
        <div class="apply-grid">
          <div class="field"><label class="field-label" for="hsp-fee">Consultation Fee (৳)</label><input id="hsp-fee" name="fee" type="number" min="0" max="100000" step="1" value="${esc(p.fee || "")}" inputmode="numeric" /></div>
          <div class="field"><label class="field-label" for="hsp-feeFollowUp">Follow-up Fee (৳, optional)</label><input id="hsp-feeFollowUp" name="feeFollowUp" type="number" min="0" max="100000" step="1" value="${esc(p.feeFollowUp || "")}" inputmode="numeric" /></div>
          <div class="field"><label class="field-label" for="hsp-followUpDays">Follow-up Window (days)</label><input id="hsp-followUpDays" name="followUpDays" type="number" min="1" max="90" step="1" value="${esc(p.followUpDays || 15)}" inputmode="numeric" /></div>
        </div>
      </section>

      <!-- Schedule Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Schedule</p>
          <h2>Visiting Days &amp; Sessions</h2>
        </div>
        <p class="field-label" style="font-weight:700; margin-bottom:0.6rem;">Visiting Days</p>
        ${checks("days", DAYS.map((n, i) => ({ value: String(i), label: n })), p.days)}
        <p class="field-label" style="font-weight:700; margin-top:1.25rem; margin-bottom:0.6rem;">Sessions</p>
        ${checks("slots", SLOT_KEYS.map((k) => ({ value: k, label: slotLabels[k as keyof typeof slotLabels] ?? k })), p.slots)}
        <div class="apply-grid" style="margin-top:1.25rem;">
          <div class="field"><label class="field-label" for="hsp-capacity">Patients Per Session</label><input id="hsp-capacity" name="capacity" type="number" min="1" max="100" step="1" value="${esc(p.capacity || 20)}" inputmode="numeric" /></div>
        </div>
      </section>

      <p class="auth-msg" id="hsp-msg" role="alert"></p>

      <div class="profile-actions-bar" style="display:flex; gap:0.85rem; align-items:center;">
        <button class="btn btn--solid btn--plain" type="submit" id="hsp-save">
          <span class="btn-inner"><span class="btn-text">${editing ? "Save Changes" : "Add Doctor"}</span></span>
        </button>
        <button class="nav-pill" type="button" id="hsp-cancel">Cancel</button>
      </div>
    </form>`;

    const form = root.querySelector<HTMLFormElement>("#hsp-form")!;
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const box = root.querySelector<HTMLElement>("#hsp-avatar")!;
    const pick = root.querySelector<HTMLButtonElement>("#hsp-pick")!;
    const none = root.querySelector<HTMLButtonElement>("#hsp-nophoto")!;
    const file = root.querySelector<HTMLInputElement>("#hsp-file")!;
    const say = (t: string): void => void (msg.textContent = t);
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
    const many = (n: string): string[] =>
      Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${n}"]:checked`)).map((i) => i.value);

    const paint = (): void => {
      box.innerHTML = preview
        ? blob
          ? `<img src="${esc(preview)}" alt="Doctor photo" style="width:100%;height:100%;object-fit:cover;" />`
          : photoImg(preview, { w: 144, h: 144, alt: "Doctor photo" })
        : avatar;
      pick.textContent = preview ? "Change photo" : "Choose a photo";
      none.hidden = !preview;
    };
    paint();

    pick.addEventListener("click", () => file.click());
    none.addEventListener("click", () => {
      blob = null;
      preview = "";
      paint();
    });

    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const croppedUrl = await openCropper({
          file: f,
          aspectRatio: 1,
          title: "Crop Doctor Photo",
          shape: "circle",
        });
        if (!croppedUrl) return;
        const res = await fetch(croppedUrl);
        const croppedBlob = await res.blob();
        const croppedFile = new File([croppedBlob], "doctor.jpg", { type: "image/jpeg" });
        const prepared = await prepareSquare(croppedFile);
        blob = prepared.blob;
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
        preview = URL.createObjectURL(prepared.blob);
        say("");
        paint();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not process that picture.");
      }
    });

    root.querySelector("#hsp-cancel")!.addEventListener("click", () => {
      location.hash = "#/staff/doctors";
    });

    let saving = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (saving) return;
      const data: DoctorProfileForm = {
        name: val("name"),
        phone: val("phone"),
        specialty: val("specialty"),
        degrees: val("degrees"),
        experience: Number(val("experience") || 0),
        about: val("about"),
        bio: val("bio"),
        treats: val("treats")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        hospital: clinic?.name ?? "",
        area: clinic?.area ?? "",
        fee: Number(val("fee") || 0),
        feeFollowUp: Number(val("feeFollowUp") || 0),
        followUpDays: Number(val("followUpDays") || 15),
        days: many("days").map(Number),
        slots: many("slots"),
        capacity: Number(val("capacity") || 20),
        photo: blob ? "" : preview,
      };

      if (!data.name) return say("Please enter the doctor's full name.");
      if (!data.specialty) return say("Please enter the doctor's specialty.");

      saving = true;
      const button = root.querySelector<HTMLButtonElement>("#hsp-save")!;
      button.disabled = true;
      say("");
      try {
        if (blob) data.photo = (await uploadImage(blob)).url;
        await hospitalDoctorSave(data, p.id);
        fresh();
        await load();
        showTopToast(editing ? "Doctor details updated" : `Dr. ${data.name} added successfully`);
        location.hash = "#/staff/doctors";
      } catch (err) {
        say(
          err instanceof UploadNetworkError
            ? "The photo could not be uploaded. Check your connection and try again."
            : err instanceof ApplyError || err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
        );
        button.disabled = false;
      } finally {
        saving = false;
      }
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ---------- Hospital Editor Form ----------

  const showHospitalEditor = (): void => {
    const setup = !clinic;
    const c: HospitalForm = clinic ?? {
      name: defaults.name,
      kind: "Hospital",
      area: "",
      address: "",
      phone: defaults.phone,
      hours: [],
      about: "",
      services: [],
      treatments: [],
      advancements: [],
      limitations: [],
      photo: "",
    };

    heading(
      setup ? "Set up your hospital" : "Edit Hospital Details",
      setup
        ? "Fill in your hospital details first to begin adding your medical staff."
        : "Manage your hospital profile, contact details, services, and facility overview.",
    );
    syncNav();
    updateBannerAndHeader();

    let blob: Blob | null = null;
    let preview = c.photo;

    root.innerHTML = `
    ${notice ? `<p class="auth-msg is-ok" role="status" style="margin-bottom:1rem;">${esc(notice)}</p>` : ""}
    <form class="stf-form" id="hsp-form" novalidate>
      <!-- Identity & Logo Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Hospital Identity</p>
          <h2>Facility Details &amp; Logo</h2>
          <p class="doc-note">Patients use this information to reach and locate your hospital.</p>
        </div>
        <div class="stf-photo" style="margin-bottom:1.5rem;">
          <div class="avatar avatar--lg" id="hsp-avatar" style="width:100px; height:100px; border-radius:24px; overflow:hidden; border:2px solid rgba(63,90,75,0.2);"></div>
          <div class="stf-photo-actions">
            <button class="nav-pill" type="button" id="hsp-pick">Choose a picture</button>
            <button class="nav-pill nav-pill--danger" type="button" id="hsp-nophoto" hidden>Remove picture</button>
          </div>
          <input id="hsp-file" type="file" accept="image/*" hidden />
        </div>

        <div class="apply-grid">
          ${field("Hospital Name", "name", c.name)}
          <div class="field"><label class="field-label" for="hsp-kind">Facility Type</label><select id="hsp-kind" name="kind"><option${c.kind === "Hospital" ? " selected" : ""}>Hospital</option><option${c.kind === "Clinic" ? " selected" : ""}>Clinic</option></select></div>
          <div class="field"><label class="field-label" for="hsp-area">Area (Location)</label><select id="hsp-area" name="area"><option value="">Select your area</option>${places.map((a) => `<option${a === c.area ? " selected" : ""}>${esc(a)}</option>`).join("")}</select></div>
          ${field("Emergency / Hotline Phone", "phone", c.phone, 'autocomplete="tel"')}
        </div>
        ${field("Street Address", "address", c.address, 'placeholder="e.g. House 12, Road 4, Dhanmondi"')}
      </section>

      <!-- Operations & Bio Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Operating Information</p>
          <h2>Hours &amp; Overview</h2>
        </div>
        ${textarea("Opening Hours (one line each, e.g. Saturday to Thursday: 9 am to 9 pm)", "hours", c.hours.join("\n"), 3)}
        ${textarea("About the hospital / Clinic Overview", "about", c.about, 4, 'maxlength="1500" placeholder="Describe your hospital facility, history, and patient commitments..."')}
      </section>

      <!-- Services & Strengths Card -->
      <section class="profile-card-block">
        <div class="pcb-head">
          <p class="tag">Clinical Capabilities</p>
          <h2>Services, Equipment &amp; Notes</h2>
          <p class="doc-note">Enter one item per line. All sections are optional.</p>
        </div>
        ${textarea("Departments & Services (one line each)", "services", c.services.join("\n"), 4)}
        ${textarea("Treatments & Procedures (one line each)", "treatments", c.treatments.join("\n"), 4)}
        ${textarea("Modern Equipment & Strengths (one line each)", "advancements", c.advancements.join("\n"), 4)}
        ${textarea("Important Notes for Patients (one line each)", "limitations", c.limitations.join("\n"), 3)}
      </section>

      <p class="auth-msg" id="hsp-msg" role="alert"></p>

      <div class="profile-actions-bar" style="display:flex; gap:0.85rem; align-items:center;">
        <button class="btn btn--solid btn--plain" type="submit" id="hsp-save">
          <span class="btn-inner"><span class="btn-text">${setup ? "Save and Continue" : "Save Changes"}</span></span>
        </button>
        ${setup ? "" : `<button class="nav-pill" type="button" id="hsp-cancel">Cancel</button>`}
      </div>
    </form>`;

    notice = "";
    const form = root.querySelector<HTMLFormElement>("#hsp-form")!;
    const msg = root.querySelector<HTMLElement>("#hsp-msg")!;
    const box = root.querySelector<HTMLElement>("#hsp-avatar")!;
    const pick = root.querySelector<HTMLButtonElement>("#hsp-pick")!;
    const none = root.querySelector<HTMLButtonElement>("#hsp-nophoto")!;
    const file = root.querySelector<HTMLInputElement>("#hsp-file")!;
    const say = (t: string): void => void (msg.textContent = t);
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();

    const paint = (): void => {
      box.innerHTML = preview
        ? blob
          ? `<img src="${esc(preview)}" alt="Hospital picture" style="width:100%;height:100%;object-fit:cover;" />`
          : photoImg(preview, { w: 144, h: 144, alt: "Hospital picture" })
        : avatar;
      pick.textContent = preview ? "Change picture" : "Choose a picture";
      none.hidden = !preview;
    };
    paint();

    pick.addEventListener("click", () => file.click());
    none.addEventListener("click", () => {
      blob = null;
      preview = "";
      paint();
    });

    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const croppedUrl = await openCropper({
          file: f,
          aspectRatio: 1,
          title: "Crop Hospital Logo / Picture",
          shape: "rect",
        });
        if (!croppedUrl) return;
        const res = await fetch(croppedUrl);
        const croppedBlob = await res.blob();
        const croppedFile = new File([croppedBlob], "hospital.jpg", { type: "image/jpeg" });
        const prepared = await prepareSquare(croppedFile);
        blob = prepared.blob;
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
        preview = URL.createObjectURL(prepared.blob);
        say("");
        paint();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not use that picture.");
      }
    });

    root.querySelector("#hsp-cancel")?.addEventListener("click", () => {
      location.hash = "#/staff";
    });

    let saving = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (saving) return;
      const data: HospitalForm = {
        name: val("name"),
        kind: val("kind") === "Clinic" ? "Clinic" : "Hospital",
        area: val("area"),
        address: val("address"),
        phone: val("phone"),
        hours: lines(val("hours")),
        about: val("about"),
        services: lines(val("services")),
        treatments: lines(val("treatments")),
        advancements: lines(val("advancements")),
        limitations: lines(val("limitations")),
        photo: blob ? "" : preview,
      };

      if (!data.name) return say("Please enter the hospital name.");

      saving = true;
      const button = root.querySelector<HTMLButtonElement>("#hsp-save")!;
      button.disabled = true;
      say("");
      try {
        if (blob) data.photo = (await uploadImage(blob)).url;
        await hospitalSave(data);
        const session = getSession();
        if (session && data.photo) {
          session.photo = data.photo;
          try {
            localStorage.setItem(`daktarly_clinic_photo_${session.uid}`, data.photo);
          } catch {}
          syncAccountMenu();
        }
        fresh();
        await load();
        showTopToast(setup ? "Hospital page created" : "Hospital details updated successfully");
        location.hash = setup ? "#/staff/doctors" : "#/staff";
      } catch (err) {
        say(
          err instanceof UploadNetworkError
            ? "The picture could not be uploaded. Check your connection and try again."
            : err instanceof ApplyError || err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
        );
        button.disabled = false;
      } finally {
        saving = false;
      }
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onHash = (): void => {
    if (!alive || !clinic) return;
    notice = "";
    stopLiveDashboard?.();
    stopLiveDashboard = null;
    const sub = location.hash.split("/")[2]?.split("?")[0] || "";
    if (sub === "dashboard") showHospitalDashboard();
    else if (sub === "doctors") showDoctors();
    else if (sub === "find") showFind();
    else if (sub === "admin" || sub === "edit") showHospitalEditor();
    else showHospitalPreview();
  };
  window.addEventListener("hashchange", onHash);

  const session = getSession();
  if (session) {
    const cached = getCachedHospital(session.uid);
    if (cached?.clinic) {
      clinic = cached.clinic;
      doctors = cached.doctors;
      invites = cached.invites ?? [];
      updateBannerAndHeader();
      const sub = location.hash.split("/")[2]?.split("?")[0] || "";
      if (sub === "dashboard") showHospitalDashboard();
      else if (sub === "doctors") showDoctors();
      else if (sub === "find") showFind();
      else if (sub === "admin" || sub === "edit") showHospitalEditor();
      else showHospitalPreview();
    }
  }

  void load()
    .then(() => {
      if (!alive) return;
      if (!clinic) return showHospitalEditor();
      const sub = location.hash.split("/")[2]?.split("?")[0] || "";
      if (sub === "dashboard") showHospitalDashboard();
      else if (sub === "doctors") showDoctors();
      else if (sub === "find") showFind();
      else if (sub === "admin" || sub === "edit") showHospitalEditor();
      else showHospitalPreview();
    })
    .catch((e) => {
      if (alive)
        root.innerHTML = `<p class="dr-empty">${esc(e instanceof ApplyError ? e.message : "Your panel could not be loaded. Please try again.")}</p>`;
    });

  return () => {
    alive = false;
    document.querySelector("#hsp-fee-modal-wrap")?.remove();
    document.body.classList.remove("dash-modal-open");
    stopLiveDashboard?.();
    window.removeEventListener("hashchange", onHash);
  };
};
