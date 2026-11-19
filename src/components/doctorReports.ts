import { doctorReports, doctorReportsSeen } from "../applications";
import type { DoctorReport } from "../applications";

const DAY = 86_400_000;
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// What a patient's topic means for the doctor, and one practical way to improve it. Keys are the doctor-side wordings sent by the server.
const TIPS: Record<string, string> = {
  "rude or disrespectful behaviour towards a patient": "Greet every patient warmly, keep a calm tone even when the day is busy, and thank them for their patience.",
  "not listening to a patient's concerns": "Let the patient finish speaking before you reply, and repeat their main worry back to them so they know it was heard.",
  "a rushed or careless examination": "Keep a little extra time in each session so every patient gets a full examination and a clear explanation.",
  "charging more than the fee listed on Daktarly": "Charge exactly the fee shown on your profile. If your fee has changed, update it in the Admin panel first.",
  "not respecting a patient's privacy": "See one patient at a time, keep the door closed, and never discuss a patient's details where others can hear.",
  "inappropriate behaviour or comments": "Keep every conversation strictly professional and explain each step of an examination before you begin.",
  "unprofessional conduct": "Start sessions on time, stay focused on the patient in front of you, and keep a courteous, professional manner.",
  "other misbehaviour": "Think about how your last few visits felt from the patient's side, and where a little more care or clarity would help.",
};
const GENERIC_TIP = "Think about how this visit felt from the patient's side, and where a little more care or clarity would help.";
const tipFor = (reason: string): string => TIPS[reason] ?? GENERIC_TIP;

