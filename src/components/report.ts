import { getSession, isStaff } from "../auth";
import { ApplyError, adminReportAct, adminReports, isSuperAdmin, reportStatus, reportSubmit, adminRemove } from "../applications";
import type { AdminReports, ReportStatus } from "../applications";
import { refreshCatalog } from "../catalog";
import { esc } from "./doctorCard";

// Reporting a doctor, at the bottom of every doctor's page.
//   Patients:      "Report this doctor" with fixed reasons and a private note. Only a patient this doctor checked in
//                  can report, and one doctor only once every 3 days (the server checks both, never this page alone).
//   Administrator: the same place shows the reports, with the warn, ban and remove choices.
// The doctor never sees the patient's note: only the reasons, written out in the doctor's own panel.

export const REPORT_REASONS: { key: string; label: string }[] = [
  { key: "rude", label: "Rude or disrespectful behaviour" },
  { key: "dismissive", label: "Did not listen to my concerns" },
  { key: "rushed", label: "Rushed or careless examination" },
  { key: "fee", label: "Charged more than the listed fee" },
  { key: "privacy", label: "Did not respect my privacy" },
  { key: "inappropriate", label: "Inappropriate behaviour or comments" },
  { key: "unprofessional", label: "Unprofessional conduct" },
  { key: "other", label: "Something else" },
];
const MAX_NOTE = 500;

const day = (ms: number): string => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export const renderReport = (): string => `
<section class="pf-block rp" id="rp-root" aria-labelledby="rp-title">
  <h2 id="rp-title">Report this doctor</h2>
  <div id="rp-body"><p class="rv-empty">Loading…</p></div>
</section>
<div id="rp-admin"></div>`;

const intro = `<p class="rv-note">If a doctor behaved badly during your visit, you can report it. The doctor is told what kind of behaviour was reported, never who reported it, and never what you write in the note.</p>`;

const form = (name: string): string => `
${intro}
<form class="rv-form rp-form" id="rp-form" hidden>
  <p class="rv-form-title">What went wrong? <span>Choose everything that applies to ${esc(name)}</span></p>
  <div class="stf-checks rp-reasons">
    ${REPORT_REASONS.map((r) => `<label class="check"><input type="checkbox" name="reason" value="${r.key}" /><span>${esc(r.label)}</span></label>`).join("")}
  </div>
  <textarea name="note" rows="3" maxlength="${MAX_NOTE}" placeholder="Tell Daktarly more (optional). Only Daktarly administrators can read this." aria-label="Your note for Daktarly"></textarea>
  <p class="auth-msg" id="rp-msg" role="alert"></p>
  <div class="rp-actions">
    <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text">Send report</span></span></button>
    <button class="nav-pill" type="button" id="rp-cancel">Cancel</button>
  </div>
</form>
<button class="btn btn--solid btn--plain" type="button" id="rp-open"><span class="btn-inner"><span class="btn-text">Report this doctor</span></span></button>`;

export const initReport = (root: HTMLElement, doctor: { id: string; name: string }): void => {
  const body = root.querySelector<HTMLElement>("#rp-body")!;
  const session = getSession();
  const note = (t: string): void => {
    body.innerHTML = `${intro}<p class="rv-note rp-state">${t}</p>`;
  };

  if (!session) return note(`Only patients who have been checked in by this doctor can report. <a class="text-link" href="#/login">Log in</a> to see if you can.`);
  if (isStaff(session)) return void root.remove();

  void reportStatus(doctor.id)
    .then((s: ReportStatus) => {
      if (!root.isConnected) return;
      if (s.reason === "not-checked-in") return note("You can report a doctor once they have checked you in at a visit.");
      if (s.reason === "cooldown") return note(`You reported this doctor recently. You can report again on <strong>${esc(day(s.nextAt))}</strong>.`);
      paintForm();
    })
    .catch(() => {
      if (root.isConnected) note("Reporting is not available right now. Please try again later.");
    });

  const paintForm = (): void => {
    body.innerHTML = form(doctor.name);
    const f = body.querySelector<HTMLFormElement>("#rp-form")!;
    const open = body.querySelector<HTMLButtonElement>("#rp-open")!;
    const msg = f.querySelector<HTMLElement>("#rp-msg")!;
    open.addEventListener("click", () => {
      f.hidden = false;
      open.hidden = true;
      f.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    f.querySelector("#rp-cancel")!.addEventListener("click", () => {
      f.hidden = true;
      open.hidden = false;
      msg.textContent = "";
    });
    f.addEventListener("input", () => (msg.textContent = ""));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(f);
      const reasons = data.getAll("reason").map(String);
      if (!reasons.length) return void (msg.textContent = "Please choose at least one reason.");
      const send = f.querySelector<HTMLButtonElement>("button[type=submit]")!;
      send.disabled = true;
      try {
        await reportSubmit(doctor.id, reasons, String(data.get("note") ?? ""));
        note("Thank you. Your report was sent. Daktarly takes every report seriously. You can report this doctor again after 3 days.");
      } catch (err) {
        msg.textContent = err instanceof ApplyError ? err.message : "Your report could not be sent. Please try again.";
        send.disabled = false;
      }
    });
  };

  // The Daktarly administrator also sees the reports here.
  void isSuperAdmin().then((yes) => {
    if (yes && root.isConnected) void initReportAdmin(root.parentElement?.querySelector<HTMLElement>("#rp-admin") ?? root, doctor);
  });
};

