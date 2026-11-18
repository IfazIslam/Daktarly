import { ApplyError, decideApplication, fetchApplication } from "../applications";
import type { ReviewApplication } from "../applications";
import { getSession } from "../auth";
import { openAuth } from "../components/auth";

// The page the "Review and decide" button in the administrator's email opens: #/review/<application id>.
// Only the Daktarly administrators can load it (the server checks), and only they can accept or reject.

const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const idFromHash = (): string => location.hash.replace(/^#\/?/, "").split("?")[0].split("/")[1] ?? "";

const when = (ms: number | null): string =>
  ms ? new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

// The same Cloudinary file as a download, for browsers that hang on the built-in PDF viewer.
const downloadUrl = (u: string): string => (u.includes("/upload/fl_attachment/") ? u : u.replace("/upload/", "/upload/fl_attachment/"));

export const renderReview = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>Review application</h1>
    <p class="lead">Check every detail and document, then accept or reject.</p>
  </header>
  <div class="adm-box" id="review-box"><p class="adm-note">Loading…</p></div>
</div>`;

const rowsHtml = (rows: [string, string][]): string =>
  rows.map(([k, v]) => `<div class="adm-row"><dt>${esc(k)}</dt><dd>${esc(v) || "-"}</dd></div>`).join("");

const detail = (a: ReviewApplication): string => {
  const kind = a.kind === "doctor" ? "Doctor" : "Hospital or clinic";
  const status =
    a.status === "approved"
      ? `<p class="adm-status adm-status--ok">Accepted${a.decidedAt ? ` on ${esc(when(a.decidedAt))}` : ""}. The applicant was emailed their admin username.</p>`
      : a.status === "rejected"
        ? `<p class="adm-status adm-status--no">Rejected${a.decidedAt ? ` on ${esc(when(a.decidedAt))}` : ""}. Reason sent: ${esc(a.reason)}</p>`
        : "";
  const actions =
    a.status === "pending" || a.status === "deciding"
      ? `<div class="adm-actions" id="review-actions">
           <button class="btn btn--solid btn--plain" type="button" data-accept><span class="btn-inner"><span class="btn-text">Accept</span></span></button>
           <button class="btn btn--ghost btn--plain" type="button" data-reject-open><span class="btn-inner"><span class="btn-text">Reject</span></span></button>
         </div>
         <div class="adm-reject" id="review-reject" hidden>
           <label class="field-label" for="review-reason">Reason (the applicant receives this by email)</label>
           <textarea id="review-reason" rows="4" maxlength="1000" placeholder="For example: the BMDC certificate is not readable. Please upload a clearer copy."></textarea>
           <div class="adm-actions">
             <button class="btn btn--solid btn--plain" type="button" data-reject-send><span class="btn-inner"><span class="btn-text">Send rejection</span></span></button>
             <button class="link-btn" type="button" data-reject-cancel>Cancel</button>
           </div>
         </div>`
      : "";
  return `
  <section class="adm-card">
    <h2>${esc(a.name)} <em>${kind}</em></h2>
    ${status}
    <dl class="adm-list">${rowsHtml([
      ["Contact person", a.contact],
      ["Email", a.email],
      ["Phone", a.phone],
      ["Area", a.area],
      [a.kind === "doctor" ? "BMDC number" : "Licence number", a.regno],
      ...a.extra,
      ["Message", a.message],
      ["Submitted", when(a.createdAt)],
    ])}</dl>
  </section>
  <section class="adm-card">
    <h2>Documents</h2>
    <ul class="adm-docs">${a.documents
      .map(
        (d) =>
          `<li><strong>${esc(d.label)}</strong><span>${d.urls
            .map((u, i) => `<a class="ulink ulink--ink" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span>Open file ${i + 1}</span></a> <a class="ulink ulink--ink" href="${esc(downloadUrl(u))}" target="_blank" rel="noopener noreferrer"><span>download</span></a>`)
            .join(" ")}</span></li>`,
      )
      .join("")}</ul>
  </section>
  ${actions}
  <p class="auth-msg" id="review-msg" role="alert"></p>`;
};

export const initReview = (): (() => void) => {
  const box = document.querySelector<HTMLElement>("#review-box")!;
  const id = idFromHash();
  let alive = true;

  const note = (text: string, withLogin = false): void => {
    box.innerHTML = `<div class="adm-empty"><p class="adm-note">${esc(text)}</p>${
      withLogin ? '<p><button class="btn btn--solid btn--plain" type="button" data-login><span class="btn-inner"><span class="btn-text">Log in</span></span></button></p>' : ""
    }</div>`;
    box.querySelector("[data-login]")?.addEventListener("click", () => openAuth("login"));
  };

  const load = async (): Promise<void> => {
    if (!id) return note("This link has no application in it. Open it from the email.");
    if (!getSession()) return note("Please log in with your Daktarly administrator account to review this application.", true);
    note("Loading…");
    try {
      const a = await fetchApplication(id);
      if (!alive) return;
      box.innerHTML = detail(a);
      wire(a);
    } catch (e) {
      if (alive) note(e instanceof ApplyError ? e.message : "Something went wrong. Please try again.");
    }
  };

  const wire = (a: ReviewApplication): void => {
    const msg = box.querySelector<HTMLElement>("#review-msg")!;
    const say = (text: string, ok = false): void => {
      msg.textContent = text;
      msg.classList.toggle("is-ok", ok);
    };
    const busy = (on: boolean): void => box.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = on));
    const reject = box.querySelector<HTMLElement>("#review-reject");

    const decide = async (decision: "approve" | "reject", reason = ""): Promise<void> => {
      busy(true);
      say(decision === "approve" ? "Creating the account and emailing the username…" : "Sending the rejection…");
      try {
        await decideApplication(a.id, decision, reason);
        await load();
        const done = box.querySelector<HTMLElement>("#review-msg");
        if (done) {
          done.textContent = decision === "approve" ? "Accepted. The applicant was emailed their admin username." : "Rejected. The applicant was emailed the reason.";
          done.classList.add("is-ok");
        }
      } catch (e) {
        busy(false);
        say(e instanceof ApplyError ? e.message : "Something went wrong. Please try again.");
      }
    };

    box.querySelector("[data-accept]")?.addEventListener("click", () => {
      if (window.confirm(`Accept ${a.name}? This creates their admin account and emails them the username.`)) void decide("approve");
    });
    box.querySelector("[data-reject-open]")?.addEventListener("click", () => {
      reject!.hidden = false;
      box.querySelector<HTMLElement>("#review-actions")!.hidden = true;
      box.querySelector<HTMLTextAreaElement>("#review-reason")!.focus();
    });
    box.querySelector("[data-reject-cancel]")?.addEventListener("click", () => {
      reject!.hidden = true;
      box.querySelector<HTMLElement>("#review-actions")!.hidden = false;
      say("");
    });
    box.querySelector("[data-reject-send]")?.addEventListener("click", () => {
      const reason = box.querySelector<HTMLTextAreaElement>("#review-reason")!.value.trim();
      if (reason.length < 5) return say("Please write a short reason, so the applicant knows what to fix.");
      void decide("reject", reason);
    });
  };

  void load();
  return () => {
    alive = false;
  };
};