const left = (ms: number): string => {
  if (ms <= 0) return "Ending now";
  const mins = Math.ceil(ms / 60_000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m} minute${m === 1 ? "" : "s"} left`;
  return `${h} hour${h === 1 ? "" : "s"}${m ? ` ${m} min` : ""} left`;
};

const BELL = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="rpb-bell" d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path class="rpb-clapper" d="M10.2 20a2 2 0 0 0 3.6 0"/></svg>`;

// Anonymous reports are shown only in the doctor's Admin panel, as a banner that opens a pop-up window,
// and each one disappears 24 hours after it was submitted. The patient's identity and note never reach this screen.
export const initDoctorReports = (box: HTMLElement): (() => void) => {
  let alive = true;
  let reports: DoctorReport[] = [];
  let expiryTimer = 0;
  let tick = 0;
  let layer: HTMLElement | null = null;
  let opener: HTMLElement | null = null;

  const active = (): DoctorReport[] => reports.filter((r) => r.at > Date.now() - DAY);

  const closeWindow = (): void => {
    if (!layer) return;
    layer.remove();
    layer = null;
    window.clearInterval(tick);
    document.removeEventListener("keydown", onKey);
    document.documentElement.style.overflow = "";
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === "Escape") closeWindow(); };

  const refreshTimes = (): void => {
    if (!layer) return;
    const now = Date.now();
    if (!active().length) { closeWindow(); paint(); return; }
    layer.querySelectorAll<HTMLElement>("[data-report-at]").forEach((card) => {
      const at = Number(card.dataset.reportAt);
      const remaining = at + DAY - now;
      const text = card.querySelector<HTMLElement>(".rpd-time-text");
      const bar = card.querySelector<HTMLElement>(".rpd-bar i");
      if (text) text.textContent = left(remaining);
      if (bar) bar.style.width = `${Math.max(2, Math.min(100, (remaining / DAY) * 100)).toFixed(1)}%`;
      card.classList.toggle("is-soon", remaining < 3_600_000);
    });
  };

  const windowHtml = (): string => {
    const list = active().sort((a, b) => b.at - a.at);
    const counts = new Map<string, number>();
    list.forEach((r) => new Set(r.reasons).forEach((reason) => counts.set(reason, (counts.get(reason) ?? 0) + 1)));
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    const summary = top
      ? `<section class="rpd-focus"><span class="rpd-kicker">Where you can improve most</span><h3>${esc(cap(top[0]))}</h3><p>${top[1] === 1 && list.length === 1 ? "Reported in your report." : `Mentioned in ${top[1]} of your ${list.length} report${list.length === 1 ? "" : "s"}.`}</p><p class="rpd-tip"><b>Try this:</b> ${esc(tipFor(top[0]))}</p></section>`
      : "";
    const cards = list.map((r, i) => {
      const remaining = r.at + DAY - Date.now();
      return `<li class="rpd-card${remaining < 3_600_000 ? " is-soon" : ""}" data-report-at="${r.at}">
        <div class="rpd-card-head"><strong>Report ${list.length - i}</strong>${!r.seen ? `<span class="rpd-new">New</span>` : ""}<span class="rpd-time"><span class="rpd-time-text">${esc(left(remaining))}</span><span class="rpd-bar" aria-hidden="true"><i style="width:${Math.max(2, Math.min(100, (remaining / DAY) * 100)).toFixed(1)}%"></i></span></span></div>
        <ul class="rpd-topics">${r.reasons.map((reason) => `<li><span class="rpd-topic">${esc(cap(reason))}</span><span class="rpd-tip">${esc(tipFor(reason))}</span></li>`).join("")}</ul>
      </li>`;
    }).join("");
    return `<div class="rpd-overlay" role="presentation">
      <div class="rpd-dialog" role="dialog" aria-modal="true" aria-labelledby="rpd-title" tabindex="-1">
        <button class="rpd-close" type="button" aria-label="Close" data-rpd-close>&times;</button>
        <h2 id="rpd-title">Your reports</h2>
        <p class="rpd-lead">These reports are anonymous. You can see what to improve, but never who sent them. Each one disappears 24 hours after it was submitted.</p>
        ${summary}
        <ul class="rpd-list">${cards}</ul>
      </div>
    </div>`;
  };

  const openWindow = (): void => {
    if (layer || !active().length) return;
    opener = box.querySelector<HTMLElement>("#rpb-read");
    layer = document.createElement("div");
    layer.className = "rpd-layer";
    layer.innerHTML = windowHtml();
    document.body.appendChild(layer);
    document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    layer.addEventListener("click", (e) => {
      const t = e.target as Element;
      if (t.closest("[data-rpd-close]") || t.classList.contains("rpd-overlay")) closeWindow();
    });
    layer.querySelector<HTMLElement>(".rpd-dialog")?.focus();
    tick = window.setInterval(refreshTimes, 30_000);
    // Opening the window counts as reading the reports.
    const fresh = active().filter((r) => !r.seen);
    if (fresh.length) {
      reports = reports.map((r) => ({ ...r, seen: true }));
      paint(true);
      void doctorReportsSeen().catch((e) => console.warn("Could not mark reports as read:", e));
    }
  };

  const paint = (keepWindow = false): void => {
    const now = active();
    if (expiryTimer) window.clearTimeout(expiryTimer);
    if (!now.length) { if (!keepWindow) closeWindow(); box.innerHTML = ""; return; }
    const nextExpiry = Math.min(...now.map((r) => r.at + DAY));
    expiryTimer = window.setTimeout(() => { paint(); refreshTimes(); }, Math.max(0, nextExpiry - Date.now() + 25));
    const n = now.length;
    const unseen = now.some((r) => !r.seen);
    box.innerHTML = `<section class="rpb${unseen ? " is-new" : ""}" aria-label="Reports about you">
      <span class="rpb-icon" aria-hidden="true"><span class="rpb-ring"></span><span class="rpb-ring rpb-ring--2"></span>${BELL}</span>
      <div class="rpb-copy"><strong>You have ${n} report${n === 1 ? "" : "s"}</strong><span>${n === 1 ? "A patient has" : "Patients have"} shared anonymous feedback to help you improve.</span></div>
      <button class="rpb-read" type="button" id="rpb-read">Read report${n === 1 ? "" : "s"}</button>
    </section>`;
  };

  box.addEventListener("click", (e) => { if ((e.target as Element).closest("#rpb-read")) openWindow(); });
  void doctorReports().then((got) => { if (alive) { reports = got.reports; paint(); } }).catch(() => undefined);
  return () => { alive = false; if (expiryTimer) window.clearTimeout(expiryTimer); closeWindow(); };
};
