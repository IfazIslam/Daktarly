import { ageFromDob, displayName, friendlyError, getSession, resendVerification, updateProfile } from "../auth";
import { avatarInner, hasPendingPhoto, prepareDraft, removePhoto, saveDraft } from "../photos";
import type { Draft } from "../photos";
import { initCombo } from "../components/combo";
import { initDatePicker, renderDateField } from "../components/datepicker";
import { initHealthQuestions, renderHealthQuestions } from "../components/health";
import { sexOptions } from "../health";
import { icons } from "../icons";
import { showTopToast } from "../components/toast";
import { openCropper } from "../components/cropper";
import { uploadImage, UploadNetworkError } from "../cloudinary";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const getPatientCover = (uid: string, fallback?: string): string => {
  try {
    const val = localStorage.getItem(`patient_cover_${uid}`);
    if (val) return val;
  } catch {
    return "";
  }
  return fallback || "";
};

const setPatientCover = (uid: string, url: string): void => {
  try {
    localStorage.setItem(`patient_cover_${uid}`, url);
  } catch {
    // ignore quota
  }
};

const field = (label: string, name: string, type: string, value: string, auto = "off", extra = ""): string => `
  <div class="field">
    <label class="field-label" for="pf-${name}">${label}</label>
    <input id="pf-${name}" name="${name}" type="${type}" value="${esc(value)}" autocomplete="${auto}" ${extra} />
  </div>`;