// ---------- Administrator ----------

const suspensionText = (r: AdminReports): string =>
  r.suspendedUntil ? `<p class="rp-flag">${r.suspension === "ban30" ? "Banned" : "Warned and suspended"} until <strong>${esc(day(r.suspendedUntil))}</strong>.</p>` : "";

const reportRow = (r: AdminReports["reports"][number]): string => `
<li>
  <div>
    <strong>${esc(r.reasons.join(" · "))}</strong>
    <span>${esc(day(r.at))} · from ${esc(r.patientName || "a patient")}</span>
    ${r.note ? `<span class="rp-note">“${esc(r.note)}”</span>` : ""}
  </div>
</li>`;

const initReportAdmin = async (box: HTMLElement, doctor: { id: string; name: string }): Promise<void> => {
  if (box.querySelector("#rpa-root")) return;
  const wrap = document.createElement("section");
  wrap.className = "pf-block rp rp-admin";
  wrap.id = "rpa-root";
  wrap.innerHTML = `<h2>Administrator: reports</h2><div id="rpa-body"><p class="rv-empty">Loading reports…</p></div>`;
  box.append(wrap);
  const out = wrap.querySelector<HTMLElement>("#rpa-body")!;

  const paint = async (message = ""): Promise<void> => {
    let r: AdminReports;
    try {
      r = await adminReports(doctor.id);
    } catch (e) {
      out.innerHTML = `<p class="rv-empty">${esc(e instanceof ApplyError ? e.message : "The reports could not be loaded.")}</p>`;
      return;
    }
    out.innerHTML = `
      <p class="rv-note"><strong>${r.count}</strong> ${r.count === 1 ? "report" : "reports"} about ${esc(doctor.name)}. Read them with the reviews above, then decide. The patient's note is only shown here.</p>
      ${suspensionText(r)}
      ${r.reports.length ? `<ul class="dash-list rp-list">${r.reports.map(reportRow).join("")}</ul>` : `<p class="rv-empty">No reports yet.</p>`}
      <div class="rp-actions">
        <button class="btn btn--ghost btn--plain" type="button" data-act="warn"><span class="btn-inner"><span class="btn-text">Give a warning (1 day)</span></span></button>
        <button class="btn btn--ghost btn--plain" type="button" data-act="ban30"><span class="btn-inner"><span class="btn-text">Ban for 30 days</span></span></button>
        <button class="btn btn--solid btn--plain" type="button" data-act="remove"><span class="btn-inner"><span class="btn-text">Remove from Daktarly</span></span></button>
      </div>
      <p class="auth-msg" id="rpa-msg" role="alert">${esc(message)}</p>`;
  };

  out.addEventListener("click", async (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act as "warn" | "ban30" | "remove";
    const ask: Record<string, string> = {
      warn: `Give ${doctor.name} a warning? They cannot use Daktarly for 1 day and are hidden from patients meanwhile.`,
      ban30: `Ban ${doctor.name} for 30 days? They cannot use Daktarly and are hidden from patients meanwhile.`,
      remove: `Remove ${doctor.name} from Daktarly for good? Their page, login and reports are deleted. This cannot be undone.`,
    };
    if (!window.confirm(ask[act])) return;
    const msg = out.querySelector<HTMLElement>("#rpa-msg")!;
    out.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) => (b.disabled = true));
    try {
      if (act === "remove") {
        await adminRemove("doctor", doctor.id);
        refreshCatalog();
        out.innerHTML = `<p class="rv-note">${esc(doctor.name)} was removed from Daktarly.</p>`;
        return;
      }
      await adminReportAct(doctor.id, act);
      refreshCatalog();
      await paint(act === "warn" ? "Warning given. The doctor is suspended for 1 day." : "The doctor is banned for 30 days.");
    } catch (err) {
      msg.textContent = err instanceof ApplyError ? err.message : "That did not work. Please try again.";
      out.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) => (b.disabled = false));
    }
  });

  await paint();
};

// Used when the doctor is hidden because of a suspension: the administrator can still open the page and see the reports.
export const initReportAdminOnly = (box: HTMLElement, doctor: { id: string; name: string }): void => {
  void isSuperAdmin().then((yes) => {
    if (yes && box.isConnected) void initReportAdmin(box, doctor);
  });
};
