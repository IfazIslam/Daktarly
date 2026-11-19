import { doctorReports, doctorReportsSeen } from "../applications";
import type { DoctorReport } from "../applications";

// The doctor's own panel only. Under the header there is a red alert when patients have reported the doctor.
// Clicking it opens a window in the same theme with a text written from the topics the patients chose.
// The doctor never sees who reported, or what the patient wrote: only the topics.

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const day = (ms: number): string => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const join = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? "misbehaviour"));

// The generated sentence for one report.
const sentence = (r: DoctorReport): string => `On ${day(r.at)}, a patient reported you for ${join(r.reasons)}.`;

export const initDoctorReports = (box: HTMLElement): (() => void) => {
  let alive = true;
  let reports: DoctorReport[] = [];

  const paintBar = (): void => {
    const unseen = reports.filter((r) => !r.seen).length;
    if (!reports.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `
<div class="wrap">
  <div class="stf-alert${unseen ? " is-new" : " is-read"}" role="alert">
    <span class="stf-alert-mark" aria-hidden="true">!</span>
    <p>${
      unseen
        ? `<strong>You have been reported.</strong> ${unseen} new ${unseen === 1 ? "report" : "reports"} from patients.`
        : `<strong>Reports from patients.</strong> You have received ${reports.length} ${reports.length === 1 ? "report" : "reports"}. Read them again any time.`
    }</p>
    <button class="btn btn--solid btn--plain" type="button" id="stf-alert-open"><span class="btn-inner"><span class="btn-text">Read ${unseen ? "now" : "again"}</span></span></button>
  </div>
</div>`;
  };

  const openWindow = (): void => {
    if (document.querySelector(".rp-modal")) return;
    const fresh = new Set(reports.filter((r) => !r.seen).map((r) => r.id));
    const overlay = document.createElement("div");
    overlay.className = "hsp-search-overlay rp-modal";
    overlay.innerHTML = `
<div class="hsp-search-dialog" role="dialog" aria-modal="true" aria-labelledby="rpm-title">
  <button class="hsp-search-close" type="button" aria-label="Close">×</button>
  <h2 id="rpm-title">You have been reported for misbehaviour</h2>
  <p>Patients can report a doctor after a visit. Below is the kind of behaviour that was reported, so you can reflect and correct it. The patient’s name and what they wrote are not shared with you.</p>
  <ul class="dash-list rp-list">
    ${reports
      .map((r) => `<li><div><strong>${esc(sentence(r))}</strong>${fresh.has(r.id) ? `<span class="rp-new">New</span>` : ""}</div></li>`)
      .join("")}
  </ul>
  <p class="rp-advice">Please treat every patient with respect, listen carefully and keep to the fee shown on your page. Daktarly reviews repeated reports, and they can lead to a warning, a suspension or removal from the site.</p>
  <div class="rp-actions"><button class="btn btn--solid btn--plain" type="button" id="rpm-done"><span class="btn-inner"><span class="btn-text">I understand</span></span></button></div>
</div>`;
    document.body.append(overlay);
    const close = (): void => {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector(".hsp-search-close")!.addEventListener("click", close);
    overlay.querySelector("#rpm-done")!.addEventListener("click", close);
    overlay.querySelector<HTMLElement>("#rpm-done")!.focus();

    // Reading them marks them as read, so the alert turns calm.
    if (fresh.size) {
      reports = reports.map((r) => ({ ...r, seen: true }));
      paintBar();
      void doctorReportsSeen().catch((e) => console.warn("Could not mark the reports as read:", e));
    }
  };

  box.addEventListener("click", (e) => {
    if ((e.target as Element).closest("#stf-alert-open")) openWindow();
  });

  void doctorReports()
    .then((got) => {
      if (!alive) return;
      reports = got.reports;
      paintBar();
    })
    .catch(() => undefined); // the alert is an extra; the panel works without it

  return () => {
    alive = false;
    document.querySelector(".rp-modal")?.remove();
  };
};