export const renderProfile = (): string => {
  const p = getSession();
  if (!p) return "";
  const verify = p.emailVerified
    ? ""
    : `<p class="profile-verify">${icons.shield} Your email address is not verified yet. Check your inbox for the confirmation link, or <button class="link-btn" type="button" id="pf-resend">resend verification email</button>.</p>`;

  const savedCover = getPatientCover(p.uid, p.cover);
  const defaultCover = new URL("../image/88.jpg", import.meta.url).href;
  const coverUrl = savedCover || defaultCover;

  return `
<div class="wrap profile-page-wrap">
  <!-- Patient Cover Photo Banner -->
  <div class="doctor-cover-banner patient-cover-banner" id="patient-cover-banner" style="background-image: url('${coverUrl}')">
    <div class="dcb-overlay"></div>
    <div class="dcb-edit-wrap">
      <label class="btn btn--solid dcb-edit-btn dcb-edit-btn--desktop" for="patient-cover-file" id="patient-cover-btn">
        <span class="btn-inner">
          <span class="btn-icon">${icons.pen}</span>
          <span class="btn-text">Change Cover Photo</span>
        </span>
      </label>
      <button class="dcb-pen-btn" type="button" id="patient-cover-pen-btn" aria-label="Change Cover Photo">
        ${icons.pen}
      </button>
      <input type="file" id="patient-cover-file" accept="image/*" style="display:none;" />
    </div>
    <div class="patient-cover-save-bar" id="patient-cover-save-bar" hidden>
      <button class="btn btn--solid btn--plain" type="button" id="patient-cover-save-btn">
        <span class="btn-inner"><span class="btn-text">Save Cover</span></span>
      </button>
      <button class="btn btn--ghost btn--plain" type="button" id="patient-cover-cancel-btn">
        <span class="btn-inner"><span class="btn-text">Cancel</span></span>
      </button>
    </div>
    <div class="dcb-status-badge">
      <span class="topbar-pulse"></span>
      <span>Daktarly Patient Member</span>
    </div>
  </div>

  <!-- Profile Hero Header Card (Overlapping Banner) -->
  <header class="doc-hero dd-hero-redesign profile-hero-card">
    <div class="dd-photo-container profile-photo-wrap">
      <div class="dd-avatar-ring profile-avatar-ring">
        <div class="avatar avatar--lg" id="pf-avatar">${avatarInner(p, 144)}</div>
      </div>
      <button class="profile-avatar-edit-badge" type="button" id="pf-upload" aria-label="Change profile photo">
        ${icons.copy}
      </button>
    </div>

    <div class="dd-copy-main profile-hero-copy">
      <div class="dd-title-row">
        <h1 id="pf-name">${esc(displayName(p))}</h1>
        <span class="dd-experience-pill">${esc(p.email)}</span>
      </div>
      <p class="profile-hero-lead">Your medical details are confidential and accessible only to you and your consulting doctors.</p>

      <div class="profile-photo-actions-row">
        <button class="nav-pill" type="button" id="pf-upload-btn">${icons.copy}<span>Change Photo</span></button>
        <button class="nav-pill" type="button" id="pf-remove"${p.photo ? "" : " hidden"}><span>Remove</span></button>
      </div>

      <div class="profile-photo-save" id="pf-photo-save" hidden>
        <button class="btn btn--solid btn--plain" type="button" id="pf-save-photo">
          <span class="btn-inner"><span class="btn-text">Save Profile Photo</span></span>
        </button>
        <button class="link-btn" type="button" id="pf-cancel-photo">Cancel</button>
      </div>
      <input id="pf-file" type="file" accept="image/*" hidden />
      ${verify}
    </div>
  </header>

  <!-- Profile Settings & Health Details Section -->
  <section class="profile-body-section">
    <form class="profile-form-redesign" id="pf-form" novalidate>
      <div class="profile-card-block">
        <div class="pcb-head">
          <span class="section-tag">${icons.user} Personal Info</span>
          <h2>Personal Information</h2>
          <p class="doc-note">Your legal name and age as they should appear on prescription tokens.</p>
        </div>

        <div class="profile-grid-2">
          ${field("First name", "firstName", "text", p.firstName, "given-name")}
          ${field("Last name", "lastName", "text", p.lastName, "family-name")}
          ${field("Email address", "email", "email", p.email, "email", "readonly")}
          <div class="field combo combo--select" data-combo="pf-sex">
            <label class="field-label" for="auth-pf-sex">Sex</label>
            <input id="auth-pf-sex" name="sex" type="text" readonly value="${esc(p.sex)}" placeholder="Select one" role="combobox" aria-expanded="false" aria-controls="list-pf-sex" />
            <ul class="combo-list" id="list-pf-sex" role="listbox"></ul>
          </div>
          ${renderDateField("pf-dob", "Date of birth", "dob", "Select your date of birth")}
          ${field("Calculated Age", "age", "text", String(ageFromDob(p.dob) ?? ""), "off", "readonly tabindex=\"-1\"")}
        </div>
      </div>

      <div class="profile-card-block" id="pf-health">
        <div class="pcb-head">
          <span class="section-tag">${icons.spark} Clinical Profile</span>
          <h2>Health Questions &amp; Preferences</h2>
          <p class="doc-note">Daktarly uses these answers to intelligently recommend doctors, chambers, and hospitals. Keep them up to date.</p>
        </div>
        ${renderHealthQuestions("pf")}
      </div>

      <p class="auth-msg" id="pf-msg" role="alert"></p>
      <div class="profile-actions-bar">
        <button class="btn btn--solid btn--plain" type="submit" id="pf-submit-btn">
          <span class="btn-inner">
            <span class="btn-text">Save All Profile Changes</span>
            <span class="btn-arrow">${icons.check}</span>
          </span>
        </button>
      </div>
    </form>
  </section>
</div>`;
};

