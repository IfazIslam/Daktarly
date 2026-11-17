import { ageFromDob, displayName, friendlyError, getSession, resendVerification, updateProfile } from "../auth";
import { avatarInner, hasPendingPhoto, prepareDraft, removePhoto, saveDraft } from "../photos";
import type { Draft } from "../photos";
import { initCombo } from "../components/combo";
import { initDatePicker, renderDateField } from "../components/datepicker";
import { initHealthQuestions, renderHealthQuestions } from "../components/health";
import { sexOptions } from "../health";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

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
    : `<p class="profile-verify">Your email address is not verified yet. Check your inbox for the link, or <button class="link-btn" type="button" id="pf-resend">send it again</button>.</p>`;
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>My profile</h1>
    <p class="lead">Your details are private. Only you can see them.</p>
    ${verify}
  </header>

  <section class="svc svc--last">
    <div class="svc-row profile-row">
      <div class="profile-side">
        <div class="avatar avatar--lg" id="pf-avatar">${avatarInner(p, 144)}</div>
        <p class="profile-name" id="pf-name">${esc(displayName(p))}</p>
        <div class="profile-photo-actions">
          <button class="btn btn--ghost btn--plain" type="button" id="pf-upload"><span class="btn-inner"><span class="btn-text">Change photo</span></span></button>
          <button class="btn btn--ghost btn--plain" type="button" id="pf-remove"${p.photo ? "" : " hidden"}><span class="btn-inner"><span class="btn-text">Remove</span></span></button>
        </div>
        <div class="profile-photo-save" id="pf-photo-save" hidden>
          <button class="btn btn--solid btn--plain" type="button" id="pf-save-photo"><span class="btn-inner"><span class="btn-text">Save photo</span></span></button>
          <button class="link-btn" type="button" id="pf-cancel-photo">Cancel</button>
        </div>
        <input id="pf-file" type="file" accept="image/*" hidden />
      </div>

      <form class="profile-form" id="pf-form" novalidate>
        <div class="apply-grid">
          ${field("First name", "firstName", "text", p.firstName, "given-name")}
          ${field("Last name", "lastName", "text", p.lastName, "family-name")}
          ${field("Email", "email", "email", p.email, "email", "readonly")}
          <div class="field combo combo--select" data-combo="pf-sex">
            <label class="field-label" for="auth-pf-sex">Sex</label>
            <input id="auth-pf-sex" name="sex" type="text" readonly value="${esc(p.sex)}" placeholder="Select one" role="combobox" aria-expanded="false" aria-controls="list-pf-sex" />
            <ul class="combo-list" id="list-pf-sex" role="listbox"></ul>
          </div>
          ${renderDateField("pf-dob", "Date of birth", "dob", "Select your date of birth")}
          ${field("Age", "age", "text", String(ageFromDob(p.dob) ?? ""), "off", "readonly tabindex=\"-1\"")}
        </div>

        <div class="profile-health" id="pf-health">
          <h3 class="sub">Your health</h3>
          <p class="doc-note">Daktarly uses these answers to recommend doctors and hospitals for you. Keep them up to date.</p>
          ${renderHealthQuestions("pf")}
        </div>

        <p class="auth-msg" id="pf-msg" role="alert"></p>
        <div class="svc-actions">
          <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text">Save changes</span></span></button>
        </div>
      </form>
    </div>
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

  initCombo(form.querySelector<HTMLElement>("[data-combo]")!, sexOptions, { readonly: true });
  const health = initHealthQuestions(form.querySelector<HTMLElement>("#pf-health")!);
  health.set(p.health);

  document.querySelector("#pf-resend")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      await resendVerification();
      say("Verification email sent. Check your inbox.", true);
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

  // A picture that was chosen but not saved yet: only a preview, nothing has been uploaded.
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
  // The picture also changes when an upload that was waiting for a connection finishes.
  window.addEventListener("daktarly-photo", paintAvatar);

  const text = (name: string): string => (form.elements.namedItem(name) as HTMLInputElement).value.trim();

  const dropDraft = (): void => {
    if (draft) URL.revokeObjectURL(draft.preview);
    draft = null;
  };

  document.querySelector("#pf-upload")!.addEventListener("click", () => fileInput.click());

  // Choosing a picture only shows a preview. It is uploaded when "Save photo" is pressed.
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    try {
      const prepared = await prepareDraft(file);
      dropDraft();
      draft = { ...prepared, preview: URL.createObjectURL(prepared.blob) };
      paintAvatar();
      say("Not saved yet. Press “Save photo” to upload it, or Cancel.");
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
      const result = await saveDraft(chosen); // one upload, however many times this is pressed
      dropDraft();
      paintAvatar();
      say(result === "uploaded" ? "Photo saved." : "Photo saved on this device. It will upload as soon as you are back online.", true);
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
    } catch (err) {
      say(friendlyError(err));
    }
  });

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
      say(draft ? "Saved. Your new photo is not saved yet: press “Save photo” beside it." : "Saved.", true);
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
