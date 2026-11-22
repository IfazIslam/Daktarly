import { displayName, getSession, isStaff, logout } from "./auth";
import { doctorReports, isSuperAdmin } from "./applications";
import { avatarInner } from "./photos";
import { syncHeaderNav } from "./components/header";
import { updateActiveMobileNav } from "./components/mobileNav";

// Button hover: the fill starts from where the pointer enters and retracts toward where it leaves.
export const initButtonPointer = (): void => {
  const setPos = (e: MouseEvent): void => {
    const btn = (e.target as Element).closest<HTMLElement>(".btn, .opt, .qa-item");
    if (!btn) return;
    const related = e.relatedTarget as Node | null;
    if (related && btn.contains(related)) return;
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty("--x", `${e.clientX - rect.left}px`);
    btn.style.setProperty("--y", `${e.clientY - rect.top}px`);
  };
  document.addEventListener("mouseover", setPos);
  document.addEventListener("mouseout", setPos);
};

// My Account: opens on hover or click, closes on a second click, an outside click or Escape.
export const initAccountMenu = (): void => {
  const account = document.querySelector<HTMLElement>(".account")!;
  const openMenu = (): void => void addAdminLink(account.querySelector<HTMLElement>(".account-menu")!);
  account.addEventListener("mouseenter", openMenu);
  account.addEventListener("focusin", openMenu);
  const btn = account.querySelector<HTMLButtonElement>(".account-btn")!;

  const visible = (): boolean =>
    account.classList.contains("is-open") ||
    (account.matches(":hover") && !account.classList.contains("is-closed"));
  const sync = (): void => btn.setAttribute("aria-expanded", String(visible()));
  const reset = (): void => {
    account.classList.remove("is-open", "is-closed");
    sync();
  };

  btn.addEventListener("click", () => {
    if (visible()) {
      account.classList.remove("is-open");
      account.classList.add("is-closed");
    } else {
      account.classList.add("is-open");
      account.classList.remove("is-closed");
    }
    sync();
  });
  // Choosing an item closes the menu.
  account.querySelector(".account-menu")!.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("a, button")) return;
    account.classList.remove("is-open");
    account.classList.add("is-closed");
    sync();
  });
  account.addEventListener("mouseenter", sync);
  account.addEventListener("mouseleave", () => {
    account.classList.remove("is-closed");
    sync();
  });
  document.addEventListener("click", (e) => {
    if (!account.contains(e.target as Node)) reset();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") reset();
  });
};

// Scrollbar is only visible while the page or any scrollable container is scrolling.
export const initScrollbar = (): void => {
  let timer = 0;
  document.addEventListener(
    "scroll",
    (e) => {
      document.documentElement.classList.add("is-scrolling");
      const target = e.target as HTMLElement | null;
      if (target && target.classList && target !== (document as unknown)) {
        target.classList.add("is-scrolling");
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        document.documentElement.classList.remove("is-scrolling");
        if (target && target.classList) target.classList.remove("is-scrolling");
      }, 900);
    },
    { capture: true, passive: true },
  );
};

// The Daktarly administrator's extra menu entry. The server confirms who is the administrator; everyone else
// never gets the entry. Called whenever the menu is built and again when it is opened, so a slow or early check
// cannot leave it missing.
export const addAdminLink = async (menu: HTMLElement): Promise<void> => {
  const session = getSession();
  if (!session || isStaff(session) || menu.querySelector("[data-admin-link]")) return;
  if (!(await isSuperAdmin())) return;
  if (getSession()?.uid !== session.uid || menu.querySelector("[data-admin-link]")) return;
  const li = document.createElement("li");
  li.dataset.adminLink = "1";
  const a = document.createElement("a");
  a.href = "#/admin";
  a.textContent = "List of doctors";
  li.append(a);
  menu.insertBefore(li, menu.lastElementChild);
};

