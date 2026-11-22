import { doc, getDoc } from "firebase/firestore";
import { displayName, getSession, isStaff } from "../auth";
import { db } from "../firebase";
import { ApplyError, doctorCoverSave, doctorInviteDecide, doctorInvites, doctorLeave, fetchCurrentPatient, saveDoctorProfile, setVisit, syncTreated } from "../applications";
import type { CurrentPatient, DoctorProfileForm, QueueRow, Visit } from "../applications";
import { formatDuration } from "../booking";
import { elapsedSince, serverNow } from "../clock";
import { UploadNetworkError, photoImg, prepareSquare, uploadImage } from "../cloudinary";
import { initCombo } from "../components/combo";
import { avatar } from "../components/doctorCard";
import { places, slotLabels } from "../doctorsData";
import { questions } from "../health";
import type { Health } from "../health";
import { initHospital, renderHospital } from "./hospitalAdmin";
import { initDoctorReports } from "../components/doctorReports";
import { dropHub, inOrder, isActive, keepLive, newHub } from "../staffLive";
import { openCropper } from "../components/cropper";
import { syncAccountMenu } from "../ui";
import { icons } from "../icons";
import { showTopToast } from "../components/toast";

// The home of an approved doctor or hospital admin.
// A doctor has three tabs, each a page of horizontal bars like the rest of the site:
//   #/staff          Home      the top five patients in the queue, and today's numbers
//   #/staff/queue    Queue     every patient today; only the first in line can be checked in or out
//   #/staff/patient  Patient   a short profile of the patient who is checked in now (and only that patient)
// and two pages opened from the profile menu (they have a Back button):
//   #/staff/admin       Admin panel   the public profile, fees and account
//   #/staff/dashboard   Dashboard     everything the doctor has done so far, live
// Until the profile is saved, a doctor is taken through four short steps (photo, details, where and when, review).

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOT_KEYS = ["morning", "afternoon", "evening"];
const STEPS = ["Photo", "About you", "Where and when", "Review"];
const CATALOG_KEY = "daktarly.catalog.v1"; // the doctors list kept in the browser (see catalog.ts)

interface Saved extends DoctorProfileForm {
  id: string;
  clinicId: string; // set while the doctor is listed under a hospital (they joined by invitation)
  rating: number;
  reviews: number;
}

let justPublished = false; // show a one-time message on Home right after the first save

// Kept while the doctor moves between tabs, so each tab opens at once instead of loading again.
let panel: { uid: string; profile: Saved | null; username: string } | null = null;
let patientShown: { id: string; patient: CurrentPatient } | null = null;

