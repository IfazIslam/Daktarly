import nodemailer from "nodemailer";
import type { Application, DocMeta } from "./validate";

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export interface Mailer {
  send: (m: Message) => Promise<void>;
}

// Sends through a Gmail account with an app password. Later this can point at business mail.
export const makeMailer = (user: string, pass: string): Mailer => {
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  return {
    send: async (m) => {
      await transport.sendMail({ from: `"Daktarly" <${user}>`, to: m.to, subject: m.subject, text: m.text, html: m.html, replyTo: m.replyTo });
    },
  };
};

// To someone who forgot their password: a 6-digit code to type on the website.
export const resetCodeEmail = (code: string, minutes: number): Omit<Message, "to"> => ({
  subject: "Your Daktarly password reset code",
  text: `Reset your password\n\nWe received a request to reset the password of your Daktarly account. Enter this code on the website to choose a new password:\n\n${code}\n\nThis code expires in ${minutes} minutes and works once.\n\nNever share this code with anyone. Daktarly staff will never ask you for it.\n\nIf you did not ask to reset your password, you can ignore this email. Your password will not change.\n\nDaktarly`,
  html: layout(
    "Reset your password",
    `<p style="margin:0 0 16px;line-height:1.6;">We received a request to reset the password of your Daktarly account. Enter this code on the website to choose a new password:</p>
     <div style="margin:24px 0;padding:22px 24px;background:#f1ede3;border:1px solid #ded8c8;text-align:center;">
       <h1 style="margin:0;padding-left:10px;font-size:46px;line-height:1.1;font-weight:400;letter-spacing:10px;color:${ACCENT};font-family:Consolas,'Courier New',monospace;">${esc(code)}</h1>
     </div>
     <p style="margin:0 0 12px;line-height:1.6;">This code expires in ${minutes} minutes and works once.</p>
     <p style="margin:0 0 12px;line-height:1.6;"><b>Never share this code with anyone.</b> Daktarly staff will never ask you for it.</p>
     <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">If you did not ask to reset your password, you can ignore this email. Your password will not change.</p>`,
  ),
});

export const slotLabels: Record<string, string> = {
  bmdc: "BMDC registration certificate",
  degrees: "Degree certificates",
  nid: "National ID or passport",
  chamber: "Chamber or appointment letter",
  photo: "Professional photo",
  licence: "Operating licence",
  trade: "Trade licence",
  contactid: "Contact person's national ID",
  doctorlist: "List of doctors",
};

export const kindLabel = (a: Pick<Application, "kind">): string => (a.kind === "doctor" ? "Doctor" : "Hospital or clinic");

const ACCENT = "#3f5a4b";

const layout = (title: string, body: string): string => `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f8f6f0;font-family:Arial,Helvetica,sans-serif;color:#3b3d42;">
<div style="max-width:620px;margin:0 auto;background:#ffffff;padding:32px;border:1px solid #ded8c8;">
  <p style="margin:0 0 4px;font-size:22px;letter-spacing:-0.5px;">Daktarly</p>
  <h1 style="margin:0 0 20px;font-size:24px;font-weight:400;color:${ACCENT};">${esc(title)}</h1>
  ${body}
  <p style="margin:28px 0 0;font-size:12px;color:#8a8c91;">This message was sent by Daktarly.</p>
</div></body></html>`;

const row = (label: string, value: unknown): string =>
  value === "" || value === null || value === undefined
    ? ""
    : `<tr><td style="padding:6px 16px 6px 0;color:#8a8c91;vertical-align:top;white-space:nowrap;">${esc(label)}</td><td style="padding:6px 0;">${esc(value)}</td></tr>`;

const button = (href: string, label: string): string =>
  `<p style="margin:24px 0;"><a href="${esc(href)}" style="display:inline-block;background:${ACCENT};color:#ffffff;text-decoration:none;padding:14px 26px;font-weight:bold;">${esc(label)}</a></p>`;

export const detailsTable = (a: Application): string => `<table style="border-collapse:collapse;font-size:14px;">
${row("Applying as", kindLabel(a))}${row("Name", a.name)}${row("Contact person", a.contact)}${row("Email", a.email)}${row("Phone", a.phone)}
${row(a.kind === "doctor" ? "BMDC number" : "Licence number", a.regno)}${row("Specialty", a.specialty)}${row("Degrees", a.degrees)}
${row("Years of experience", a.years)}${row("Practises at", a.places)}${row("Address", a.address)}${row("Number of doctors", a.doctorCount)}
${row("Website", a.website)}${row("Message", a.message)}
</table>`;

export const detailsText = (a: Application): string =>
  [
    `Applying as: ${kindLabel(a)}`,
    `Name: ${a.name}`,
    `Contact person: ${a.contact}`,
    `Email: ${a.email}`,
    `Phone: ${a.phone}`,
    `${a.kind === "doctor" ? "BMDC number" : "Licence number"}: ${a.regno}`,
    a.specialty && `Specialty: ${a.specialty}`,
    a.degrees && `Degrees: ${a.degrees}`,
    a.years !== null && `Years of experience: ${a.years}`,
    a.places && `Practises at: ${a.places}`,
    a.address && `Address: ${a.address}`,
    a.doctorCount !== null && `Number of doctors: ${a.doctorCount}`,
    a.website && `Website: ${a.website}`,
    a.message && `Message: ${a.message}`,
  ]
    .filter(Boolean)
    .join("\n");

