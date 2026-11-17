import { detailsTable, esc, slotLabels } from "./mail";
import type { DocLink } from "./mail";
import type { Application } from "./validate";

// The pages you see when you open the review link from the email.

const shell = (title: string, body: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · Daktarly</title>
<style>
  body{margin:0;padding:24px;background:#f8f6f0;font-family:Arial,Helvetica,sans-serif;color:#3b3d42;line-height:1.5}
  main{max-width:660px;margin:0 auto;background:#fff;padding:32px;border:1px solid #ded8c8}
  h1{margin:0 0 16px;font-size:26px;font-weight:400;color:#3f5a4b}
  .logo{margin:0 0 4px;font-size:22px}
  button{font:inherit;font-weight:bold;border:0;padding:14px 26px;cursor:pointer}
  .ok{background:#3f5a4b;color:#fff}.no{background:#fff;color:#3f5a4b;border:1px solid #3f5a4b}
  textarea{width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #c9b6c0;margin:6px 0 14px}
  a{color:#3f5a4b}.muted{color:#8a8c91;font-size:13px}.box{background:#f1ede3;padding:14px 18px;margin:16px 0}
  .code{font-family:Consolas,monospace;font-size:20px;font-weight:bold;letter-spacing:1px}
</style></head><body><main><p class="logo">Daktarly</p>${body}</main></body></html>`;

export const messagePage = (title: string, text: string): string => shell(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>`);

export const reviewPage = (a: Application, reference: string, links: DocLink[], id: string, token: string, postUrl: string): string =>
  shell(
    "Review application",
    `<h1>Review application</h1>
     <p class="muted">Reference ${esc(reference)}. Check the details and open each document before you decide.</p>
     ${detailsTable(a)}
     <h2 style="font-size:16px;margin:22px 0 6px;">Documents</h2>
     <ul>${links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(slotLabels[l.doc.slot] ?? l.doc.slot)}</a> <span class="muted">(${esc(l.doc.filename || l.doc.format)})</span></li>`).join("")}</ul>
     <form method="post" action="${esc(postUrl)}" style="margin-top:26px;">
       <input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="t" value="${esc(token)}">
       <label class="muted" for="reason">If you reject: a short reason for the applicant (optional)</label>
       <textarea id="reason" name="reason" rows="2" maxlength="300"></textarea>
       <button class="ok" type="submit" name="action" value="approve">Approve and send login details</button>
       <button class="no" type="submit" name="action" value="reject">Reject</button>
     </form>
     <p class="muted" style="margin-top:20px;">Approving creates the account right now and emails ${esc(a.email)} a username and a temporary passcode.</p>`,
  );

export const approvedPage = (a: Application, emailed: boolean, passcode: string): string =>
  shell(
    "Approved",
    emailed
      ? `<h1>Approved</h1><p>${esc(a.name)} now has an account. The login details were emailed to ${esc(a.email)}.</p>`
      : `<h1>Approved, but the email failed</h1>
         <p>${esc(a.name)} now has an account, but the email to ${esc(a.email)} could not be sent. Please send these details yourself, then close this page. They are shown only once.</p>
         <div class="box"><div class="muted">Username</div><b>${esc(a.email)}</b><div class="muted" style="margin-top:10px;">Temporary passcode</div><span class="code">${esc(passcode)}</span></div>`,
  );

export const rejectedPage = (a: Application, emailed: boolean): string =>
  shell("Rejected", `<h1>Rejected</h1><p>The application of ${esc(a.name)} was rejected.${emailed ? ` ${esc(a.email)} was told by email.` : " The email to the applicant could not be sent."}</p>`);