// Shows the account menu for the current state: Sign up / Log in, or the signed-in name and Log out.
export const syncAccountMenu = (): void => {
  const label =
    document.querySelector<HTMLElement>(".account-btn .account-label") ||
    document.querySelector<HTMLElement>(".account-btn span:not(.account-mobile-avatar):not(.account-desktop-icon):not(.account-desktop-chevron)");
  const menu = document.querySelector<HTMLElement>(".account-menu");
  if (!label || !menu) return;
  const session = getSession();
  const accountButton = document.querySelector<HTMLButtonElement>(".account-btn");
  const mobileAvatar = document.querySelector<HTMLElement>(".account-btn .account-mobile-avatar");

  accountButton?.classList.remove("has-doctor-reports");
  accountButton?.setAttribute("aria-label", "Profile");
  if (session?.role === "doctor_admin" && accountButton) {
    const reportUid = session.uid;
    void doctorReports().then((result) => {
      if (getSession()?.uid !== reportUid) return;
      const active = result.reports.some((report) => report.at > Date.now() - 86_400_000);
      accountButton.classList.toggle("has-doctor-reports", active);
      accountButton.setAttribute("aria-label", active ? "Profile: you have an active report. Open your Admin panel for details." : "Profile");
    }).catch(() => undefined);
  } else {
    accountButton?.removeAttribute("aria-label");
  }
  // Signed-in patients get the app menu (Hospitals, Appointments) instead of the introduction pages.
  document.body.classList.toggle("is-app", Boolean(session));
  document.body.classList.toggle("is-staff", isStaff(session));

  menu.innerHTML = "";
  if (session) {
    accountButton?.classList.add("has-avatar");
    if (mobileAvatar) {
      mobileAvatar.innerHTML = avatarInner(session, 76);
    }

    const who = document.createElement("li");
    who.className = "account-who";
    who.textContent = `Signed in as ${displayName(session)}`;
    menu.append(who);

    const isHospital = session.role === "hospital_admin" || Boolean(session.clinicId);
    const links: [string, string][] = isStaff(session)
      ? isHospital
        ? [["Dashboard", "#/staff/dashboard"], ["List of Doctors", "#/staff/doctors"], ["Find a Doctor", "#/staff/find"], ["Hospital Admin", "#/staff/admin"]]
        : [["Home", "#/staff"], ["Queue", "#/staff/queue"], ["Patient View", "#/staff/patient"], ["Admin panel", "#/staff/admin"], ["Dashboard", "#/staff/dashboard"]]
      : [
          ["My account", "#/profile"],
          ["My appointments", "#/appointments"],
          ["My dashboard", "#/dashboard"],
          ["Welcome page", "#/welcome"],
        ];
    for (const [text, href] of links) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = href;
      a.textContent = text;
      li.append(a);
      menu.append(li);
    }

    if (!isStaff(session)) void addAdminLink(menu);

    const item = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Log out";
    btn.addEventListener("click", () => void logout());
    item.append(btn);
    menu.append(item);
    label.textContent = session.firstName || displayName(session);
  } else {
    accountButton?.classList.remove("has-avatar");
    if (mobileAvatar) mobileAvatar.innerHTML = "";
    menu.innerHTML = '<li><a href="#/signup">Sign up</a></li><li><a href="#/login">Log in</a></li>';
    label.textContent = "My Account";
  }

  syncHeaderNav();
  updateActiveMobileNav();
};

// Scrollbar of a scrollable element is only visible while it scrolls.
// Refresh the doctor's profile indicator when they return to the app, so a newly submitted report is reflected
// without adding anything to the Home, Queue or Patient view navigation.
window.addEventListener("focus", syncAccountMenu);
window.addEventListener("daktarly-photo", syncAccountMenu);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncAccountMenu();
});

export const hideScrollbarWhenIdle = (el: HTMLElement): void => {
  let timer = 0;
  el.addEventListener(
    "scroll",
    () => {
      el.classList.add("is-scrolling");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove("is-scrolling"), 900);
    },
    { passive: true },
  );
};