export interface DocLink {
  doc: DocMeta;
  url: string;
}

// To you: a new application, with links to its documents and one button to review it.
export const ownerEmail = (a: Application, reference: string, links: DocLink[], reviewUrl: string): Omit<Message, "to"> => ({
  subject: `New ${a.kind === "doctor" ? "doctor" : "hospital"} application: ${a.name} (${reference})`,
  replyTo: a.email,
  text: `A new application is waiting for your decision (reference ${reference}).\n\n${detailsText(a)}\n\nDocuments:\n${links
    .map((l) => `- ${slotLabels[l.doc.slot] ?? l.doc.slot}: ${l.url}`)
    .join("\n")}\n\nReview and decide (approve or reject):\n${reviewUrl}\n\nNothing happens until you open that page and press a button. The link works once and expires in 14 days. Reply to this email to write to the applicant.`,
  html: layout(
    "New application to review",
    `<p style="margin:0 0 16px;">Reference <b>${esc(reference)}</b>. Check the details and the documents, then decide.</p>
     ${detailsTable(a)}
     <h2 style="margin:24px 0 8px;font-size:16px;">Documents</h2>
     <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.8;">${links
       .map((l) => `<li><a href="${esc(l.url)}" style="color:${ACCENT};">${esc(slotLabels[l.doc.slot] ?? l.doc.slot)}</a> <span style="color:#8a8c91;">(${esc(l.doc.filename || l.doc.format)})</span></li>`)
       .join("")}</ul>
     ${button(reviewUrl, "Review and decide")}
     <p style="margin:0;font-size:13px;color:#8a8c91;">Nothing happens until you open that page and press a button. The link works once and expires in 14 days. You can reply to this email to write to the applicant.</p>`,
  ),
});

// To the applicant: we got it.
export const receivedEmail = (a: Application, reference: string): Omit<Message, "to"> => ({
  subject: `We received your Daktarly application (${reference})`,
  text: `Hello ${a.contact},\n\nThank you for applying to join Daktarly as ${a.kind === "doctor" ? "a doctor" : "a hospital or clinic"}. Your reference is ${reference}.\n\nWe will check your details and documents. This usually takes a few working days. When your application is approved, we will email you a username and a temporary passcode so you can log in.\n\nIf you did not apply, you can ignore this email.\n\nDaktarly`,
  html: layout(
    "We received your application",
    `<p>Hello ${esc(a.contact)},</p>
     <p>Thank you for applying to join Daktarly as ${a.kind === "doctor" ? "a doctor" : "a hospital or clinic"}. Your reference is <b>${esc(reference)}</b>.</p>
     <p>We will check your details and documents. This usually takes a few working days. When your application is approved, we will email you a username and a temporary passcode so you can log in.</p>
     <p style="color:#8a8c91;font-size:13px;">If you did not apply, you can ignore this email.</p>`,
  ),
});

// To the applicant after approval: the login details.
export const credentialsEmail = (a: Application, passcode: string, loginUrl: string): Omit<Message, "to"> => ({
  subject: "Your Daktarly account is ready",
  text: `Hello ${a.contact},\n\nYour application was approved. Welcome to Daktarly!\n\nLog in here: ${loginUrl}\n\nUsername: ${a.email}\nTemporary passcode: ${passcode}\n\nThe first time you log in, you will be asked to choose your own password. Please do not share this passcode with anyone, and delete this email after you have changed it.\n\nIf you did not apply to Daktarly, please ignore this email.\n\nDaktarly`,
  html: layout(
    "Your account is ready",
    `<p>Hello ${esc(a.contact)},</p>
     <p>Your application was approved. Welcome to Daktarly!</p>
     <table style="border-collapse:collapse;font-size:15px;margin:16px 0;background:#f1ede3;padding:16px;">
       <tr><td style="padding:10px 18px 4px;color:#8a8c91;">Username</td></tr>
       <tr><td style="padding:0 18px 10px;font-weight:bold;">${esc(a.email)}</td></tr>
       <tr><td style="padding:10px 18px 4px;color:#8a8c91;">Temporary passcode</td></tr>
       <tr><td style="padding:0 18px 14px;font-weight:bold;font-family:Consolas,monospace;font-size:18px;letter-spacing:1px;">${esc(passcode)}</td></tr>
     </table>
     ${button(loginUrl, "Log in")}
     <p style="font-size:14px;">The first time you log in, you will be asked to choose your own password. Please do not share this passcode with anyone, and delete this email after you have changed it.</p>
     <p style="color:#8a8c91;font-size:13px;">If you did not apply to Daktarly, please ignore this email.</p>`,
  ),
});

export const rejectionEmail = (a: Application, reason: string): Omit<Message, "to"> => ({
  subject: "About your Daktarly application",
  text: `Hello ${a.contact},\n\nThank you for your interest in Daktarly. We are sorry, but we could not approve your application this time.${reason ? `\n\nReason: ${reason}` : ""}\n\nYou are welcome to apply again with clearer or more complete documents.\n\nDaktarly`,
  html: layout(
    "About your application",
    `<p>Hello ${esc(a.contact)},</p>
     <p>Thank you for your interest in Daktarly. We are sorry, but we could not approve your application this time.</p>
     ${reason ? `<p><b>Reason:</b> ${esc(reason)}</p>` : ""}
     <p>You are welcome to apply again with clearer or more complete documents.</p>`,
  ),
});
