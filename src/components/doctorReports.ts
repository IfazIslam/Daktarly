import { doctorReports, doctorReportsSeen } from "../applications";
import type { DoctorReport } from "../applications";

const DAY = 86_400_000;
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const day = (ms: number): string => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const join = (items: string[]): string => items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? "misbehaviour");
const sentence = (r: DoctorReport): string => `On ${day(r.at)}, a patient reported you for ${join(r.reasons)}.`;

// Anonymous report topics are visible only in the doctor's Admin panel and expire from this view after 24 hours.
export const initDoctorReports = (box: HTMLElement, onActive: (active: boolean) => void = () => undefined): (() => void) => {
  let alive = true;
  let reports: DoctorReport[] = [];
  let expiryTimer = 0;
  const activeReports = (): DoctorReport[] => reports.filter((r) => r.at > Date.now() - DAY);
  const paint = (): void => {
    const active = activeReports();
    onActive(active.length > 0);
    if (expiryTimer) window.clearTimeout(expiryTimer);
    if (!active.length) { box.innerHTML = ""; return; }
    const nextExpiry = Math.min(...active.map((r) => r.at + DAY));
    expiryTimer = window.setTimeout(paint, Math.max(0, nextExpiry - Date.now() + 25));
    box.innerHTML = `<section class="rp-admin"><h2>Patient report notices</h2><p>These notices are anonymous. You can see the reported topics, but not the patient's identity or written note. Notices disappear from this panel 24 hours after they are submitted.</p><ul class="dash-list rp-list">${active.map((r) => `<li><strong>${esc(sentence(r))}</strong>${!r.seen ? `<span class="rp-new">New</span>` : ""}</li>`).join("")}</ul><button class="btn btn--solid btn--plain" type="button" id="rpm-done"><span class="btn-inner"><span class="btn-text">I understand</span></span></button></section>`;
  };
  box.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("#rpm-done")) return;
    const fresh = activeReports().filter((r) => !r.seen);
    reports = reports.map((r) => ({ ...r, seen: true }));
    paint();
    if (fresh.length) void doctorReportsSeen().catch((e) => console.warn("Could not mark reports as read:", e));
  });
  void doctorReports().then((got) => { if (alive) { reports = got.reports; paint(); } }).catch(() => undefined);
  return () => { alive = false; if (expiryTimer) window.clearTimeout(expiryTimer); };
};
