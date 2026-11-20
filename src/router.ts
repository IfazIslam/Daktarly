export interface Route {
  path: string;
  label: string;
  inNav: boolean;
  audience?: "in" | "out"; // shown in the menu only for signed-in patients ("in") or only for visitors ("out")
  soon?: boolean;
}

export const routes: Route[] = [
  { path: "home", label: "Home", inNav: true },
  { path: "services", label: "Services", inNav: true, audience: "out" },
  { path: "doctors", label: "Our Doctors", inNav: true },
  { path: "clinics", label: "Hospitals", inNav: true, audience: "in" },
  { path: "appointments", label: "Appointments", inNav: true, audience: "in" },
  { path: "about", label: "About", inNav: true, audience: "out" },
  { path: "community", label: "Community", inNav: true, audience: "out" },
  { path: "chat", label: "Chat", inNav: true },
  { path: "welcome", label: "Welcome", inNav: false },
  { path: "doctor", label: "Doctor", inNav: false },
  { path: "clinic", label: "Hospital", inNav: false },
  { path: "appointment", label: "Appointment", inNav: false },
  { path: "reschedule", label: "Reschedule", inNav: false },
  { path: "faq", label: "FAQ", inNav: false },
  { path: "privacy", label: "Privacy Notice", inNav: false },
  { path: "login", label: "Log in", inNav: false, soon: true },
  { path: "signup", label: "Sign up", inNav: false, soon: true },
  { path: "dashboard", label: "Dashboard", inNav: false },
  { path: "profile", label: "My profile", inNav: false },
  { path: "partners", label: "For Hospitals & Doctors", inNav: false },
  { path: "stafflogin", label: "Staff log in", inNav: false },
  { path: "review", label: "Review application", inNav: false },
  { path: "staff", label: "Staff panel", inNav: false },
  { path: "admin", label: "List of doctors", inNav: false },
  { path: "hotline", label: "Hotline", inNav: false },
];

// Hash format: #/page or #/page/section (a ?query part is ignored)
const parts = (): string[] => location.hash.replace(/^#\/?/, "").split("?")[0].split("/");

export const currentRoute = (): Route => {
  const key = parts()[0] || "home";
  return routes.find((r) => r.path === key) ?? routes[0];
};

export const currentSection = (): string => parts()[1] ?? "";

// Pages for signed-in users only.
export const memberPages = ["dashboard", "profile", "appointments", "appointment", "reschedule", "staff", "admin"];

// Pages that belong to patients only. Doctor and hospital admins are sent to their own panel instead.
export const patientPages = ["home", "dashboard", "profile", "appointments", "appointment", "reschedule", "doctors", "clinics", "doctor", "clinic", "chat"];

// Full-page views with only a Back button in the header instead of the logo and menu.
// Doctor and hospital pages are full-page views for signed-in patients; visitors keep the normal header.
const alwaysFocus = ["dashboard", "profile", "appointment", "reschedule", "staff", "review", "admin"];
const memberFocus = ["doctor", "clinic"];
export const isFocusPage = (path: string, signedIn: boolean): boolean =>
  alwaysFocus.includes(path) || (signedIn && memberFocus.includes(path));

// Pages whose address carries an id (#/doctor/<id>), so another id means another page.
export const idPages = ["doctor", "clinic", "appointment", "reschedule", "review", "staff"];

// Pages that look different when signed in, so they are drawn again when someone logs in or out.
export const authAwarePages = ["home", "doctors", "clinics", "doctor", "clinic", "review"];
