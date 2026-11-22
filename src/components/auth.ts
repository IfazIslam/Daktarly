import { icons } from "../icons";
import { hideScrollbarWhenIdle } from "../ui";
import { initCombo } from "./combo";
import {
  completeProfile,
  friendlyError,
  getPending,
  logout,
  passwordProblem,
  register,
  signIn,
  signInStaff,
  signInWithGoogle,
  signInWithGoogleRedirect,
  splitName,
} from "../auth";
import type { SignInResult } from "../auth";
import { ResetError, confirmPasswordReset, requestResetCode } from "../passwordReset";
import { ApplyError, staffClaim, staffStatus } from "../applications";
import { sexOptions } from "../health";
import { initDatePicker, renderDateField } from "./datepicker";
import { initHealthQuestions, renderHealthQuestions } from "./health";
import {
  maleDoctorSvg,
  femaleDoctorSvg,
  healthCompanionSvg,
  securityDoctorSvg,
  staffAdminSvg,
} from "./doctorCard";

// "complete" is the sign up form for someone who is already signed in (for example with Google) and
// only needs to give their details.
type View = "login" | "signup" | "forgot" | "complete" | "staff";

const googleIcon = `<svg class="g-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`;

const input = (label: string, name: string, type: string, auto: string, cls = ""): string => `
  <div class="field ${cls}">
    <label class="field-label" for="auth-${name}">${label}</label>
    <input id="auth-${name}" name="${name}" type="${type}" autocomplete="${auto}" />
  </div>`;

const select = (id: string, label: string, name: string, placeholder: string, cls = ""): string => `
  <div class="field combo combo--select ${cls}" data-combo="${id}">
    <label class="field-label" for="auth-${id}">${label}</label>
    <input id="auth-${id}" name="${name}" type="text" readonly placeholder="${placeholder}" role="combobox" aria-expanded="false" aria-controls="list-${id}" />
    <ul class="combo-list" id="list-${id}" role="listbox"></ul>
  </div>`;

const google = `
  <div class="auth-google-wrap" data-google-wrap>
    <button class="ulink ulink--ink google-btn" type="button" data-google>${googleIcon}<span>Continue with Google</span></button>
    <button class="auth-redirect-sublink" type="button" data-google-redirect title="If your browser blocks popups, sign in directly with full page redirect">Pop-up blocked? Use direct redirect &rarr;</button>
  </div>`;

const submit = (label: string): string =>
  `<button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text">${label}</span></span></button>`;

