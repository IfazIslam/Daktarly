import { icons } from "../icons";

let deferredPrompt: any = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.body.classList.add("can-install");
});

export const isStandalone = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as any).standalone === true;

export const isIOS = (): boolean =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;

export const isAndroid = (): boolean =>
  /android/i.test(navigator.userAgent);

export const renderInstallModal = (): string => `
<div class="install-sheet-layer" id="install-modal" aria-hidden="true" inert>
  <div class="install-sheet-backdrop" data-install-close></div>
  <div class="install-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="install-title">
    <div class="install-sheet-handle"></div>
    <button class="install-sheet-close" type="button" aria-label="Close" data-install-close>${icons.close}</button>

    <div class="install-sheet-content">
      <div class="install-app-badge">
        <div class="install-app-icon">
          <img src="/apple-touch-icon.png" alt="Daktarly logo" width="58" height="58" />
        </div>
        <div class="install-app-info">
          <h3 id="install-title">Daktarly</h3>
          <p class="install-app-sub">Healthcare Web App · Direct Access</p>
          <span class="install-badge-pill">Free Web App</span>
        </div>
      </div>

      <div class="install-features">
        <div class="install-feature-item">
          <span class="install-feature-icon">${icons.token}</span>
          <div>
            <strong>Instant Queue Access</strong>
            <span>Check live doctor token status directly from your home screen</span>
          </div>
        </div>
        <div class="install-feature-item">
          <span class="install-feature-icon">${icons.spark}</span>
          <div>
            <strong>AI Health Assistant</strong>
            <span>Quick advice and doctor matching at your fingertips</span>
          </div>
        </div>
        <div class="install-feature-item">
          <span class="install-feature-icon">${icons.shield}</span>
          <div>
            <strong>Zero Storage Used</strong>
            <span>Instant launch without App Store or Play Store downloads</span>
          </div>
        </div>
      </div>

      <div class="install-actions">
        <button class="btn btn--solid install-btn-primary" type="button" id="install-action-btn">
          <span class="btn-inner">
            <span class="btn-text">Add to Home Screen</span>
            <span class="btn-icon">${icons.install}</span>
          </span>
        </button>
        <button class="btn btn--ghost install-btn-share" type="button" id="share-action-btn">
          <span class="btn-inner">
            <span class="btn-text">Share Web App</span>
            <span class="btn-icon">${icons.share}</span>
          </span>
        </button>
      </div>

      <div class="install-instructions" id="install-instructions" hidden>
        <div class="install-guide-box">
          <h4 class="install-guide-title">How to install on iOS / Safari</h4>
          <ol class="install-steps">
            <li>
              <span class="step-num">1</span>
              <span>Tap the <strong>Share</strong> button in the bottom Safari toolbar.</span>
            </li>
            <li>
              <span class="step-num">2</span>
              <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
            </li>
            <li>
              <span class="step-num">3</span>
              <span>Tap <strong>Add</strong> in the top right to complete installation.</span>
            </li>
          </ol>
        </div>
      </div>

      <div class="install-toast" id="install-toast" role="status" aria-live="polite" hidden></div>
    </div>
  </div>
</div>`;

export const openInstallModal = (): void => {
  const modal = document.querySelector<HTMLElement>("#install-modal");
  if (!modal) return;
  modal.removeAttribute("inert");
  modal.setAttribute("aria-hidden", "false");
  modal.classList.add("is-open");
  document.body.classList.add("has-sheet-open");

  const guide = modal.querySelector<HTMLElement>("#install-instructions");
  const installBtn = modal.querySelector<HTMLButtonElement>("#install-action-btn");

  if (isStandalone()) {
    if (installBtn) {
      installBtn.innerHTML = `<span class="btn-inner"><span class="btn-text">Already Installed</span><span class="btn-icon">${icons.check}</span></span>`;
      installBtn.disabled = true;
    }
  } else if (isIOS()) {
    if (guide) guide.hidden = false;
    if (installBtn) {
      installBtn.innerHTML = `<span class="btn-inner"><span class="btn-text">Follow Steps Below</span><span class="btn-icon">${icons.apple}</span></span>`;
    }
  }
};

export const closeInstallModal = (): void => {
  const modal = document.querySelector<HTMLElement>("#install-modal");
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  modal.setAttribute("inert", "");
  document.body.classList.remove("has-sheet-open");
};

export const showInstallToast = (message: string): void => {
  const toast = document.querySelector<HTMLElement>("#install-toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add("is-visible");
  setTimeout(() => {
    toast.classList.remove("is-visible");
    setTimeout(() => {
      toast.hidden = true;
    }, 300);
  }, 3000);
};

export const initInstallModal = (): void => {
  const modal = document.querySelector<HTMLElement>("#install-modal");
  if (!modal) return;

  modal.querySelectorAll("[data-install-close]").forEach((el) => {
    el.addEventListener("click", () => closeInstallModal());
  });

  const installBtn = modal.querySelector<HTMLButtonElement>("#install-action-btn");
  installBtn?.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (outcome === "accepted") {
        closeInstallModal();
        showInstallToast("Daktarly installed successfully!");
      }
    } else if (isIOS()) {
      const guide = modal.querySelector<HTMLElement>("#install-instructions");
      if (guide) {
        guide.hidden = false;
        guide.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } else {
      const guide = modal.querySelector<HTMLElement>("#install-instructions");
      if (guide) {
        guide.hidden = false;
        guide.querySelector(".install-guide-title")!.textContent = "How to install on Chrome / Android";
        guide.querySelector(".install-steps")!.innerHTML = `
          <li><span class="step-num">1</span><span>Tap the <strong>three dots menu (⋮)</strong> at the top right of your browser.</span></li>
          <li><span class="step-num">2</span><span>Select <strong>Install App</strong> or <strong>Add to Home Screen</strong>.</span></li>
          <li><span class="step-num">3</span><span>Tap <strong>Install</strong> to add Daktarly to your phone.</span></li>
        `;
      }
    }
  });

  const shareBtn = modal.querySelector<HTMLButtonElement>("#share-action-btn");
  shareBtn?.addEventListener("click", async () => {
    const shareData = {
      title: "Daktarly",
      text: "Healthcare anytime, anywhere. Connect with doctors, book appointments, and live token tracking.",
      url: window.location.origin + window.location.pathname,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // User cancelled share
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareData.url);
        showInstallToast("Link copied to clipboard!");
      } catch {
        showInstallToast("Share URL: " + shareData.url);
      }
    }
  });

  // Global triggers for opening install modal
  document.addEventListener("click", (e) => {
    const trigger = (e.target as Element)?.closest<HTMLElement>("[data-open-install]");
    if (trigger) {
      e.preventDefault();
      openInstallModal();
    }
  });
};