export const initProfile = (): (() => void) => {
  const form = document.querySelector<HTMLFormElement>("#pf-form");
  if (!form) return () => {};
  const msg = document.querySelector<HTMLElement>("#pf-msg")!;
  const avatar = document.querySelector<HTMLElement>("#pf-avatar")!;
  const nameEl = document.querySelector<HTMLElement>("#pf-name")!;
  const fileInput = document.querySelector<HTMLInputElement>("#pf-file")!;
  const removeBtn = document.querySelector<HTMLButtonElement>("#pf-remove")!;
  const ageInput = form.elements.namedItem("age") as HTMLInputElement;
  const p = getSession()!;

  const say = (text: string, ok = false): void => {
    msg.textContent = text;
    msg.classList.toggle("is-ok", ok);
  };

  // ----- Cover Photo Logic -----
  const coverFileInput = document.querySelector<HTMLInputElement>("#patient-cover-file");
  const coverBanner = document.querySelector<HTMLElement>("#patient-cover-banner");
  const coverSaveBar = document.querySelector<HTMLElement>("#patient-cover-save-bar");
  const coverSaveBtn = document.querySelector<HTMLButtonElement>("#patient-cover-save-btn");
  const coverCancelBtn = document.querySelector<HTMLButtonElement>("#patient-cover-cancel-btn");
  const coverPenBtn = document.querySelector<HTMLButtonElement>("#patient-cover-pen-btn");
  let coverDraftUrl: string | null = null;
  const initialCover = getPatientCover(p.uid, p.cover);

  coverPenBtn?.addEventListener("click", () => coverFileInput?.click());

  coverFileInput?.addEventListener("change", async () => {
    const file = coverFileInput.files?.[0];
    coverFileInput.value = "";
    if (!file) return;
    try {
      const cropped = await openCropper({
        file,
        aspectRatio: 16 / 9,
        title: "Crop Profile Cover Banner",
        shape: "rect",
      });
      if (cropped) {
        // 1. Immediate optimistic preview
        coverDraftUrl = cropped;
        if (coverBanner) coverBanner.style.backgroundImage = `url('${cropped}')`;
        setPatientCover(p.uid, cropped);
        showTopToast("Uploading cover photo to Cloudinary…");

        // 2. Convert to blob and upload to Cloudinary
        const res = await fetch(cropped);
        const blob = await res.blob();
        const uploaded = await uploadImage(blob);

        // 3. Save Cloudinary URL to localStorage and Firestore profile
        setPatientCover(p.uid, uploaded.url);
        p.cover = uploaded.url;
        coverDraftUrl = uploaded.url;
        if (coverBanner) coverBanner.style.backgroundImage = `url('${uploaded.url}')`;

        await updateProfile({ cover: uploaded.url }).catch((err) => {
          console.warn("Could not sync cover photo to profile document:", err);
        });

        if (coverSaveBar) coverSaveBar.hidden = true;
        showTopToast("Patient cover photo uploaded successfully!");
      }
    } catch (err) {
      console.error("Cover crop or upload failed:", err);
      showTopToast(err instanceof UploadNetworkError ? "Network error uploading photo. Please check your connection." : "Failed to upload cover photo. Please try again.");
    }
  });

  coverSaveBtn?.addEventListener("click", () => {
    if (!coverDraftUrl) return;
    setPatientCover(p.uid, coverDraftUrl);
    if (coverSaveBar) coverSaveBar.hidden = true;
    showTopToast("Cover photo saved successfully");
  });

  coverCancelBtn?.addEventListener("click", () => {
    coverDraftUrl = null;
    const defaultCover = new URL("../image/88.jpg", import.meta.url).href;
    const restore = initialCover || defaultCover;
    if (coverBanner) coverBanner.style.backgroundImage = `url('${restore}')`;
    if (coverSaveBar) coverSaveBar.hidden = true;
    if (coverFileInput) coverFileInput.value = "";
  });

  // ----- Health & Combo Logic -----
  initCombo(form.querySelector<HTMLElement>("[data-combo]")!, sexOptions, { readonly: true });
  const health = initHealthQuestions(form.querySelector<HTMLElement>("#pf-health")!);
  health.set(p.health);

  document.querySelector("#pf-resend")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      await resendVerification();
      say("Verification email sent. Check your inbox.", true);
      showTopToast("Verification email sent");
    } catch (err) {
      say(friendlyError(err));
      btn.disabled = false;
    }
  });

  const dob = initDatePicker(form.querySelector<HTMLElement>("[data-datepick]")!, {
    value: p.dob,
    onChange: (iso) => {
      ageInput.value = String(ageFromDob(iso) ?? "");
      say("");
    },
  });

  // ----- Profile Avatar Logic -----
  let draft: (Draft & { preview: string }) | null = null;
  const saveBar = document.querySelector<HTMLElement>("#pf-photo-save")!;
  const saveBtn = document.querySelector<HTMLButtonElement>("#pf-save-photo")!;
  const cancelBtn = document.querySelector<HTMLButtonElement>("#pf-cancel-photo")!;

  const paintAvatar = (): void => {
    const now = getSession();
    if (!now) return;
    avatar.innerHTML = draft ? `<img src="${draft.preview}" alt="Your new photo (not saved yet)" />` : avatarInner(now, 144);
    removeBtn.hidden = Boolean(draft) || (!now.photo && !hasPendingPhoto(now.uid));
    saveBar.hidden = !draft;
  };
  window.addEventListener("daktarly-photo", paintAvatar);

  const text = (name: string): string => (form.elements.namedItem(name) as HTMLInputElement).value.trim();

  const dropDraft = (): void => {
    if (draft) URL.revokeObjectURL(draft.preview);
    draft = null;
  };

  document.querySelector("#pf-upload")?.addEventListener("click", () => fileInput.click());
  document.querySelector("#pf-upload-btn")?.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    try {
      const croppedUrl = await openCropper({
        file,
        aspectRatio: 1,
        title: "Crop Profile Photo",
        shape: "circle",
      });
      if (!croppedUrl) return;
      const res = await fetch(croppedUrl);
      const blob = await res.blob();
      const croppedFile = new File([blob], "profile.jpg", { type: "image/jpeg" });
      const prepared = await prepareDraft(croppedFile);
      dropDraft();
      draft = { ...prepared, preview: URL.createObjectURL(prepared.blob) };
      paintAvatar();
      say("Not saved yet. Press “Save Profile Photo” to save it, or Cancel.");
    } catch (err) {
      say(err instanceof Error ? err.message : friendlyError(err));
    }
  });

  saveBtn.addEventListener("click", async () => {
    if (!draft || saveBtn.disabled) return;
    const chosen = draft;
    saveBtn.disabled = true;
    cancelBtn.disabled = true;
    say("Uploading your photo…", true);
    try {
      const result = await saveDraft(chosen);
      dropDraft();
      paintAvatar();
      say(result === "uploaded" ? "Photo saved." : "Photo saved on this device. It will upload as soon as you are back online.", true);
      showTopToast("Profile photo saved successfully");
    } catch (err) {
      say(err instanceof Error && !err.message.startsWith("Daktarly") && !(err as { code?: string }).code ? err.message : friendlyError(err));
    } finally {
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
    }
  });

  cancelBtn.addEventListener("click", () => {
    dropDraft();
    paintAvatar();
    say("");
  });

  removeBtn.addEventListener("click", async () => {
    try {
      await removePhoto();
      paintAvatar();
      say("Photo removed.", true);
      showTopToast("Profile photo removed");
    } catch (err) {
      say(friendlyError(err));
    }
  });

  // ----- Form Submit -----
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const firstName = text("firstName");
    if (!firstName) return say("Please enter your first name.");
    if (!text("sex")) return say("Please select your sex.");
    if (!dob.get()) return say("Please select your date of birth.");
    const missing = health.firstUnanswered();
    if (missing) return say(`Please answer: ${missing}`);

    const submitBtn = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    submitBtn.disabled = true;
    try {
      const saved = await updateProfile({
        firstName,
        lastName: text("lastName"),
        sex: text("sex"),
        dob: dob.get(),
        health: health.get(),
      });
      nameEl.textContent = displayName(saved);
      paintAvatar();
      say(draft ? "Saved. Your new photo is not saved yet: press “Save Profile Photo” beside it." : "Profile details saved successfully.", true);
      showTopToast("Profile details saved successfully");
    } catch (err) {
      say(friendlyError(err));
    } finally {
      submitBtn.disabled = false;
    }
  });

  return () => {
    window.removeEventListener("daktarly-photo", paintAvatar);
    dropDraft();
  };
};