export const renderAuth = (): string => `
<div class="auth-layer" id="auth-layer" inert>
  <div class="auth-backdrop" data-close></div>
  <section class="auth-panel" id="auth-panel" role="dialog" aria-modal="true" aria-label="Log in or sign up">
    <button class="auth-close" type="button" aria-label="Close" data-close>${icons.close}</button>

    <div class="auth-modal-grid">
      <!-- Left: Art & Preview Column -->
      <aside class="auth-art-column" id="auth-art-column">
        <div class="auth-art-card is-active" data-art="login">
          <div class="aac-badge">Verified Healthcare</div>
          <div class="aac-illustration">${maleDoctorSvg}</div>
          <h3 class="aac-title">Welcome back to Daktarly</h3>
          <p class="aac-desc">Access live serial tokens, verified specialist bookings, and your consultation history.</p>
          <div class="aac-perks">
            <span class="aac-perk">Real-time queue tracking</span>
            <span class="aac-perk">BMDC verified doctors</span>
          </div>
        </div>

        <div class="auth-art-card" data-art="signup-1">
          <div class="aac-badge">Instant Registration</div>
          <div class="aac-illustration">${femaleDoctorSvg}</div>
          <h3 class="aac-title">Healthcare made effortless</h3>
          <p class="aac-desc">Reserve verified consultation slots across Dhaka's leading hospitals with zero clinic waiting.</p>
          <div class="aac-perks">
            <span class="aac-perk">Digital serial tokens</span>
            <span class="aac-perk">Instant mobile confirmation</span>
          </div>
        </div>

        <div class="auth-art-card" data-art="signup-2">
          <div class="aac-badge">Private &amp; Confidential</div>
          <div class="aac-illustration">${healthCompanionSvg}</div>
          <h3 class="aac-title">Personalized care triage</h3>
          <p class="aac-desc">Your health responses help our AI and physicians tailor the right care for your needs.</p>
          <div class="aac-perks">
            <span class="aac-perk">Encrypted profile data</span>
            <span class="aac-perk">Smarter doctor recommendations</span>
          </div>
        </div>

        <div class="auth-art-card" data-art="forgot">
          <div class="aac-badge">Account Security</div>
          <div class="aac-illustration">${securityDoctorSvg}</div>
          <h3 class="aac-title">Secure Password Reset</h3>
          <p class="aac-desc">Enter your registered email to receive an instant 6-digit one-time code to update your password.</p>
          <div class="aac-perks">
            <span class="aac-perk">10-minute secure code</span>
            <span class="aac-perk">Instant encrypted reset</span>
          </div>
        </div>

        <div class="auth-art-card" data-art="staff">
          <div class="aac-badge">Provider Portal</div>
          <div class="aac-illustration">${staffAdminSvg}</div>
          <h3 class="aac-title">Hospital &amp; Doctor Admin</h3>
          <p class="aac-desc">Manage live queues, chamber schedules, and patient intake from your unified staff dashboard.</p>
          <div class="aac-perks">
            <span class="aac-perk">Automated token queue</span>
            <span class="aac-perk">Multi-chamber management</span>
          </div>
        </div>
      </aside>

      <div class="auth-inner">

      <form class="auth-view" data-view="login" novalidate autocomplete="off">
        <h2 class="auth-title">Log in</h2>
        <div class="auth-grid auth-grid--stack">
          ${input("Email", "loginEmail", "email", "off")}
          ${input("Password", "password", "password", "new-password")}
        </div>
        <p class="auth-msg" role="alert"></p>
        <div class="auth-actions">
          <div class="auth-actions-main">
            ${submit("Log in")}
            <button class="link-btn" type="button" data-go="forgot">Forgot password?</button>
          </div>
          ${google}
        </div>
        <p class="auth-switch">New to Daktarly? <button class="link-btn" type="button" data-go="signup">Sign up</button></p>
        <p class="auth-switch">Doctor or hospital admin? <button class="link-btn" type="button" data-go="staff">Staff log in</button></p>
      </form>

      <form class="auth-view" data-view="staff" novalidate autocomplete="off">
        <h2 class="auth-title">Staff log in</h2>
        <p class="auth-hint auth-hint--wide" data-staff-note>Doctors and hospitals: enter the admin username from your approval email.</p>
        <div class="auth-grid auth-grid--stack">
          ${input("Username", "staffUser", "text", "off")}
          <div class="field" data-staff-pass hidden>
            <label class="field-label" for="auth-staffPass">Password</label>
            <input id="auth-staffPass" name="staffPass" type="password" autocomplete="current-password" />
          </div>
          <div class="field" data-staff-new hidden>
            <label class="field-label" for="auth-staffNew">Create a password</label>
            <input id="auth-staffNew" name="staffNew" type="password" autocomplete="new-password" />
          </div>
          <div class="field" data-staff-new hidden>
            <label class="field-label" for="auth-staffNew2">Repeat the password</label>
            <input id="auth-staffNew2" name="staffNew2" type="password" autocomplete="new-password" />
          </div>
        </div>
        <p class="auth-msg" role="alert"></p>
        <div class="auth-actions">
          <div class="auth-actions-main">
            ${submit("Continue")}
            <button class="link-btn" type="button" data-go="login">Patient log in</button>
          </div>
        </div>
      </form>

      <form class="auth-view" data-view="signup" novalidate>
        <p class="auth-step" data-step-label>Step 1 of 2</p>
        <h2 class="auth-title" data-title>Create your account</h2>

        <div data-step="1">
          <div class="auth-grid auth-grid--4">
            ${input("Full name", "fullName", "text", "name")}
            ${input("Email", "email", "email", "email", "acc-only")}
            ${input("Password", "newPassword", "password", "new-password", "acc-only")}
            ${renderDateField("dob", "Date of birth", "dob", "Select your date of birth")}
            ${select("sex", "Sex", "sex", "Select one")}
            <p class="auth-hint auth-span-2 acc-only">Your password needs at least 8 characters, with a letter and a number.</p>
          </div>
        </div>

        <div data-step="2" hidden>
          <p class="auth-hint auth-hint--wide">These questions help Daktarly recommend the right doctors and hospitals for you. Your answers are private: only you can see them, and you can change them any time in My profile.</p>
          ${renderHealthQuestions("su")}
        </div>

        <p class="auth-msg" role="alert"></p>
        <div class="auth-actions">
          <div class="auth-actions-main">
            <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text" data-submit-label>Continue</span></span></button>
            <button class="link-btn" type="button" data-back hidden>Back</button>
          </div>
          ${google}
        </div>
        <p class="auth-switch acc-only" data-switch>Already have an account? <button class="link-btn" type="button" data-go="login">Log in</button></p>
      </form>

      <form class="auth-view" data-view="forgot" novalidate>
        <p class="auth-step" data-forgot-step>Step 1 of 2</p>
        <h2 class="auth-title" data-forgot-title>Reset your password</h2>

        <div data-fstep="1">
          <div class="auth-grid auth-grid--stack">
            ${input("Email", "resetEmail", "email", "email")}
          </div>
          <p class="auth-hint auth-hint--wide">We will email you a 6-digit code. It works for 10 minutes.</p>
        </div>

        <div data-fstep="2" hidden>
          <p class="auth-hint auth-hint--wide" data-sent-note></p>
          <div class="auth-grid auth-grid--stack">
            ${input("6-digit code", "resetCode", "text", "one-time-code")}
            ${input("New password", "resetPassword", "password", "new-password")}
          </div>
          <p class="auth-hint auth-hint--wide">Your password needs at least 8 characters, with a letter and a number.</p>
        </div>

        <p class="auth-msg" role="alert"></p>
        <div class="auth-actions">
          <div class="auth-actions-main">
            <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text" data-forgot-submit>Send code</span></span></button>
            <button class="link-btn" type="button" data-resend hidden>Send a new code</button>
            <button class="link-btn" type="button" data-other-email hidden>Use a different email</button>
            <button class="link-btn" type="button" data-go="login">Back to log in</button>
          </div>
        </div>
      </form>

      </div>
    </div>
  </section>
</div>`;