const getCachedDoctorPanel = (uid: string): { uid: string; profile: Saved | null; username: string } | null => {
  try {
    const raw = localStorage.getItem(`daktarly_cached_doctor_${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const setCachedDoctorPanel = (uid: string, data: { uid: string; profile: Saved | null; username: string }): void => {
  try {
    localStorage.setItem(`daktarly_cached_doctor_${uid}`, JSON.stringify(data));
  } catch {}
};
const today = newHub(); // today's bookings, live
const history = newHub(); // all bookings, live (the dashboard)

window.addEventListener("daktarly-auth", () => {
  if (getSession()) return;
  dropHub(today);
  dropHub(history);
  panel = null;
  patientShown = null;
});

export const renderStaff = (): string => {
  const s = getSession();
  if (!s || !isStaff(s)) return `<div class="wrap"><header class="doc-hero"><h1>Admin panel</h1><p class="lead">Please log in with your admin username.</p></header></div>`;
  if (s.role === "hospital_admin") {
    return renderHospital(displayName(s));
  }
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1 id="stf-title">Home</h1>
    <p class="lead" id="stf-lead">Welcome, ${esc(displayName(s))}.</p>
    <nav class="chips stf-nav" id="stf-nav" aria-label="Doctor panel" hidden style="display:none !important;"></nav>
  </header>
</div>
<div class="wrap">
  <div id="stf-root"><p class="dr-empty">Loading your panel…</p></div>
</div>`;
};

// ---------- Small helpers ----------

const field = (label: string, name: string, value: string | number, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><input id="stf-${name}" name="${name}" type="text" value="${esc(String(value))}" ${extra} /></div>`;

const area = (label: string, name: string, value: string, rows = 3, extra = ""): string =>
  `<div class="field"><label class="field-label" for="stf-${name}">${esc(label)}</label><textarea id="stf-${name}" name="${name}" rows="${rows}" ${extra}>${esc(value)}</textarea></div>`;

const checks = (name: string, items: { value: string; label: string }[], chosen: string[]): string =>
  `<div class="stf-checks">${items
    .map((i) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(i.value)}"${chosen.includes(i.value) ? " checked" : ""} /><span>${esc(i.label)}</span></label>`)
    .join("")}</div>`;

// One bar of the page: the heading on the left, the content on the right (the same layout as the other pages).
const bar = (title: string, note: string, body: string, attrs = "", last = false): string => `
<section class="svc${last ? " svc--last" : ""}" ${attrs}>
  <div class="svc-row">
    <div class="svc-head"><h2>${esc(title)}</h2>${note ? `<p class="doc-note">${note}</p>` : ""}</div>
    <div class="svc-body">${body}</div>
  </div>
</section>`;

const facts = (rows: [string, string][]): string => `<ul class="dd-facts">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><strong>${esc(v)}</strong></li>`).join("")}</ul>`;

const blank = (name: string): DoctorProfileForm => ({
  name,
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

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);

const fromDoc = (id: string, d: Record<string, unknown>): Saved => ({
  id,
  clinicId: str(d.clinicId),
  name: str(d.name),
  phone: str(d.phone),
  specialty: str(d.specialty),
  degrees: str(d.degrees),
  experience: num(d.experience),
  about: str(d.about),
  bio: str(d.bio),
  treats: strs(d.treats),
  hospital: str(d.hospital),
  area: str(d.area),
  fee: num(d.fee),
  feeFollowUp: num(d.feeFollowUp),
  followUpDays: num(d.followUpDays) || 15,
  days: nums(d.days),
  slots: strs(d.slots),
  capacity: num(d.capacity) || 20,
  photo: str(d.photo),
  cover: str(d.cover),
  rating: num(d.rating),
  reviews: num(d.reviews),
});

const dayList = (days: number[]): string => (days.length ? [...days].sort().map((d) => DAYS[d]?.slice(0, 3)).join(", ") : "-");
const slotList = (slots: string[]): string => (slots.length ? slots.map((s) => slotLabels[s] ?? s).join(", ") : "-");
const taka = (n: number): string => `৳${Math.round(n).toLocaleString("en")}`;

export const formatCompactFee = (n: number): string => {
  if (n >= 1_000_000_000) {
    const val = n / 1_000_000_000;
    const rounded = Number((Math.round(val * 10) / 10).toFixed(1));
    return `৳${rounded % 1 === 0 ? rounded.toFixed(0) : rounded}B`;
  }
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    const rounded = Number((Math.round(val * 10) / 10).toFixed(1));
    return `৳${rounded % 1 === 0 ? rounded.toFixed(0) : rounded}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    const rounded = Number((Math.round(val * 10) / 10).toFixed(1));
    return `৳${rounded % 1 === 0 ? rounded.toFixed(0) : rounded}K`;
  }
  return `৳${Math.round(n).toLocaleString("en")}`;
};

const todayISO = (): string => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

const clock = (since: number): string => {
  const t = elapsedSince(since);
  const h = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

const hhmm = (ms: number): string => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const stateText: Record<Visit, string> = {
  waiting: "Waiting",
  "checked-in": "With the doctor",
  done: "Seen",
  "no-show": "Did not come",
  rejected: "Rejected",
};

const typeText = (t: string): string => (t === "follow-up" ? "Follow-up visit" : t === "new" ? "New patient" : "");

// The label of an answer to one of the health questions.
const healthLabel = (id: keyof Health, key: string): string => questions.find((q) => q.id === id)?.options.find((o) => o.key === key)?.label ?? key;
const healthList = (id: keyof Health, keys: string[]): string => {
  const real = keys.filter((k) => k !== "none");
  return real.length ? real.map((k) => healthLabel(id, k)).join(", ") : "None";
};

// ---------- The page ----------

export const initStaff = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#stf-root");
  const session = getSession();
  if (session?.role === "hospital_admin") return initHospital();
  if (!root || !session || session.role !== "doctor_admin" || !db) return () => undefined;
  const store = db;
  const title = document.querySelector<HTMLElement>("#stf-title")!;
  const lead = document.querySelector<HTMLElement>("#stf-lead")!;
  const nav = document.querySelector<HTMLElement>("#stf-nav")!;
  const part = location.hash.split("?")[0].split("/")[2] ?? "";
  const view = ["queue", "patient", "admin", "dashboard"].includes(part) ? part : "home";
  let alive = true;
  const stops: (() => void)[] = []; // live listeners and timers, stopped when the page is left
  let stopReportPanel: (() => void) | null = null;

  const heading = (t: string, l: string): void => {
    title.textContent = t;
    lead.textContent = l;
  };

  const showNav = (): void => {
    nav.hidden = true;
    nav.style.display = "none";
  };

  // Reports never alter the doctor's working navigation. The profile indicator is managed in the account menu.

  // A warning or ban from Daktarly: the panel is replaced by a notice until the date passes. The server refuses the
  // doctor's other requests during that time too (see requireDoctor in api/_lib/admin.ts).
  void getDoc(doc(store, "staff", session.uid))
    .then((snap) => {
      const data = snap.data() ?? {};
      const until = (data.bannedUntil as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      if (!alive || until <= Date.now()) return;
      stops.forEach((stop) => stop());
      stops.length = 0;
      alive = false;
      nav.hidden = true;
      const date = new Date(until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      heading(str(data.banKind) === "warning" ? "Warning from Daktarly" : "Account suspended", `Your account is suspended until ${date}.`);
      root.innerHTML = bar(
        "Why this happened",
        "",
        `<p>${esc(str(data.banReason) || "Daktarly suspended your account after patients reported your conduct.")}</p>
         <p>You can use Daktarly again on <strong>${esc(date)}</strong>. Until then patients cannot see or book your page. Please read the reports in the red alert above and correct yourself.</p>`,
        "",
        true,
      );
    })
    .catch(() => undefined);

  // Timers on the page (time with the doctor) tick every second.
  const ticker = window.setInterval(() => {
    root.querySelectorAll<HTMLElement>("[data-since]").forEach((el) => (el.textContent = clock(Number(el.dataset.since))));
  }, 1000);
  stops.push(() => window.clearInterval(ticker));

  const load = async (): Promise<{ profile: Saved | null; username: string }> => {
    if (!panel) panel = getCachedDoctorPanel(session.uid);
    if (panel && panel.uid === session.uid && panel.profile) return panel;
    const got = await loadFresh();
    panel = { uid: session.uid, ...got };
    setCachedDoctorPanel(session.uid, panel);
    return got;
  };

  const loadFresh = async (): Promise<{ profile: Saved | null; username: string }> => {
    const staff = await getDoc(doc(store, "staff", session.uid));
    const data = staff.exists() ? staff.data() : {};
    const username = str(data.username);
    const doctorId = str(data.doctorId);
    if (!doctorId || data.profileDone !== true) return { profile: null, username };
    const snap = await getDoc(doc(store, "doctors", doctorId)).catch(() => null);
    const profile = snap?.exists() ? fromDoc(doctorId, { phone: str(snap.data().phone) || str(data.phone), ...snap.data() }) : null;
    if (profile?.photo && session) {
      session.photo = profile.photo;
      try {
        localStorage.setItem(`daktarly_doctor_photo_${session.uid}`, profile.photo);
      } catch {}
      syncAccountMenu();
    }
    if (profile?.cover) {
      setDoctorCover(doctorId, profile.cover);
    }
    const result = { profile, username };
    setCachedDoctorPanel(session.uid, { uid: session.uid, ...result });
    return result;
  };

  // ----- Today's queue: shared by Home, Queue and Patient view -----
  let rows: QueueRow[] = []; // today's bookings, in the order they will be seen
  let repaint: () => void = () => undefined;
  let busy = false;

  const listenToday = (doctorId: string): void => {
    const day = todayISO();
    keepLive(today, `${session.uid}|${doctorId}|${day}`, doctorId, day);
    rows = today.rows;
    const onRows = (list: QueueRow[]): void => {
      if (!alive || busy) return; // while a change is on its way, the screen already shows it
      rows = list;
      repaint();
    };
    today.subs.add(onRows);
    stops.push(() => today.subs.delete(onRows));
  };
  const nobody = (text: string): string => `<p class="dr-empty">${today.ready ? text : "Loading today's patients…"}</p>`;

  // A change shows at once on the screen, then the server confirms it (and only accepts the first in line).
  const apply = async (id: string, to: Visit): Promise<void> => {
    const before = rows;
    const now = serverNow();
    rows = rows.map((r) => {
      if (r.id !== id) return r;
      if (to === "checked-in") return { ...r, visit: to, checkedInAt: now, checkedOutAt: 0, durationSec: 0 };
      if (to === "done") return { ...r, visit: to, checkedOutAt: now, durationSec: r.checkedInAt ? Math.round((now - r.checkedInAt) / 1000) : 0 };
      if (to === "waiting") return { ...r, visit: to, checkedInAt: 0, checkedOutAt: 0, durationSec: 0, patientType: "", feeCharged: 0 };
      return { ...r, visit: to };
    });
    busy = true;
    today.rows = rows;
    repaint();
    try {
      const result = await setVisit(id, to);
      rows = rows.map((r) => (r.id === id && to === "checked-in" ? { ...r, patientType: result.patientType, feeCharged: result.feeCharged } : r));
    } catch (e) {
      rows = before;
      today.rows = rows;
      window.alert(e instanceof Error ? e.message : "Could not update this patient.");
    } finally {
      busy = false;
      today.rows = rows;
      repaint();
    }
  };

  root.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-visit]");
    if (!btn || busy) return;
    const to = btn.dataset.visit as Visit;
    if (to === "no-show" && !window.confirm("Mark this patient as not arrived?")) return;
    if (to === "rejected" && !window.confirm("Reject this patient? They will not be seen for this booking.")) return;
    void apply(btn.dataset.id!, to);
  });

  const sessionName = (s: string): string => slotLabels[s] ?? s;
  const waitingRow = (r: QueueRow, first = false): string => `
    <li class="dash-patient-item">
      <div class="dash-patient-header">
        <div class="dash-patient-main">
          <strong class="dash-patient-name">${esc(r.name)}</strong>
          <div class="dash-patient-tags">
            <span class="dash-badge dash-badge--token">Token #${r.token}</span>
            <span class="dash-badge dash-badge--status ${first ? "is-first" : ""}">${first ? "First in line" : stateText[r.visit]}</span>
            ${r.patientType ? `<span class="dash-badge dash-badge--type">${esc(typeText(r.patientType))}</span>` : ""}
          </div>
        </div>
        <div class="dash-meta">
          <span class="dash-meta-label">${r.visit === "checked-in" ? "In Room" : "Token"}</span>
          <span class="dash-token dash-token--fee">${r.visit === "checked-in" ? `<span data-since="${r.checkedInAt}">${clock(r.checkedInAt)}</span>` : `#${r.token}`}</span>
        </div>
      </div>
      <div class="dash-patient-footer">
        <span class="dash-patient-detail">${esc(sessionName(r.session))} Session</span>
      </div>
    </li>`;

  const counts = (): string => {
    const active = rows.filter(isActive);
    return `
      <div class="dash-stat-card"><dt>Booked today</dt><dd>${rows.length}</dd></div>
      <div class="dash-stat-card"><dt>Waiting</dt><dd>${active.filter((r) => r.visit === "waiting").length}</dd></div>
      <div class="dash-stat-card"><dt>With the doctor</dt><dd>${active.filter((r) => r.visit === "checked-in").length}</dd></div>
      <div class="dash-stat-card"><dt>Seen</dt><dd>${rows.filter((r) => r.visit === "done").length}</dd></div>`;
  };

  // ----- Invitations from hospitals: the doctor decides. Nothing changes until they approve. -----
  const showInvites = async (box: HTMLElement, message = ""): Promise<void> => {
    let got;
    try {
      got = await doctorInvites();
    } catch {
      return; // the invitations are an extra; the rest of the page works without them
    }
    if (!alive || !got.invites.length) {
      if (message) box.innerHTML = `<p class="auth-msg is-ok" role="status">${esc(message)}</p>`;
      return;
    }
    const row = (i: (typeof got.invites)[number]): string => `
      <li>
        <div><strong>${esc(i.clinicName)}</strong><span>${esc([i.kind, i.area].filter(Boolean).join(" · "))} would like to list you as one of its doctors.</span></div>
        <div class="al-actions"><button class="btn btn--solid btn--plain" type="button" data-accept="${esc(i.id)}"><span class="btn-inner"><span class="btn-text">Approve</span></span></button><button class="nav-pill" type="button" data-decline="${esc(i.id)}">Decline</button></div>
      </li>`;
    box.innerHTML = `${message ? `<p class="auth-msg is-ok" role="status">${esc(message)}</p>` : ""}${bar(
      "Hospital invitations",
      got.current ? `You are listed under ${esc(got.current.clinicName)} now. Approving another hospital moves you there.` : "A hospital would like to add you. Nothing changes until you approve.",
      `<ul class="dash-list">${got.invites.map(row).join("")}</ul><p class="auth-msg" id="stf-invite-msg" role="alert"></p>`,
    )}`;
    const answer = async (id: string, decision: "accept" | "decline", b: HTMLButtonElement): Promise<void> => {
      const name = got.invites.find((i) => i.id === id)?.clinicName ?? "the hospital";
      if (decision === "accept" && !window.confirm(`Approve ${name}? You will appear on its doctors page and your profile will show its name.`)) return;
      box.querySelectorAll<HTMLButtonElement>("button").forEach((x) => (x.disabled = true));
      try {
        await doctorInviteDecide(id, decision);
        try {
          localStorage.removeItem(CATALOG_KEY); // so the doctors lists show the change at once
        } catch {
          /* storage may be unavailable */
        }
        panel = null;
        if (alive) await showInvites(box, decision === "accept" ? `You are now listed under ${name}.` : "The invitation was declined.");
      } catch (e) {
        box.querySelectorAll<HTMLButtonElement>("button").forEach((x) => (x.disabled = false));
        b.disabled = false;
        const m = box.querySelector<HTMLElement>("#stf-invite-msg");
        if (m) m.textContent = e instanceof ApplyError ? e.message : "That did not work. Please try again.";
      }
    };
    box.querySelectorAll<HTMLButtonElement>("[data-accept]").forEach((b) => b.addEventListener("click", () => void answer(b.dataset.accept!, "accept", b)));
    box.querySelectorAll<HTMLButtonElement>("[data-decline]").forEach((b) => b.addEventListener("click", () => void answer(b.dataset.decline!, "decline", b)));
  };

  // ----- Home: the top five -----
  const showHome = (p: Saved): void => {
    heading("Home", `Welcome, ${displayName(session)}. The next patients in your queue.`);
    showNav();
    const banner = justPublished ? `<p class="auth-msg is-ok" role="status">Your profile is live. Patients can now find and book you.</p>` : "";
    justPublished = false;
    root.innerHTML = `${banner}<div id="stf-invites"></div><dl class="dash-stats" id="stf-counts"></dl><div id="stf-body"></div>`;
    void showInvites(root.querySelector<HTMLElement>("#stf-invites")!);
    repaint = (): void => {
      root.querySelector("#stf-counts")!.innerHTML = counts();
      const top = rows.filter(isActive).slice(0, 5);
      root.querySelector("#stf-body")!.innerHTML = `
        <section class="profile-card-block" style="margin-top:1.5rem;">
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Live Queue</p>
            <h2>Top Queue</h2>
            <p class="doc-note">The next five patients, in the order they will be seen.</p>
          </div>
          ${
            top.length
              ? `<ul class="dash-list">${top.map((r, i) => waitingRow(r, i === 0)).join("")}</ul>`
              : nobody(rows.length ? "Everyone booked for today has been dealt with." : "No patients have booked for today yet.")
          }
          <div class="svc-actions" style="margin-top:1.75rem; justify-content:flex-start;">
            <a class="btn btn--solid btn--plain" href="#/staff/queue">
              <span class="btn-inner"><span class="btn-text">Open Full Queue &rarr;</span></span>
            </a>
          </div>
        </section>`;
    };
    listenToday(p.id);
    repaint();
  };

  // ----- Queue: everyone today, only the first in line can be changed -----
  const showQueue = (p: Saved): void => {
    heading("Queue", "Every patient booked for today. Only the first in line can be updated.");
    showNav();
    root.innerHTML = `<dl class="dash-stats" id="stf-counts"></dl><div id="stf-body"></div>`;
    repaint = (): void => {
      root.querySelector("#stf-counts")!.innerHTML = counts();
      const active = rows.filter(isActive);
      const first = active[0];
      const next = active.slice(1);
      const finished = rows.filter((r) => !isActive(r));

      const firstCard = !first
        ? `
        <section class="profile-card-block" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1rem;">
            <p class="tag">Consultation Queue</p>
            <h2>First in Line</h2>
          </div>
          ${nobody(rows.length ? "Everyone booked for today has been dealt with." : "No patients have booked for today yet.")}
        </section>`
        : `
        <section class="profile-card-block" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <p class="tag">${first.visit === "checked-in" ? "With Doctor In Room" : "First In Line · Up Now"}</p>
            <h2>Token #${first.token} · ${esc(first.name)}</h2>
            <p class="doc-note">The patient who is up now. The next one unlocks when this one is finished.</p>
          </div>
          <div class="stf-first">
            <h3 style="margin-bottom:0.65rem;">Token ${first.token} · ${esc(first.name)}</h3>
            <p class="stf-meta" style="margin-bottom:1rem;">${esc(sessionName(first.session))} · ${
              first.visit === "checked-in" ? `With the doctor since ${hhmm(first.checkedInAt)}` : "Waiting to be checked in"
            }</p>
            ${
              first.visit === "checked-in"
                ? `<p class="stf-clock" data-since="${first.checkedInAt}">${clock(first.checkedInAt)}</p>
                   <p class="stf-meta" style="margin:0.75rem 0 1.25rem;">${[typeText(first.patientType), first.feeCharged ? `fee ${taka(first.feeCharged)}` : ""].filter(Boolean).join(" · ")}</p>
                   <div class="stf-acts">
                     <button class="btn btn--solid btn--plain" type="button" data-id="${esc(first.id)}" data-visit="done"><span class="btn-inner"><span class="btn-text">Check out · Seen</span></span></button>
                     <button class="link-btn" type="button" data-id="${esc(first.id)}" data-visit="waiting">Back to waiting</button>
                   </div>`
                : `<div class="stf-acts">
                     <button class="btn btn--solid btn--plain" type="button" data-id="${esc(first.id)}" data-visit="checked-in"><span class="btn-inner"><span class="btn-text">Check in · With doctor</span></span></button>
                     <button class="link-btn" type="button" data-id="${esc(first.id)}" data-visit="no-show">Not arrived</button>
                     <button class="link-btn" type="button" data-id="${esc(first.id)}" data-visit="rejected">Reject</button>
                   </div>`
            }
          </div>
        </section>`;

      const doneRow = (r: QueueRow): string => `
        <li class="dash-patient-item">
          <div class="dash-patient-header">
            <div class="dash-patient-main">
              <strong class="dash-patient-name">${esc(r.name)}</strong>
              <div class="dash-patient-tags">
                <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                ${r.visit === "done" && typeText(r.patientType) ? `<span class="dash-badge dash-badge--type">${esc(typeText(r.patientType))}</span>` : ""}
                <span class="dash-badge dash-badge--status ${r.visit === "done" ? "is-done" : r.visit === "no-show" ? "is-noshow" : ""}">${stateText[r.visit]}${r.visit === "done" ? ` · ${formatDuration(r.durationSec)}` : ""}</span>
              </div>
            </div>
            <div class="dash-meta">
              <span class="dash-meta-label">Fee Charged</span>
              <span class="dash-token dash-token--fee">${r.visit === "done" ? taka(r.feeCharged) : "-"}</span>
            </div>
          </div>
          <div class="dash-patient-footer">
            <span class="dash-patient-detail">${esc(sessionName(r.session))} Slot</span>
          </div>
        </li>`;

      const nextCard = next.length
        ? `
        <section class="profile-card-block" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <p class="tag">Upcoming Queue</p>
            <h2>Next in the Queue (${next.length})</h2>
            <p class="doc-note">Waiting for their turn. They will be called in this order when the current patient finishes.</p>
          </div>
          <ul class="dash-list">${next.map((r) => waitingRow(r)).join("")}</ul>
        </section>`
        : `
        <section class="profile-card-block" style="margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1rem;">
            <p class="tag">Upcoming Queue</p>
            <h2>Next in the Queue</h2>
          </div>
          <p class="dr-empty">Nobody else is waiting in queue.</p>
        </section>`;

      const finishedCard = finished.length
        ? `
        <section class="profile-card-block">
          <div class="pcb-head" style="margin-bottom:1.25rem;">
            <p class="tag">Completed Today</p>
            <h2>Finished Today (${finished.length})</h2>
            <p class="doc-note">${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
          </div>
          <ul class="dash-list">${finished.map(doneRow).join("")}</ul>
        </section>`
        : `
        <section class="profile-card-block">
          <div class="pcb-head" style="margin-bottom:1rem;">
            <p class="tag">Completed Today</p>
            <h2>Finished Today</h2>
          </div>
          <p class="dr-empty">Nobody has been seen yet today.</p>
        </section>`;

      root.querySelector("#stf-body")!.innerHTML = `${firstCard}${nextCard}${finishedCard}`;
    };
    listenToday(p.id);
    repaint();
  };

  // ----- Patient view: only the patient who is checked in -----
  let shownId = "";
  const showPatient = (p: Saved): void => {
    heading("Patient view", "A short profile of the patient who is checked in now.");
    showNav();
    root.innerHTML = `<div id="stf-body"></div>`;
    const body = root.querySelector<HTMLElement>("#stf-body")!;

    const empty = (): void => {
      shownId = "";
      body.innerHTML = `
        <section class="profile-card-block" style="margin-top:1.5rem; text-align:center; padding:3.5rem 1.75rem;">
          <div class="pcb-head" style="margin-bottom:1rem; text-align:center;">
            <p class="tag">Consultation Room</p>
            <h2>Patient in the Room</h2>
          </div>
          <p class="dr-empty" style="max-width:34rem; margin:0 auto 1.75rem; line-height:1.65;">
            No patient is checked in right now. When the next patient in line is checked in from the Queue, their medical summary, allergies, and history appear here.
          </p>
          <div class="svc-actions" style="justify-content:center;">
            <a class="btn btn--solid btn--plain" href="#/staff/queue">
              <span class="btn-inner"><span class="btn-text">Go to Live Queue &rarr;</span></span>
            </a>
          </div>
        </section>`;
    };

    const paint = (c: CurrentPatient): void => {
      const h = c.health;
      const pic = c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" />` : avatar;
      body.innerHTML = `
        <section class="profile-card-block" style="margin-top:1.5rem; margin-bottom:2rem;">
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Active Consultation</p>
            <h2>Patient in the Room · Token #${c.token}</h2>
            <p class="doc-note">Private consultation room summary. Displays vital details for the patient currently being attended.</p>
          </div>
          <div class="stf-me" style="display:flex; gap:1.75rem; align-items:flex-start; flex-wrap:wrap; margin-bottom:1.75rem;">
            <div class="avatar avatar--lg" style="width:96px; height:96px; border-radius:50%; overflow:hidden; border:2px solid rgba(63,90,75,0.2); flex-shrink:0;">
              ${pic}
            </div>
            <div style="flex:1; min-width:260px;">
              ${facts([
                ["Name", c.name],
                ["Token", `#${c.token}`],
                ["Age", c.age === null ? "-" : `${c.age} years`],
                ["Sex", c.sex || "-"],
                ["Visit Type", typeText(c.patientType) || "-"],
                ["Fee", c.feeCharged ? taka(c.feeCharged) : "-"],
              ])}
            </div>
          </div>
          <div style="padding:1.25rem 1.5rem; background:rgba(63,90,75,0.06); border-radius:18px; border:1px solid rgba(63,90,75,0.14); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1rem;">
            <div>
              <p class="stf-clock" data-since="${c.checkedInAt}" style="margin:0; font-size:2.4rem; font-weight:750; color:var(--accent-deep, #273b30); line-height:1;">
                ${clock(c.checkedInAt)}
              </p>
              <p class="stf-meta" style="margin:0.35rem 0 0; font-size:0.86rem; color:rgba(33,42,38,0.7);">
                Time in consultation room (checked in at ${hhmm(c.checkedInAt)})
              </p>
            </div>
            <a class="btn btn--solid btn--plain" href="#/staff/queue">
              <span class="btn-inner"><span class="btn-text">Manage in Queue &rarr;</span></span>
            </a>
          </div>
        </section>

        <section class="profile-card-block">
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Clinical Summary</p>
            <h2>Health Profile &amp; Medical History</h2>
            <p class="doc-note">Information shared by the patient in their Daktarly health profile.</p>
          </div>
          ${facts([
            ["Allergies", healthList("allergies", h.allergies)],
            ["Smoking or Tobacco", h.tobacco ? healthLabel("tobacco", h.tobacco) : "Not answered"],
            ["Long-term Conditions", healthList("conditions", h.conditions)],
            ["Usually Gets Sick With", healthList("problems", h.problems)],
            ["Illness Frequency", h.frequency ? healthLabel("frequency", h.frequency) : "Not answered"],
            ["Current Medicines", h.medicines || "None reported"],
          ])}
        </section>`;
    };

    repaint = (): void => {
      const now = rows.find((r) => r.visit === "checked-in");
      if (!now) return empty();
      if (now.id === shownId) return; // already on screen; the timer keeps itself going
      shownId = now.id;
      if (patientShown?.id === now.id) return paint(patientShown.patient); // seen before: no waiting
      body.innerHTML = `
        <section class="profile-card-block" style="margin-top:1.5rem; text-align:center; padding:3rem;">
          <p class="dr-empty">Loading the patient's profile…</p>
        </section>`;
      void fetchCurrentPatient()
        .then((c) => {
          if (!alive || shownId !== now.id) return;
          if (c) {
            patientShown = { id: now.id, patient: c };
            paint(c);
          } else empty();
        })
        .catch(() => {
          if (alive) {
            body.innerHTML = `
              <section class="profile-card-block" style="margin-top:1.5rem;">
                <p class="auth-msg" role="alert">Could not load the patient's profile. Please try again.</p>
              </section>`;
          }
          shownId = "";
        });
    };
    listenToday(p.id);
    repaint();
  };

  // ----- Dashboard: everything so far, live -----
  const showDashboard = (p: Saved): void => {
    heading("Dashboard", "Everything so far. It updates by itself.");
    nav.hidden = true;

    // Render dashboard container shell once so typing in search is NEVER disrupted by polling/live updates
    root.innerHTML = `
      <dl class="dash-stats" id="stf-dash-stats">
        <p class="dr-empty" style="grid-column:1/-1;">Loading dashboard statistics…</p>
      </dl>

      <!-- Visited Patient Identity Verification Search Section -->
      <section class="profile-card-block dash-verify-section" style="margin-bottom:2rem;">
        <div class="pcb-head" style="margin-bottom:1.25rem;">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
            <div>
              <p class="tag">Verification</p>
              <h2>Verify Visited Patients</h2>
              <p class="doc-note">Search visited patient records and verify completed visits.</p>
            </div>
            <span id="dash-verify-count" class="dash-badge dash-badge--token" style="font-size:0.8rem; padding:0.35rem 0.85rem;">
              0 Verified on File
            </span>
          </div>
        </div>

        <!-- Themed Search Bar -->
        <div class="dash-verify-search-wrap">
          <div class="dash-verify-search-box">
            <span class="dash-verify-icon">${icons.search}</span>
            <input
              type="text"
              id="dash-verify-search-input"
              class="dash-verify-input"
              placeholder="Search by name, token, or date…"
              autocomplete="off"
              spellcheck="false"
              aria-label="Search visited patients"
            />
            <button type="button" id="dash-verify-clear-btn" class="dash-verify-clear-btn" aria-label="Clear search" style="display:none;">
              ${icons.close}
            </button>
          </div>
        </div>

        <!-- Visited Patients Results Container -->
        <div id="dash-verify-results" class="dash-verify-results-container" style="margin-top:1.25rem;"></div>
      </section>

      <section class="profile-card-block" id="stf-dash-metrics" style="margin-bottom:2rem;"></section>
      <section class="profile-card-block" id="stf-dash-days" style="margin-bottom:2rem;"></section>
      <section class="profile-card-block" id="stf-dash-patients"></section>
    `;

    const statsEl = root.querySelector<HTMLElement>("#stf-dash-stats");
    const countBadge = root.querySelector<HTMLElement>("#dash-verify-count");
    const searchInput = root.querySelector<HTMLInputElement>("#dash-verify-search-input");
    const clearBtn = root.querySelector<HTMLButtonElement>("#dash-verify-clear-btn");
    const resultsContainer = root.querySelector<HTMLElement>("#dash-verify-results");
    const metricsSection = root.querySelector<HTMLElement>("#stf-dash-metrics");
    const daysSection = root.querySelector<HTMLElement>("#stf-dash-days");
    const patientsSection = root.querySelector<HTMLElement>("#stf-dash-patients");

    const DEFAULT_SEARCH_PLACEHOLDER = "Search by name, token, or date…";
    let currentVisitedPatients: QueueRow[] = [];

    const dayLabel = (d: string): string => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

    const renderExpandedPatientCard = (r: QueueRow): string => {
      const inTime = r.checkedInAt ? hhmm(r.checkedInAt) : "-";
      const outTime = r.checkedOutAt ? hhmm(r.checkedOutAt) : "-";
      const pType = typeText(r.patientType) || "Standard Consultation";
      const isFollowUp = r.patientType === "follow-up";

      return `
        <div class="dash-expanded-patient-card">
          <div class="depc-header">
            <div class="depc-title-group">
              <div class="depc-badge-row">
                <span class="dash-badge dash-badge--verified">${icons.check} Visited Patient</span>
                <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                <span class="dash-badge dash-badge--type ${isFollowUp ? "is-followup" : ""}">${esc(pType)}</span>
              </div>
              <h3 class="depc-name">${esc(r.name)}</h3>
            </div>
            <div class="depc-fee-group">
              <span class="dash-meta-label">Consultation Fee</span>
              <span class="dash-token dash-token--fee">${taka(r.feeCharged)}</span>
            </div>
          </div>

          <!-- Expanded Clinical & Visit Details Grid -->
          <div class="depc-details-grid">
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.calendar}</span> Visit Date</span>
              <strong class="depc-value">${esc(dayLabel(r.date))}</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.clock}</span> Chamber Slot</span>
              <strong class="depc-value">${esc(sessionName(r.session))} Slot</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.clock}</span> Duration</span>
              <strong class="depc-value">${r.durationSec ? formatDuration(r.durationSec) : "Completed"}</strong>
            </div>
            <div class="depc-fact">
              <span class="depc-label"><span class="depc-icon-inline">${icons.check}</span> Timing Recorded</span>
              <strong class="depc-value">${inTime !== "-" ? `In: ${inTime}` : ""} ${outTime !== "-" ? `· Out: ${outTime}` : ""}</strong>
            </div>
          </div>

          <!-- Verified Notice Banner -->
          <div class="depc-stamp">
            <span class="depc-stamp-icon">${icons.shield}</span>
            <span><strong>Verified Record:</strong> Completed consultation with Dr. ${esc(displayName(session))} on ${esc(dayLabel(r.date))}.</span>
          </div>
        </div>`;
    };

    const updateSearch = (): void => {
      if (!resultsContainer) return;
      const q = (searchInput?.value || "").trim().toLowerCase();
      if (clearBtn) clearBtn.style.display = q ? "inline-flex" : "none";

      if (!q) {
        if (currentVisitedPatients.length === 0) {
          resultsContainer.innerHTML = `
            <div class="dash-verify-empty-box" style="text-align:center; padding:2rem 1.25rem; background:rgba(63,90,75,0.03); border:1px dashed rgba(63,90,75,0.18); border-radius:16px;">
              <p style="margin:0 0 0.4rem; font-size:0.96rem; font-weight:750; color:var(--ink, #212a26);">No Completed Consultations Yet</p>
              <p style="margin:0; font-size:0.85rem; color:rgba(33,42,38,0.65);">Completed patient records will appear here for identity and history verification.</p>
            </div>`;
        } else {
          const total = currentVisitedPatients.length;
          const isScrollDesktop = total > 10;
          const isScrollMobile = total > 5;
          resultsContainer.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem; flex-wrap:wrap; gap:0.5rem;">
              <span style="font-size:0.8rem; font-weight:750; color:var(--accent-deep, #273b30); text-transform:uppercase; letter-spacing:0.04em;">Recent Visited Patients (${total})</span>
              <span style="font-size:0.78rem; color:rgba(33,42,38,0.6);">${total > 10 ? "Scroll to view all · Type above to filter" : "Type above to filter"}</span>
            </div>
            <div class="dash-expanded-list ${isScrollDesktop ? "is-scrollable-desktop" : ""} ${isScrollMobile ? "is-scrollable-mobile" : ""}">
              ${currentVisitedPatients.map(renderExpandedPatientCard).join("")}
            </div>`;
        }
        return;
      }

      const matches = currentVisitedPatients.filter((r) => {
        const name = r.name.toLowerCase();
        const tokenStr = String(r.token);
        const dateStr = r.date.toLowerCase();
        const dLabel = dayLabel(r.date).toLowerCase();
        const sessionStr = sessionName(r.session).toLowerCase();
        const pType = (typeText(r.patientType) || "").toLowerCase();
        return (
          name.includes(q) ||
          tokenStr === q ||
          tokenStr.includes(q) ||
          dateStr.includes(q) ||
          dLabel.includes(q) ||
          sessionStr.includes(q) ||
          pType.includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      });

      if (matches.length === 0) {
        resultsContainer.innerHTML = `
          <div class="dash-verify-empty-box" style="text-align:center; padding:2rem 1.25rem; background:rgba(63,90,75,0.03); border:1px dashed rgba(63,90,75,0.18); border-radius:16px;">
            <p style="margin:0 0 0.4rem; font-size:0.98rem; font-weight:750; color:var(--ink, #212a26);">No Visited Patient Matches "${esc(searchInput?.value || "")}"</p>
            <p style="margin:0; font-size:0.84rem; color:rgba(33,42,38,0.65); max-width:24rem; margin:auto; line-height:1.4;">Only patients who completed a visit appear in verification.</p>
          </div>`;
      } else {
        const totalMatches = matches.length;
        const isScrollDesktop = totalMatches > 10;
        const isScrollMobile = totalMatches > 5;
        resultsContainer.innerHTML = `
          <p style="margin:0 0 0.85rem; font-size:0.84rem; color:var(--accent-deep, #273b30); font-weight:750;">
            Found ${totalMatches} matching visited ${totalMatches === 1 ? "patient" : "patients"}:
          </p>
          <div class="dash-expanded-list ${isScrollDesktop ? "is-scrollable-desktop" : ""} ${isScrollMobile ? "is-scrollable-mobile" : ""}">
            ${matches.map(renderExpandedPatientCard).join("")}
          </div>`;
      }
    };

    // Placeholder disappears automatically when clicking/focusing into the input
    searchInput?.addEventListener("focus", () => {
      searchInput.placeholder = "";
    });
    searchInput?.addEventListener("blur", () => {
      if (!searchInput.value.trim()) {
        searchInput.placeholder = DEFAULT_SEARCH_PLACEHOLDER;
      }
    });

    searchInput?.addEventListener("input", updateSearch);
    clearBtn?.addEventListener("click", () => {
      if (searchInput) {
        searchInput.value = "";
        searchInput.placeholder = DEFAULT_SEARCH_PLACEHOLDER;
        searchInput.focus();
      }
      updateSearch();
    });

    const closeFeeModal = (): void => {
      document.querySelector("#dash-fee-modal-wrap")?.remove();
      document.body.classList.remove("dash-modal-open");
    };

    const openFeeModal = (): void => {
      closeFeeModal();
      const done = currentVisitedPatients;
      const earned = done.reduce((t, r) => t + r.feeCharged, 0);
      const newPatients = done.filter((r) => r.patientType !== "follow-up");
      const followUpPatients = done.filter((r) => r.patientType === "follow-up");
      const newEarned = newPatients.reduce((t, r) => t + r.feeCharged, 0);
      const followUpEarned = followUpPatients.reduce((t, r) => t + r.feeCharged, 0);

      const modal = document.createElement("div");
      modal.id = "dash-fee-modal-wrap";
      modal.className = "dash-history-modal";
      modal.innerHTML = `
        <button class="dash-modal-backdrop" type="button" data-modal-close aria-label="Close fee details"></button>
        <section class="dash-modal-panel dash-modal-panel--fee" role="dialog" aria-modal="true" aria-labelledby="fee-modal-title">
          <header class="dash-modal-header" style="display:flex; justify-content:space-between; align-items:center;">
            <div>
              <span class="dash-badge dash-badge--token" style="margin-bottom:0.35rem; display:inline-block;">Revenue Verification</span>
              <h2 id="fee-modal-title" style="margin:0; font-size:1.35rem; font-family:var(--font-serif, serif);">Total Fees Collected</h2>
            </div>
            <button class="dash-modal-close" type="button" data-modal-close aria-label="Close" style="position:static;">×</button>
          </header>
          <div class="dash-modal-content">
            <div class="dash-fee-hero">
              <span class="dash-fee-hero-tag">Exact Lifetime Total</span>
              <div class="dash-fee-hero-val">${taka(earned)} BDT</div>
              <p class="dash-fee-hero-sub">Total verified fees collected across all ${done.length} completed ${done.length === 1 ? "consultation" : "consultations"}.</p>
            </div>
            <div class="dash-fee-breakdown">
              <div class="dmb-row">
                <span>Completed Consultations</span>
                <strong>${done.length} patients</strong>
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
                <span>Total Collected Revenue</span>
                <strong style="color:var(--accent);">${taka(earned)} BDT</strong>
              </div>
            </div>
            <div style="margin-top:1.5rem; text-align:right;">
              <button class="btn btn--solid btn--primary" type="button" data-modal-close style="min-width:110px;">Close</button>
            </div>
          </div>
        </section>`;
      document.body.append(modal);
      document.body.classList.add("dash-modal-open");
      modal.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeFeeModal));
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          closeFeeModal();
          window.removeEventListener("keydown", onKeyDown);
        }
      };
      window.addEventListener("keydown", onKeyDown);
    };

    const paintAll = (all: QueueRow[]): void => {
      if (!alive) return;
      const done = all.filter((r) => r.visit === "done");
      const earned = done.reduce((t, r) => t + r.feeCharged, 0);
      const avg = done.length ? done.reduce((t, r) => t + r.durationSec, 0) / done.length : 0;

      const byDay = new Map<string, QueueRow[]>();
      for (const r of all) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r]);
      const days = [...byDay.keys()].sort().reverse();
      const historyRows = [...all].sort((a, b) => (a.date === b.date ? inOrder(b, a) : a.date < b.date ? 1 : -1)).slice(0, 200);

      // Visited patients only (completed consultations), newest first
      currentVisitedPatients = all
        .filter((r) => r.visit === "done")
        .sort((a, b) => (a.date === b.date ? (b.checkedOutAt || 0) - (a.checkedOutAt || 0) : a.date < b.date ? 1 : -1));

      if (countBadge) {
        countBadge.textContent = `${currentVisitedPatients.length} Verified ${currentVisitedPatients.length === 1 ? "Patient" : "Patients"} on File`;
      }

      if (statsEl) {
        statsEl.innerHTML = `
          <div class="dash-stat-card"><dt>Patients seen</dt><dd>${done.length}</dd></div>
          <div class="dash-stat-card"><dt>Bookings</dt><dd>${all.length}</dd></div>
          <div class="dash-stat-card"><dt>Did not come</dt><dd>${all.filter((r) => r.visit === "no-show").length}</dd></div>
          <div class="dash-stat-card"><dt>Average time</dt><dd>${Math.round(avg / 60)}<small> min</small></dd></div>
          <div class="dash-stat-card dash-stat-card--fees dash-stat-card--clickable" id="btn-doc-fees" role="button" tabindex="0" aria-label="View exact total collected fees" title="Click to view exact total and breakdown">
            <dt>Total Fees Collected <span class="dash-stat-info-badge" aria-hidden="true">&#9432;</span></dt>
            <dd>${formatCompactFee(earned)}</dd>
            <span class="dash-stat-action-text">Click for exact total</span>
          </div>
        `;

        const feeBtn = statsEl.querySelector<HTMLElement>("#btn-doc-fees");
        feeBtn?.addEventListener("click", openFeeModal);
        feeBtn?.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openFeeModal();
          }
        });
      }

      if (metricsSection) {
        metricsSection.innerHTML = `
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Patient Metrics</p>
            <h2>New and Follow-Up Breakdown</h2>
            <p class="doc-note">Distribution of new versus returning consultations you have seen.</p>
          </div>
          ${facts([
            ["New Patients Consulted", String(done.filter((r) => r.patientType !== "follow-up").length)],
            ["Follow-Up Visits", String(done.filter((r) => r.patientType === "follow-up").length)],
          ])}
        `;
      }

      if (daysSection) {
        daysSection.innerHTML = `
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Daily Chamber Activity</p>
            <h2>Day By Day Breakdown</h2>
            <p class="doc-note">Daily consultation counts, bookings and total chamber revenue (newest first).</p>
          </div>
          ${
            days.length
              ? `<ul class="dash-list">${days
                  .slice(0, 30)
                  .map((d) => {
                    const list = byDay.get(d) ?? [];
                    const seen = list.filter((r) => r.visit === "done");
                    const dayEarned = seen.reduce((t, r) => t + r.feeCharged, 0);
                    return `
                      <li class="dash-day-item">
                        <div class="dash-day-info">
                          <strong class="dash-day-title">${esc(dayLabel(d))}</strong>
                          <span class="dash-day-sub">${list.length} booked · ${seen.length} seen</span>
                        </div>
                        <div class="dash-meta">
                          <span class="dash-meta-label">Total Fees</span>
                          <span class="dash-token dash-token--fee">${taka(dayEarned)}</span>
                        </div>
                      </li>`;
                  })
                  .join("")}</ul>`
              : `<p class="dr-empty">No chamber bookings recorded yet.</p>`
          }
        `;
      }

      if (patientsSection) {
        patientsSection.innerHTML = `
          <div class="pcb-head" style="margin-bottom:1.5rem;">
            <p class="tag">Complete Patient History</p>
            <h2>All Patients &amp; Booking Log</h2>
            <p class="doc-note">Comprehensive log of every consultation across your chambers, newest first.</p>
          </div>
          ${
            historyRows.length
              ? `<ul class="dash-list">${historyRows
                  .map(
                    (r) => `
                      <li class="dash-patient-item">
                        <div class="dash-patient-header">
                          <div class="dash-patient-main">
                            <strong class="dash-patient-name">${esc(r.name)}</strong>
                            <div class="dash-patient-tags">
                              <span class="dash-badge dash-badge--token">Token #${r.token}</span>
                              ${r.visit === "done" && typeText(r.patientType) ? `<span class="dash-badge dash-badge--type">${esc(typeText(r.patientType))}</span>` : ""}
                              <span class="dash-badge dash-badge--status ${r.visit === "done" ? "is-done" : r.visit === "no-show" ? "is-noshow" : ""}">${stateText[r.visit]}${r.visit === "done" ? ` · ${formatDuration(r.durationSec)}` : ""}</span>
                            </div>
                          </div>
                          <div class="dash-meta">
                            <span class="dash-meta-label">Fee Charged</span>
                            <span class="dash-token dash-token--fee">${r.visit === "done" ? taka(r.feeCharged) : "-"}</span>
                          </div>
                        </div>
                        <div class="dash-patient-footer">
                          <span class="dash-patient-detail">${esc(dayLabel(r.date))} · ${esc(sessionName(r.session))} Slot</span>
                        </div>
                      </li>`,
                  )
                  .join("")}</ul>`
              : `<p class="dr-empty">Nobody has booked with you yet.</p>`
          }
        `;
      }

      updateSearch();
    };

    keepLive(history, `${session.uid}|${p.id}|all`, p.id, null);
    if (history.ready) paintAll(history.rows);
    history.subs.add(paintAll);
    stops.push(() => history.subs.delete(paintAll));
  };

  const getDoctorCover = (doctorId: string, fallback?: string): string => {
    try {
      const val = localStorage.getItem(`daktarly_cover_${doctorId}`);
      if (val) return val;
    } catch {
      return "";
    }
    return fallback || "";
  };
  const setDoctorCover = (doctorId: string, url: string): void => {
    try {
      localStorage.setItem(`daktarly_cover_${doctorId}`, url);
    } catch {}
  };

  // ----- Admin panel (and first-time setup): the public profile and the account -----
  // `existing` is null the first time (the four steps); otherwise everything is on one page to edit.
  const showProfile = (existing: Saved | null, username: string, saved = ""): void => {
    const setup = existing === null;
    const p: DoctorProfileForm = existing ?? blank(displayName(session));
    let step = 0;
    let blob: Blob | null = null; // a new photo chosen in this visit, uploaded when the profile is saved
    let preview = p.photo;
    let noPhoto = !p.photo;

    const defaultCover = new URL("../image/7.jpg", import.meta.url).href;
    const doctorId = existing?.id || session.uid;
    const activeCover = getDoctorCover(doctorId, p.cover) || defaultCover;

    if (setup) {
      heading("Set up your profile", "A few short steps. When you save, patients will be able to find and book you.");
      nav.hidden = true;
    } else {
      heading("Admin panel", "Your public profile, fees and account. Changes show to patients as soon as you save.");
      nav.hidden = true;
    }

    const stepsBar = setup
      ? `<ol class="stf-steps" id="stf-steps">${STEPS.map((s, i) => `<li><span>${i + 1}</span>${esc(s)}</li>`).join("")}</ol>`
      : "";

    root.innerHTML = `
    ${saved ? `<p class="auth-msg is-ok" role="status" style="margin-bottom:1.5rem;">${esc(saved)}</p>` : ""}
    ${stepsBar}
    ${
      setup
        ? ""
        : `
      <!-- Doctor Cover Photo Banner -->
      <div class="doctor-cover-banner" id="doctor-admin-cover-banner" style="background-image: url('${activeCover}')">
        <div class="dcb-overlay"></div>
        <div class="dcb-edit-wrap">
          <label class="btn btn--solid dcb-edit-btn dcb-edit-btn--desktop" for="doctor-cover-file" id="doctor-cover-btn">
            <span class="btn-inner">
              <span class="btn-icon">${icons.pen}</span>
              <span class="btn-text">Change Cover Photo</span>
            </span>
          </label>
          <button class="dcb-pen-btn" type="button" id="doctor-cover-pen-btn" aria-label="Change Cover Photo">
            ${icons.pen}
          </button>
          <input type="file" id="doctor-cover-file" accept="image/*" style="display:none;" />
        </div>
        <div class="dcb-status-badge">
          <span class="topbar-pulse"></span>
          <span>BMDC Verified Specialist Admin Panel</span>
        </div>
      </div>
    `
    }
    ${setup ? "" : `<div id="stf-report-panel"></div>`}
    <form class="stf-form" id="stf-form" novalidate>
      <!-- Identity & Photo -->
      <section class="profile-card-block" data-step="0">
        <div class="pcb-head">
          <p class="tag">Specialist Identity</p>
          <h2>Doctor Profile &amp; Photo</h2>
          <p class="doc-note">Patients see your photo and clinical credentials when searching for doctors.</p>
        </div>
        <div class="stf-photo" style="margin-bottom:1.5rem;">
          <div class="avatar avatar--lg" id="stf-avatar" style="width:100px; height:100px; border-radius:50%; overflow:hidden; border:2px solid rgba(63,90,75,0.2);"></div>
          <div class="stf-photo-actions">
            <button class="nav-pill" type="button" id="stf-pick">Choose a photo</button>
            <label class="check"><input type="checkbox" id="stf-nophoto" /><span>I would rather not add a photo</span></label>
          </div>
          <input id="stf-file" type="file" accept="image/*" hidden />
        </div>
        <div class="apply-grid">
          ${field("Full name", "name", p.name, 'autocomplete="name"')}
          ${field("Specialty", "specialty", p.specialty, 'placeholder="for example Cardiology"')}
          ${field("Degrees", "degrees", p.degrees, 'placeholder="for example MBBS, FCPS (Medicine)"')}
          <div class="field"><label class="field-label" for="stf-experience">Years of experience</label><input class="stf-number" id="stf-experience" name="experience" type="number" min="0" max="70" step="1" value="${esc(String(p.experience || ""))}" inputmode="numeric" /></div>
          ${field("Contact number (Confidential)", "phone", p.phone || "", 'type="tel" autocomplete="tel" placeholder="e.g. 017XXXXXXXX"')}
        </div>
        <p class="doc-note" style="margin-top:0.5rem; color:rgba(33,42,38,0.7); font-size:0.84rem;">
          <strong style="color:#1b5e34;">Confidential:</strong> Your contact number is not shown publicly to patients. It is only accessible to your affiliated hospital and platform super administrators.
        </p>
      </section>

      <!-- About & Clinical Focus -->
      <section class="profile-card-block" data-step="1">
        <div class="pcb-head">
          <p class="tag">Clinical Practice</p>
          <h2>About &amp; Clinical Focus</h2>
          <p class="doc-note">Describe your medical expertise, chamber approach, and conditions you treat.</p>
        </div>
        ${area("Short description (shown on your specialist card)", "about", p.about, 2, 'maxlength="240"')}
        ${area("In your own words (detailed bio, optional)", "bio", p.bio, 5, 'maxlength="1500"')}
        ${field("Conditions and treatments (separate with commas)", "treats", p.treats.join(", "), 'placeholder="for example Chest pain, Hypertension, Arrhythmia"')}
      </section>

      <!-- Chamber, Schedule & Fees -->
      <section class="profile-card-block" data-step="2">
        <div class="pcb-head">
          <p class="tag">Schedule &amp; Chamber</p>
          <h2>Chamber Affiliation, Fees &amp; Slots</h2>
          <p class="doc-note">Where and when you consult patients, patient capacity per session, and consultation fees.</p>
        </div>
        <div class="apply-grid">
          ${field("Hospital or chamber", "hospital", p.hospital, existing?.clinicId ? "readonly" : "")}
          <div class="field combo combo--select" data-combo="stf-area">
            <label class="field-label" for="stf-area">Area</label>
            <input id="stf-area" name="area" type="text" readonly autocomplete="off" value="${esc(p.area)}" placeholder="Select your area" role="combobox" aria-expanded="false" aria-controls="list-stf-area" />
            <ul class="combo-list" id="list-stf-area" role="listbox"></ul>
          </div>
          ${field("Fee for a new patient (৳)", "fee", p.fee || "", 'inputmode="numeric"')}
          ${field("Fee for a follow-up patient (৳)", "feeFollowUp", p.feeFollowUp || "", 'inputmode="numeric" placeholder="leave empty for the same fee"')}
          ${field("Follow-up period (days)", "followUpDays", p.followUpDays, 'inputmode="numeric"')}
          ${field("Patients per session", "capacity", p.capacity, 'inputmode="numeric"')}
        </div>
        ${existing?.clinicId ? `<p class="doc-note">You are listed under ${esc(p.hospital)}, so the hospital and area are set by the hospital. If you have left, press <button class="link-btn" type="button" id="stf-leave">Leave this hospital</button>.</p>` : ""}
        <p class="doc-note" style="margin-top:0.5rem;">A patient who finished a visit with you within the follow-up period is automatically marked as follow-up when checked in, and pays the follow-up fee.</p>
        <p class="field-label" style="margin-top:1rem;">Days you see patients</p>
        ${checks("days", DAYS.map((d, i) => ({ value: String(i), label: d })), p.days.map(String))}
        <p class="field-label" style="margin-top:1rem;">Sessions</p>
        ${checks("slots", SLOT_KEYS.map((s) => ({ value: s, label: slotLabels[s] ?? s })), p.slots)}
      </section>

      ${setup ? bar("Review", "Saving publishes this profile for patients. You can edit it any time from the Admin panel.", `<div id="stf-review"></div>`, 'data-step="3" hidden') : ""}
      <div class="profile-card-block" style="padding:1.5rem; text-align:right;">
        <p class="auth-msg" id="stf-msg" role="alert" style="margin-bottom:1rem;"></p>
        <div class="svc-actions" style="justify-content: flex-end;">
          <button class="link-btn" type="button" id="stf-back" hidden>Back</button>
          <button class="btn btn--solid btn--plain" type="submit" id="stf-next"><span class="btn-inner"><span class="btn-text">${setup ? "Next" : "Save changes"}</span></span></button>
        </div>
      </div>
    </form>
    ${
      setup || !existing
        ? ""
        : `
        <section class="profile-card-block" style="margin-top:2rem;">
          <div class="pcb-head">
            <p class="tag">Administrative Info</p>
            <h2>Your Daktarly Account</h2>
          </div>
          ${facts([["Account type", "Doctor Admin"], ["Login username", username || "-"], ["Email on file", session.email]])}
          <div class="svc-actions" style="margin-top:1.5rem;"><a class="btn btn--solid btn--plain" href="#/doctor/${esc(existing.id)}"><span class="btn-inner"><span class="btn-text">Preview My Public Page</span></span></a></div>
        </section>`
    }`;

    // Wire Cover Photo Changes
    const coverFileInput = root.querySelector<HTMLInputElement>("#doctor-cover-file");
    const coverPenBtn = root.querySelector<HTMLButtonElement>("#doctor-cover-pen-btn");
    const coverBtn = root.querySelector<HTMLElement>("#doctor-cover-btn");
    coverPenBtn?.addEventListener("click", () => coverFileInput?.click());
    coverBtn?.addEventListener("click", () => coverFileInput?.click());
    coverFileInput?.addEventListener("change", async (e) => {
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
            // 1. Immediate optimistic preview
            setDoctorCover(doctorId, cropped);
            const banner = root.querySelector<HTMLElement>("#doctor-admin-cover-banner");
            if (banner) banner.style.backgroundImage = `url('${cropped}')`;
            showTopToast("Uploading cover photo to Cloudinary…");

            // 2. Convert cropped base64 data URL to Blob
            const res = await fetch(cropped);
            const blob = await res.blob();

            // 3. Upload to Cloudinary using same preset/cloud
            const uploaded = await uploadImage(blob);
            setDoctorCover(doctorId, uploaded.url);
            p.cover = uploaded.url;
            if (banner) banner.style.backgroundImage = `url('${uploaded.url}')`;

            // 4. Save to Firestore
            await doctorCoverSave(uploaded.url).catch((err) => {
              console.warn("doctorCoverSave sync failed:", err);
            });
            showTopToast("Doctor cover photo uploaded successfully!");
          }
        } catch (err) {
          console.error("Doctor cover crop or upload failed:", err);
          showTopToast(err instanceof UploadNetworkError ? "Network error uploading photo. Please check your connection." : "Failed to upload cover photo. Please try again.");
        }
      }
      if (coverFileInput) coverFileInput.value = "";
    });

    const reportPanel = root.querySelector<HTMLElement>("#stf-report-panel");
    if (stopReportPanel) stopReportPanel();
    stopReportPanel = reportPanel ? initDoctorReports(reportPanel) : null;
    const form = root.querySelector<HTMLFormElement>("#stf-form")!;
    const msg = root.querySelector<HTMLElement>("#stf-msg")!;
    const next = root.querySelector<HTMLButtonElement>("#stf-next")!;
    const nextText = next.querySelector<HTMLElement>(".btn-text")!;
    const back = root.querySelector<HTMLElement>("#stf-back")!;
    const avatarBox = root.querySelector<HTMLElement>("#stf-avatar")!;
    const file = root.querySelector<HTMLInputElement>("#stf-file")!;
    const pick = root.querySelector<HTMLButtonElement>("#stf-pick")!;
    const noPhotoBox = root.querySelector<HTMLInputElement>("#stf-nophoto")!;
    initCombo(form.querySelector<HTMLElement>("[data-combo]")!, places, { readonly: true });
    root.querySelector<HTMLButtonElement>("#stf-leave")?.addEventListener("click", async (e) => {
      if (!window.confirm(`Leave ${p.hospital}? You will no longer be listed on its doctors page. Your own profile stays on Daktarly.`)) return;
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        await doctorLeave();
        try {
          localStorage.removeItem(CATALOG_KEY);
        } catch {
          /* storage may be unavailable */
        }
        panel = null;
        const fresh = await load();
        if (alive && fresh.profile) showProfile(fresh.profile, fresh.username, "You left the hospital. Check your hospital or chamber below and save if needed.");
      } catch (err) {
        b.disabled = false;
        say(err instanceof ApplyError || err instanceof Error ? err.message : "That did not work. Please try again.");
      }
    });

    const say = (t: string, ok = false): void => {
      msg.textContent = t;
      msg.classList.toggle("is-ok", ok);
    };
    const val = (n: string): string => (form.elements.namedItem(n) as HTMLInputElement).value.trim();
    const many = (n: string): string[] => Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${n}"]:checked`)).map((i) => i.value);

    const paintPhoto = (): void => {
      avatarBox.innerHTML = preview && !noPhoto ? (blob ? `<img src="${esc(preview)}" alt="Your photo" />` : photoImg(preview, { w: 144, h: 144, alt: "Your photo" })) : avatar;
      noPhotoBox.checked = noPhoto;
      pick.textContent = preview && !noPhoto ? "Change photo" : "Choose a photo";
    };
    paintPhoto();
    pick.addEventListener("click", () => file.click());
    noPhotoBox.addEventListener("change", () => {
      noPhoto = noPhotoBox.checked;
      paintPhoto();
    });
    file.addEventListener("change", async () => {
      const f = file.files?.[0];
      file.value = "";
      if (!f) return;
      try {
        const croppedUrl = await openCropper({
          file: f,
          aspectRatio: 1,
          title: "Crop Doctor Profile Photo",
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
        noPhoto = false;
        say("");
        paintPhoto();
      } catch (e) {
        say(e instanceof Error ? e.message : "Could not use that picture.");
      }
    });

    const read = (): DoctorProfileForm => ({
      name: val("name"),
      phone: val("phone"),
      specialty: val("specialty"),
      degrees: val("degrees"),
      experience: Number(val("experience") || 0),
      about: val("about"),
      bio: val("bio"),
      treats: val("treats").split(",").map((t) => t.trim()).filter(Boolean),
      hospital: val("hospital"),
      area: val("area"),
      fee: Number(val("fee") || 0),
      feeFollowUp: Number(val("feeFollowUp") || 0),
      followUpDays: Number(val("followUpDays") || 0),
      days: many("days").map(Number),
      slots: many("slots"),
      capacity: Number(val("capacity") || 0),
      photo: noPhoto || blob ? "" : p.photo,
    });

    // The first problem on a step (1 or 2), or "" when it is fine.
    const problem = (n: number): string => {
      const d = read();
      if (n === 1) {
        if (!d.name) return "Please enter your name.";
        if (!d.specialty) return "Please enter your specialty.";
        if (!d.degrees) return "Please enter your degrees.";
        if (!Number.isInteger(d.experience) || d.experience < 0 || d.experience > 70) return "Please enter your years of experience as a number.";
        if (!d.about) return "Please write a short description for your card.";
      }
      if (n === 2) {
        if (!d.hospital) return "Please enter the hospital or chamber where you see patients.";
        if (!d.area) return "Please choose your area.";
        if (!Number.isInteger(d.fee) || d.fee < 0) return "Please enter the fee for a new patient as a number.";
        if (!Number.isInteger(d.feeFollowUp) || d.feeFollowUp < 0) return "Please enter the follow-up fee as a number, or leave it empty.";
        if (!Number.isInteger(d.followUpDays) || d.followUpDays < 1 || d.followUpDays > 90) return "The follow-up period must be between 1 and 90 days.";
        if (!Number.isInteger(d.capacity) || d.capacity < 1 || d.capacity > 100) return "Patients per session must be between 1 and 100.";
        if (!d.days.length) return "Please choose at least one day.";
        if (!d.slots.length) return "Please choose at least one session.";
      }
      return "";
    };

    const paintReview = (): void => {
      const d = read();
      root.querySelector("#stf-review")!.innerHTML = facts([
        ["Photo", noPhoto ? "No photo" : blob || p.photo ? "Added" : "No photo yet"],
        ["Name", d.name],
        ["Contact number (Confidential)", d.phone || "None provided"],
        ["Specialty", d.specialty],
        ["Degrees", d.degrees],
        ["Experience", `${d.experience} years`],
        ["Hospital or chamber", `${d.hospital}, ${d.area}`],
        ["New patient fee", taka(d.fee)],
        ["Follow-up fee", d.feeFollowUp ? `${taka(d.feeFollowUp)} within ${d.followUpDays} days` : "Same as a new patient"],
        ["Days", dayList(d.days)],
        ["Sessions", `${slotList(d.slots)} · up to ${d.capacity} patients each`],
      ]);
    };

    const show = (n: number): void => {
      step = n;
      form.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => (el.hidden = Number(el.dataset.step) !== n));
      root.querySelectorAll<HTMLElement>("#stf-steps li").forEach((li, i) => {
        li.classList.toggle("is-now", i === n);
        li.classList.toggle("is-done", i < n);
      });
      back.hidden = n === 0;
      nextText.textContent = n === STEPS.length - 1 ? "Save and go live" : "Next";
      if (n === STEPS.length - 1) paintReview();
      say("");
    };
    if (setup) {
      show(0);
      back.addEventListener("click", () => show(Math.max(0, step - 1)));
    }

    let saving = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (saving) return;
      if (setup) {
        const bad = problem(step);
        if (bad) return say(bad);
        if (step < STEPS.length - 1) return show(step + 1);
      }
      for (const n of [1, 2]) {
        const again = problem(n);
        if (again) {
          if (setup) show(n);
          return say(again);
        }
      }
      saving = true;
      next.disabled = true;
      const label = nextText.textContent ?? "Save";
      try {
        const data = read();
        if (!noPhoto && blob) {
          nextText.textContent = "Uploading photo…";
          data.photo = (await uploadImage(blob)).url;
        }
        nextText.textContent = "Saving…";
        await saveDoctorProfile(data);
        if (session) {
          if (data.photo) {
            session.photo = data.photo;
            try {
              localStorage.setItem(`daktarly_doctor_photo_${session.uid}`, data.photo);
            } catch {}
            syncAccountMenu();
          }
          if (data.phone !== undefined) {
            session.phone = data.phone;
          }
        }
        try {
          localStorage.removeItem(CATALOG_KEY); // so the new details show up in the doctors list at once
        } catch {
          /* storage may be unavailable */
        }
        panel = null;
        if (!alive) return;
        if (setup) {
          justPublished = true;
          location.hash = "#/staff";
          return;
        }
        const fresh = await load();
        if (alive && fresh.profile) showProfile(fresh.profile, fresh.username, "Saved. Patients see the new details now.");
      } catch (err) {
        say(err instanceof UploadNetworkError ? "The photo could not be uploaded. Check your connection and try again." : err instanceof ApplyError || err instanceof Error ? err.message : "Something went wrong. Please try again.");
      } finally {
        saving = false;
        next.disabled = false;
        nextText.textContent = label;
      }
    });
    window.scrollTo({ top: 0 });
  };

  const go = ({ profile, username }: { profile: Saved | null; username: string }): void => {
    if (!alive) return;
    if (!profile) return showProfile(null, username); // first time: the steps
    void syncTreated().catch((e) => console.warn("Could not update the treated count:", e)); // keeps "Patients treated" on the public page correct
    if (view === "admin") showProfile(profile, username);
    else if (view === "dashboard") showDashboard(profile);
    else if (view === "queue") showQueue(profile);
    else if (view === "patient") showPatient(profile);
    else showHome(profile);
  };
  if (!panel) panel = getCachedDoctorPanel(session.uid);
  if (panel && panel.uid === session.uid && panel.profile) {
    go(panel);
    // Background revalidate
    void loadFresh().then((fresh) => {
      if (alive && fresh.profile) {
        panel = { uid: session.uid, ...fresh };
        setCachedDoctorPanel(session.uid, panel);
      }
    }).catch(() => undefined);
  } else {
    void load()
      .then(go)
      .catch(() => {
        if (alive) root.innerHTML = `<p class="auth-msg" role="alert">We could not load your panel. Please refresh the page.</p>`;
      });
  }

  return () => {
    alive = false;
    document.querySelector("#dash-fee-modal-wrap")?.remove();
    document.body.classList.remove("dash-modal-open");
    stops.forEach((stop) => stop());
    if (stopReportPanel) stopReportPanel();
  };
};
