import { icons } from "../icons";

let toastTimer: number | null = null;

export const showTopToast = (message: string, duration = 3500): void => {
  let toast = document.querySelector<HTMLElement>("#app-top-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-top-toast";
    toast.className = "app-top-toast";
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <span class="att-icon">${icons.shield}</span>
    <span class="att-text">${message}</span>
  `;

  // Trigger animation
  requestAnimationFrame(() => {
    toast?.classList.add("is-visible");
  });

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast?.classList.remove("is-visible");
  }, duration);
};