let controller: { open: (view: View) => void } | null = null;

export const openAuth = (view: View = "login"): void => controller?.open(view);

export const initAuth = (): void => {
  const layer = document.querySelector<HTMLElement>("#auth-layer")!;
  const panel = document.querySelector<HTMLElement>("#auth-panel")!;
  hideScrollbarWhenIdle(layer);
  hideScrollbarWhenIdle(panel);
  const views = [...layer.querySelectorAll<HTMLFormElement>(".auth-view")];
  const loginForm = views.find((f) => f.dataset.view === "login")!;
  const signupForm = views.find((f) => f.dataset.view === "signup")!;
  const forgotForm = views.find((f) => f.dataset.view === "forgot")!;

  layer.querySelectorAll<HTMLElement>("[data-combo]").forEach((el) => {
    initCombo(el, sexOptions, { readonly: true });
  });
  const dob = initDatePicker(layer.querySelector<HTMLElement>("[data-datepick]")!);
  const health = initHealthQuestions(signupForm.querySelector<HTMLElement>('[data-step="2"]')!);

  const artCards = [...layer.querySelectorAll<HTMLElement>(".auth-art-card")];
  const setArt = (name: string): void => {
    artCards.forEach((c) => {
      c.classList.toggle("is-active", c.dataset.art === name);
    });
  };

  const message = (form: HTMLFormElement, text: string, ok = false): void => {
    const el = form.querySelector<HTMLElement>(".auth-msg")!;
    el.textContent = text;
    el.classList.toggle("is-ok", ok);
  };

  const value = (form: HTMLFormElement, name: string): string =>
    String(new FormData(form).get(name) ?? "").trim();

  // Disables the form's buttons while something is being sent to the server.
  const setBusy = (form: HTMLFormElement, on: boolean): void => {
    form.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = on));
    form.classList.toggle("is-busy", on);
  };

  // An error message goes away as soon as the person changes something.
  views.forEach((f) => {
    const clear = (): void => {
      const el = f.querySelector<HTMLElement>(".auth-msg")!;
      if (!el.classList.contains("is-ok")) el.textContent = "";
    };
    f.addEventListener("input", clear);
    f.addEventListener("change", clear);
  });

  // ----- Sign up: step 1 (account) and step 2 (health questions) -----

  let mode: "new" | "complete" = "new";
  let step: 1 | 2 = 1;

  const setStep = (n: 1 | 2): void => {
    step = n;
    signupForm.querySelector<HTMLElement>('[data-step="1"]')!.hidden = n !== 1;
    signupForm.querySelector<HTMLElement>('[data-step="2"]')!.hidden = n !== 2;
    signupForm.querySelector<HTMLElement>("[data-back]")!.hidden = n !== 2;
    signupForm.querySelector<HTMLElement>("[data-step-label]")!.textContent = `Step ${n} of 2`;
    signupForm.querySelector<HTMLElement>("[data-title]")!.textContent =
      n === 2 ? "About your health" : mode === "complete" ? "Finish setting up your account" : "Create your account";
    signupForm.querySelector<HTMLElement>("[data-submit-label]")!.textContent =
      n === 1 ? "Continue" : mode === "complete" ? "Finish" : "Create account";
    signupForm.querySelectorAll<HTMLElement>("[data-google], [data-google-redirect], [data-google-wrap]").forEach((el) => {
      el.hidden = n === 2 || mode === "complete";
    });
    signupForm.querySelector<HTMLElement>("[data-switch]")!.hidden = n === 2 || mode === "complete";
    // The health questions are long, so this step scrolls inside the panel.
    panel.classList.toggle("is-tall", n === 2);
    panel.scrollTop = 0;
    setArt(n === 2 ? "signup-2" : "signup-1");
    message(signupForm, "");
  };

  const setMode = (m: "new" | "complete"): void => {
    mode = m;
    signupForm.querySelectorAll<HTMLElement>(".acc-only").forEach((el) => (el.hidden = m === "complete"));
    setStep(1);
  };

  const resetSignup = (): void => {
    signupForm.reset();
    dob.set("");
    health.reset();
    setMode("new");
  };

  const show = (view: View): void => {
    const form = view === "complete" ? "signup" : view;
    if (form === "signup") {
      const pendingUser = getPending();
      if (view === "complete" && pendingUser) {
        // Start clean: nothing typed earlier should carry over into someone else's details.
        signupForm.reset();
        dob.set("");
        health.reset();
        setMode("complete");
        (signupForm.elements.namedItem("fullName") as HTMLInputElement).value = pendingUser.displayName;
      } else {
        setMode("new");
      }
    }
    if (form === "staff") {
      const staffForm = views.find((f) => f.dataset.view === "staff");
      if (staffForm) {
        staffForm.reset();
        const staffUser = staffForm.querySelector<HTMLInputElement>("#auth-staffUser");
        if (staffUser) staffUser.value = "";
      }
    }
    if (form === "login") setArt("login");
    else if (form === "signup") setArt(step === 2 ? "signup-2" : "signup-1");
    else if (form === "forgot") setArt("forgot");
    else if (form === "staff") setArt("staff");
    views.forEach((f) => {
      const active = f.dataset.view === form;
      f.classList.toggle("is-active", active);
      if (active) {
        message(f, "");
        f.style.animation = "none";
        void f.offsetWidth;
        f.style.animation = "";
        const firstInput = f.querySelector<HTMLInputElement>("input:not([readonly])");
        if (firstInput) {
          firstInput.focus({ preventScroll: true });
          const rect = firstInput.getBoundingClientRect();
          const x = rect.width ? rect.width / 2 : 160;
          const y = rect.height ? rect.height / 2 : 24;
          firstInput.style.setProperty("--fx", `${x}px`);
          firstInput.style.setProperty("--fy", `${y}px`);
          firstInput.style.setProperty("--sr-max", "1400px");
        }
      }
    });
  };

  const open = (view: View): void => {
    layer.inert = false;
    layer.classList.add("is-open");
    show(view);
  };

  const close = (): void => {
    if (!layer.classList.contains("is-open")) return;
    // Closing "Finish setting up" without finishing signs the person out again.
    if (mode === "complete" && getPending()) void logout();
    panel.classList.remove("is-settled"); // re-enable the crop so it can animate out
    requestAnimationFrame(() => {
      layer.classList.remove("is-open");
      layer.inert = true;
      (document.activeElement as HTMLElement | null)?.blur();
      panel.classList.remove("is-tall");
    });
  };

  // Once the crop-in finishes, drop the clipping so dropdown lists can extend past the panel.
  panel.addEventListener("transitionend", (e) => {
    if (e.propertyName === "clip-path" && layer.classList.contains("is-open")) panel.classList.add("is-settled");
  });

  controller = { open };

  // Called when sign in worked: either we are done, or the person still has to give their details.
  const afterSignIn = (result: SignInResult, form: HTMLFormElement): void => {
    if (result === "cancelled") return;
    if (result === "redirecting") {
      message(form, "Browser pop-up blocked. Redirecting you to Google sign in...");
      return;
    }
    if (result === "needs-profile") {
      message(form, "");
      show("complete");
      return;
    }
    form.reset();
    close();
  };

  layer.addEventListener("click", async (e) => {
    const target = e.target as Element;
    if (target.closest("[data-close]")) return close();
    const go = target.closest<HTMLElement>("[data-go]");
    if (go) show(go.dataset.go as View);
    if (target.closest("[data-back]")) setStep(1);

    if (target.closest("[data-google]")) {
      const form = target.closest<HTMLFormElement>(".auth-view")!;
      setBusy(form, true);
      try {
        afterSignIn(await signInWithGoogle(), form);
      } catch (err) {
        message(form, friendlyError(err));
      } finally {
        setBusy(form, false);
      }
    }

    if (target.closest("[data-google-redirect]")) {
      const form = target.closest<HTMLFormElement>(".auth-view")!;
      setBusy(form, true);
      message(form, "Redirecting to Google sign in...");
      try {
        await signInWithGoogleRedirect();
      } catch (err) {
        setBusy(form, false);
        message(form, friendlyError(err));
      }
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  // ----- Log in -----
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = value(loginForm, "loginEmail");
    const password = String(new FormData(loginForm).get("password") ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return message(loginForm, "Please enter a valid email address.");
    if (!password) return message(loginForm, "Please enter your password.");

    setBusy(loginForm, true);
    message(loginForm, "");
    try {
      afterSignIn(await signIn(email, password), loginForm);
    } catch (err) {
      message(loginForm, friendlyError(err));
    } finally {
      setBusy(loginForm, false);
    }
  });

  // ----- Staff log in: username first; the first time, the person creates a password -----
  const staffForm = views.find((f) => f.dataset.view === "staff")!;
  let staffStage: "username" | "password" | "create" = "username";

  const setStaffStage = (stage: "username" | "password" | "create"): void => {
    staffStage = stage;
    staffForm.querySelector<HTMLElement>("[data-staff-pass]")!.hidden = stage !== "password";
    staffForm.querySelectorAll<HTMLElement>("[data-staff-new]").forEach((el) => (el.hidden = stage !== "create"));
    (staffForm.elements.namedItem("staffUser") as HTMLInputElement).readOnly = stage !== "username";
    staffForm.querySelector<HTMLElement>("[data-staff-note]")!.textContent =
      stage === "create"
        ? "This is your first log in. Choose a password only you know (8 or more characters, with a letter and a number)."
        : stage === "password"
          ? "Enter your password."
          : "Doctors and hospitals: enter the admin username from your approval email.";
    staffForm.querySelector<HTMLElement>(".btn-text")!.textContent = stage === "username" ? "Continue" : stage === "create" ? "Create password and log in" : "Log in";
    message(staffForm, "");
  };
  staffForm.addEventListener("reset", () => queueMicrotask(() => setStaffStage("username")));

  staffForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = value(staffForm, "staffUser").toLowerCase();
    if (!username) return message(staffForm, "Please enter your admin username.");
    setBusy(staffForm, true);
    message(staffForm, "");
    try {
      if (staffStage === "username") {
        const state = await staffStatus(username);
        if (state === "unknown") return message(staffForm, "We could not find that username. Copy it exactly as it is in the email.");
        setStaffStage(state === "needs-password" ? "create" : "password");
        staffForm.querySelector<HTMLInputElement>(state === "needs-password" ? 'input[name="staffNew"]' : 'input[name="staffPass"]')?.focus({ preventScroll: true });
        return;
      }
      let password = String(new FormData(staffForm).get("staffPass") ?? "");
      if (staffStage === "create") {
        password = String(new FormData(staffForm).get("staffNew") ?? "");
        const again = String(new FormData(staffForm).get("staffNew2") ?? "");
        const weak = passwordProblem(password);
        if (weak) return message(staffForm, weak);
        if (password !== again) return message(staffForm, "The two passwords are not the same.");
        await staffClaim(username, password);
      } else if (!password) {
        return message(staffForm, "Please enter your password.");
      }
      await signInStaff(username, password);
      staffForm.reset();
      close();
      location.hash = "#/staff";
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? "";
      message(
        staffForm,
        err instanceof ApplyError
          ? err.message
          : code.startsWith("auth/invalid-") || code === "auth/wrong-password" || code === "auth/user-not-found"
            ? "Incorrect username or password."
            : friendlyError(err),
      );
    } finally {
      setBusy(staffForm, false);
    }
  });

  // ----- Sign up -----
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { firstName, lastName } = splitName(value(signupForm, "fullName"));

    if (step === 1) {
      if (!firstName) return message(signupForm, "Please enter your full name.");
      if (mode === "new") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value(signupForm, "email")))
          return message(signupForm, "Please enter a valid email address.");
        const weak = passwordProblem(String(new FormData(signupForm).get("newPassword") ?? ""));
        if (weak) return message(signupForm, weak);
      }
      if (!dob.get()) return message(signupForm, "Please select your date of birth.");
      if (!value(signupForm, "sex")) return message(signupForm, "Please select your sex.");
      return setStep(2);
    }

    const missing = health.firstUnanswered();
    if (missing) return message(signupForm, `Please answer: ${missing}`);

    const details = { firstName, lastName, dob: dob.get(), sex: value(signupForm, "sex"), health: health.get() };
    setBusy(signupForm, true);
    message(signupForm, "");
    try {
      if (mode === "complete") await completeProfile(details);
      else await register(value(signupForm, "email"), String(new FormData(signupForm).get("newPassword") ?? ""), details);
      resetSignup();
      close();
    } catch (err) {
      message(signupForm, friendlyError(err));
    } finally {
      setBusy(signupForm, false);
    }
  });

  // ----- Forgot password: email, then the 6-digit code and a new password -----
  let fstep: 1 | 2 = 1;
  let resetEmail = "";
  let cooldownTimer = 0;
  const resend = forgotForm.querySelector<HTMLButtonElement>("[data-resend]")!;
  const codeInput = forgotForm.elements.namedItem("resetCode") as HTMLInputElement;
  codeInput.inputMode = "numeric";
  codeInput.maxLength = 7; // 6 digits, and room for a space the person may type
  codeInput.placeholder = "123456";

  // "a***@gmail.com": shows where the code went without showing the whole address.
  const maskEmail = (email: string): string => {
    const [name, domain = ""] = email.split("@");
    return `${name.slice(0, 1)}***@${domain}`;
  };

  // The "send a new code" button waits a minute, like the server does.
  let cooldownLeft = 0;
  const showResend = (): void => {
    resend.disabled = cooldownLeft > 0;
    resend.textContent = cooldownLeft > 0 ? `Send a new code (${cooldownLeft}s)` : "Send a new code";
  };
  const startCooldown = (seconds: number): void => {
    window.clearInterval(cooldownTimer);
    cooldownLeft = seconds;
    showResend();
    cooldownTimer = window.setInterval(() => {
      cooldownLeft = Math.max(0, cooldownLeft - 1);
      showResend();
      if (cooldownLeft === 0) window.clearInterval(cooldownTimer);
    }, 1000);
  };

  const setForgotStep = (n: 1 | 2): void => {
    fstep = n;
    forgotForm.querySelector<HTMLElement>('[data-fstep="1"]')!.hidden = n !== 1;
    forgotForm.querySelector<HTMLElement>('[data-fstep="2"]')!.hidden = n !== 2;
    resend.hidden = n !== 2;
    forgotForm.querySelector<HTMLElement>("[data-other-email]")!.hidden = n !== 2;
    forgotForm.querySelector<HTMLElement>("[data-forgot-step]")!.textContent = `Step ${n} of 2`;
    forgotForm.querySelector<HTMLElement>("[data-forgot-title]")!.textContent = n === 1 ? "Reset your password" : "Enter your code";
    forgotForm.querySelector<HTMLElement>("[data-forgot-submit]")!.textContent = n === 1 ? "Send code" : "Reset password";
    if (n === 1) window.clearInterval(cooldownTimer);
    message(forgotForm, "");
  };

  const sendCode = async (): Promise<boolean> => {
    const submitBtn = forgotForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    const submitLabel = forgotForm.querySelector<HTMLElement>("[data-forgot-submit]");
    const originalText = submitLabel?.textContent || "Send code";
    if (submitBtn) submitBtn.classList.add("is-loading");
    if (submitLabel) submitLabel.innerHTML = `<span class="btn-spinner"></span> Sending code…`;
    setBusy(forgotForm, true);
    message(forgotForm, "");
    try {
      const { cooldown } = await requestResetCode(resetEmail);
      forgotForm.querySelector<HTMLElement>("[data-sent-note]")!.textContent =
        `If an account exists for ${maskEmail(resetEmail)}, we have sent it a 6-digit code. Check your inbox and your spam folder.`;
      setForgotStep(2);
      startCooldown(cooldown);
      return true;
    } catch (err) {
      message(forgotForm, err instanceof ResetError ? err.message : friendlyError(err));
      if (submitLabel) submitLabel.textContent = originalText;
      return false;
    } finally {
      if (submitBtn) submitBtn.classList.remove("is-loading");
      setBusy(forgotForm, false);
      showResend(); // setBusy turns every button back on: the new-code button keeps waiting
    }
  };

  forgotForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (fstep === 1) {
      const email = value(forgotForm, "resetEmail").toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return message(forgotForm, "Please enter a valid email address.");
      resetEmail = email;
      await sendCode();
      codeInput.focus({ preventScroll: true });
      return;
    }

    const code = value(forgotForm, "resetCode").replace(/\s+/g, "");
    const password = String(new FormData(forgotForm).get("resetPassword") ?? "");
    if (!/^\d{6}$/.test(code)) return message(forgotForm, "Please enter the 6-digit code from the email.");
    const weak = passwordProblem(password);
    if (weak) return message(forgotForm, weak);

    const submitBtn = forgotForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    const submitLabel = forgotForm.querySelector<HTMLElement>("[data-forgot-submit]");
    if (submitBtn) submitBtn.classList.add("is-loading");
    if (submitLabel) submitLabel.innerHTML = `<span class="btn-spinner"></span> Resetting…`;
    setBusy(forgotForm, true);
    try {
      await confirmPasswordReset(resetEmail, code, password);
      forgotForm.reset();
      setForgotStep(1);
      // Back to log in, with the email filled in and a short confirmation.
      show("login");
      (loginForm.elements.namedItem("loginEmail") as HTMLInputElement).value = resetEmail;
      message(loginForm, "Your password was changed. Log in with your new password.", true);
      loginForm.querySelector<HTMLInputElement>('input[name="password"]')?.focus({ preventScroll: true });
    } catch (err) {
      message(forgotForm, err instanceof ResetError ? err.message : friendlyError(err));
      if (submitLabel) submitLabel.textContent = "Reset password";
    } finally {
      if (submitBtn) submitBtn.classList.remove("is-loading");
      setBusy(forgotForm, false);
      showResend();
    }
  });

  resend.addEventListener("click", () => void sendCode());
  forgotForm.querySelector("[data-other-email]")!.addEventListener("click", () => {
    forgotForm.reset();
    setForgotStep(1);
  });
};
