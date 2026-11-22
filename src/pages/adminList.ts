import { ApplyError, adminList, adminRemove } from "../applications";
import type { AdminClinic, AdminDoctor } from "../applications";
import { getSession } from "../auth";
import { avatar } from "../components/doctorCard";
import { photoImg } from "../cloudinary";
import { icons } from "../icons";

// #/admin: the Daktarly administrator's List of doctors. The server decides who may open it and who may remove
// anything; this page only shows what the server sends. Plain text and lines, no boxes.

const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const renderAdminList = (): string => `
<div class="wrap al-page-wrap">
  <header class="ap-hero-card al-hero-card">
    <div class="hero-badge">
      <span class="hero-badge-text">Administrator Directory</span>
    </div>
    <h1>List of Doctors &amp; Hospitals</h1>
    <p class="lead">Every doctor and hospital on Daktarly. Removing one deletes it from the database for good.</p>
  </header>
  <div id="al-root"><p class="adm-note">Loading…</p></div>
</div>`;

export const initAdminList = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#al-root")!;
  let alive = true;
  let doctors: AdminDoctor[] = [];
  let clinics: AdminClinic[] = [];
  let q = "";

  const note = (t: string): void => {
    root.innerHTML = `<p class="adm-note">${esc(t)}</p>`;
  };

  const row = (kind: "doctor" | "clinic", id: string, title: string, sub: string, photo = "", phone = ""): string => `
<li class="al-row">
  ${kind === "doctor" ? `<div class="al-pic">${photo ? photoImg(photo, { w: 96, h: 96, alt: `${esc(title)} profile photo` }) : avatar}</div>` : ""}
  <div class="al-text">
    <strong>${esc(title)}</strong>
    <span>${esc(sub) || "&nbsp;"}</span>
    ${phone ? `<span class="al-phone" style="display:inline-flex; align-items:center; gap:0.35rem; color:#1b5e34; font-weight:600; font-size:0.85rem; margin-top:0.25rem;"><span style="display:inline-flex; vertical-align:middle;">${icons.phone}</span> <a href="tel:${esc(phone)}" style="color:inherit; text-decoration:none;">${esc(phone)}</a></span>` : ""}
  </div>
  <div class="al-actions">${kind === "doctor" ? `<a class="nav-pill" href="#/doctor/${esc(id)}">Profile</a>` : ""}<button class="nav-pill" type="button" data-remove="${kind}:${esc(id)}">Remove</button></div>
</li>`;

  const paintLists = (): void => {
    const hit = (...parts: string[]): boolean => !q || parts.join(" ").toLowerCase().includes(q);
    const matchedDoctors = doctors.filter((x) => hit(x.name, x.specialty, x.hospital, x.area, x.phone ?? ""));
    const matchedClinics = clinics.filter((x) => hit(x.name, x.kind, x.area, x.phone ?? ""));
    const d = q ? matchedDoctors : matchedDoctors.slice(0, 10);
    const c = q ? matchedClinics : matchedClinics.slice(0, 10);
    root.querySelector("#al-lists")!.innerHTML = `
      <h2 class="al-title">Doctors <span>${q ? `${d.length} matching` : `${d.length} of ${doctors.length} shown`}</span></h2>
      ${d.length ? `<ul class="al-list">${d.map((x) => row("doctor", x.id, x.name, [x.specialty, x.hospital, x.area, x.reports ? `${x.reports} ${x.reports === 1 ? "report" : "reports"}` : ""].filter(Boolean).join(" · "), x.photo, x.phone)).join("")}</ul>` : `<p class="dr-empty">${q ? "No doctor matches your search." : "There are no doctors yet."}</p>`}
      <h2 class="al-title">Hospitals and clinics <span>${q ? `${c.length} matching` : `${c.length} of ${clinics.length} shown`}</span></h2>
      ${c.length ? `<ul class="al-list">${c.map((x) => row("clinic", x.id, x.name, [x.kind, x.area].filter(Boolean).join(" · "), "", x.phone)).join("")}</ul>` : `<p class="dr-empty">${q ? "No hospital matches your search." : "There are no hospitals yet."}</p>`}`;
  };

  const load = async (): Promise<void> => {
    if (!getSession()) return note("Please log in as a Daktarly administrator.");
    try {
      const r = await adminList();
      if (!alive) return;
      doctors = r.doctors.sort((a, b) => a.name.localeCompare(b.name, "en"));
      clinics = r.clinics.sort((a, b) => a.name.localeCompare(b.name, "en"));
      root.innerHTML = `
        <div class="field al-search"><label class="field-label" for="al-q">Search a doctor or hospital by name</label><input id="al-q" type="search" autocomplete="off" placeholder="Start typing a name" /></div>
        <p class="auth-msg" id="al-msg" role="alert"></p>
        <div id="al-lists"></div>`;
      paintLists();
    } catch (e) {
      if (alive) note(e instanceof ApplyError ? e.message : "Something went wrong. Please try again.");
    }
  };

  const onInput = (e: Event): void => {
    const t = e.target as HTMLInputElement;
    if (t.id !== "al-q") return;
    q = t.value.trim().toLowerCase();
    paintLists();
  };

  const onClick = async (e: Event): Promise<void> => {
    const btn = (e.target as Element).closest<HTMLButtonElement>("[data-remove]");
    if (!btn) return;
    const [kind, ...rest] = btn.dataset.remove!.split(":");
    const id = rest.join(":");
    const name = btn.closest(".al-row")?.querySelector("strong")?.textContent ?? "this entry";
    const extra = kind === "doctor" ? " Their admin login is removed too, so they cannot log in again." : "";
    if (!window.confirm(`Remove ${name} from Daktarly for good?${extra} This cannot be undone.`)) return;
    const msg = root.querySelector<HTMLElement>("#al-msg")!;
    msg.textContent = "";
    btn.disabled = true;
    try {
      await adminRemove(kind as "doctor" | "clinic", id);
      if (kind === "doctor") doctors = doctors.filter((x) => x.id !== id);
      else clinics = clinics.filter((x) => x.id !== id);
      try {
        localStorage.removeItem("daktarly.catalog.v1"); // so the public lists do not keep showing it
      } catch {
        /* storage unavailable */
      }
      paintLists();
    } catch (err) {
      msg.textContent = err instanceof ApplyError ? err.message : "It could not be removed. Please try again.";
      btn.disabled = false;
    }
  };

  root.addEventListener("input", onInput);
  root.addEventListener("click", (e) => void onClick(e));
  void load();
  return () => {
    alive = false;
  };
};
