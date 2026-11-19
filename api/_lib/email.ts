import nodemailer from "nodemailer";

// The emails Daktarly sends, and the sender. Gmail with an app password is used for now (free, sends to anyone,
// about 500 emails a day). Later this can point at a business address or another mail service.

export interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const ACCENT = "#3f5a4b";

const layout = (title: string, body: string): string => `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f8f6f0;font-family:Arial,Helvetica,sans-serif;color:#3b3d42;">
<div style="max-width:620px;margin:0 auto;background:#ffffff;padding:32px;border:1px solid #ded8c8;">
  <p style="margin:0 0 4px;font-size:22px;letter-spacing:-0.5px;">Daktarly</p>
  <h1 style="margin:0 0 20px;font-size:24px;font-weight:400;color:${ACCENT};">${esc(title)}</h1>
  ${body}
  <p style="margin:28px 0 0;font-size:12px;color:#8a8c91;">This message was sent by Daktarly.</p>
</div></body></html>`;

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

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`The server setting ${name} is missing. Add it in Vercel > Settings > Environment Variables.`);
  return value;
};

export const sendMail = async (m: Message): Promise<void> => {
  const user = need("GMAIL_USER");
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass: need("GMAIL_APP_PASSWORD").replace(/\s+/g, "") } });
  // The name people see is "Daktarly". Gmail still uses the account's own address behind that name.
  await transport.sendMail({ from: { name: process.env.MAIL_FROM_NAME || "Daktarly", address: user }, ...m });
};

// ---------- Doctor and hospital applications ----------

const row = (label: string, value: string): string =>
  `<tr><td style="padding:6px 12px 6px 0;color:#8a8c91;vertical-align:top;white-space:nowrap;">${esc(label)}</td><td style="padding:6px 0;vertical-align:top;">${esc(value) || "-"}</td></tr>`;

const button = (label: string, href: string): string =>
  `<p style="margin:24px 0;"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;background:${ACCENT};color:#ffffff;text-decoration:none;font-size:15px;">${esc(label)}</a></p>`;

export interface ReviewDetails {
  kind: "doctor" | "hospital";
  name: string;
  contact: string;
  email: string;
  phone: string;
  area: string;
  regno: string;
  message: string;
  extra: [string, string][]; // the doctor or hospital specific fields, label and value
  documents: { label: string; urls: string[] }[];
  reviewUrl: string;
}

// The same Cloudinary file as a download. Some browsers (for example Firefox based ones) can hang on the built-in
// PDF viewer, so every "Open file" link has a "download" link next to it.
const downloadUrl = (u: string): string => (u.includes("/upload/fl_attachment/") ? u : u.replace("/upload/", "/upload/fl_attachment/"));

// To the Daktarly administrator: everything the applicant sent, and a button to the review page.
export const applicationReviewEmail = (d: ReviewDetails): Omit<Message, "to"> => {
  const kindText = d.kind === "doctor" ? "Doctor" : "Hospital or clinic";
  const docsHtml = d.documents
    .map(
      (doc) =>
        `<p style="margin:0 0 8px;"><b>${esc(doc.label)}</b><br>${doc.urls.map((u, i) => `<a href="${esc(u)}" style="color:${ACCENT};">Open file ${i + 1}</a> (<a href="${esc(downloadUrl(u))}" style="color:${ACCENT};">download</a>)`).join(" &nbsp;|&nbsp; ")}</p>`,
    )
    .join("");
  const docsText = d.documents.map((doc) => `${doc.label}:\n${doc.urls.map((u) => `  ${u}`).join("\n")}`).join("\n");
  const detailLines: [string, string][] = [
    ["Registering as", kindText],
    ["Name", d.name],
    ["Contact person", d.contact],
    ["Email", d.email],
    ["Phone", d.phone],
    ["Area", d.area],
    [d.kind === "doctor" ? "BMDC number" : "Licence number", d.regno],
    ...d.extra,
    ["Message", d.message],
  ];
  return {
    subject: `New ${kindText.toLowerCase()} application: ${d.name}`,
    text: `New ${kindText.toLowerCase()} application\n\n${detailLines.map(([k, v]) => `${k}: ${v || "-"}`).join("\n")}\n\nDocuments\n${docsText}\n\nReview and decide (log in as an administrator first):\n${d.reviewUrl}\n`,
    html: layout(
      `New ${kindText.toLowerCase()} application`,
      `<table style="border-collapse:collapse;font-size:14px;line-height:1.5;">${detailLines.map(([k, v]) => row(k, v)).join("")}</table>
       <h2 style="margin:24px 0 10px;font-size:16px;font-weight:700;">Documents</h2>
       <div style="font-size:14px;line-height:1.5;">${docsHtml}</div>
       ${button("Review and decide", d.reviewUrl)}
       <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">You will be asked to log in with your administrator account, then you can accept or reject this application.</p>`,
    ),
  };
};

// To the applicant: we have it.
export const applicationReceivedEmail = (name: string): Omit<Message, "to"> => ({
  subject: "We received your Daktarly application",
  text: `Thank you, ${name}.\n\nWe received your application and documents. Our team will check them and email you at this address with the result, usually within a few working days.\n\nDaktarly`,
  html: layout(
    "We received your application",
    `<p style="margin:0 0 12px;line-height:1.6;">Thank you, ${esc(name)}.</p>
     <p style="margin:0 0 12px;line-height:1.6;">We received your application and documents. Our team will check them and email you at this address with the result, usually within a few working days.</p>`,
  ),
});

// To the applicant after approval: a congratulation, the admin username (no password; they choose one on first log in)
// and the steps from the first log in to a public profile.
export const applicationApprovedEmail = (name: string, username: string, loginUrl: string): Omit<Message, "to"> => ({
  subject: "Congratulations, your Daktarly application is approved",
  text: `Congratulations, ${name}!\n\nYour application was checked and approved. Welcome to Daktarly.\n\nYour admin username:\n\n${username}\n\nThis username is not a password. You choose your own password the first time you log in.\n\nHow to get in:\n1. Open ${loginUrl}\n2. Copy the username above, paste it into the Username box and press Continue.\n3. Create a password only you know, then press "Create password and log in".\n4. You land in your panel. Follow the short steps there: an optional photo, your details, and where and when you see patients.\n5. When you save, your profile goes live and patients can find and book you.\n\nFrom then on, log in with your username and your password. Keep your username private. Daktarly staff will never ask you for your password.\n\nDaktarly`,
  html: layout(
    "Congratulations, you are approved",
    `<p style="margin:0 0 12px;line-height:1.6;">Congratulations, ${esc(name)}! Your application was checked and approved. Welcome to Daktarly.</p>
     <p style="margin:0 0 6px;line-height:1.6;">Your admin username:</p>
     <div style="margin:12px 0 16px;padding:18px 24px;background:#f1ede3;border:1px solid #ded8c8;text-align:center;">
       <span style="font-size:24px;letter-spacing:2px;color:${ACCENT};font-family:Consolas,'Courier New',monospace;">${esc(username)}</span>
     </div>
     <p style="margin:0 0 16px;line-height:1.6;font-size:14px;color:#5b5d63;">This is not a password. You choose your own password the first time you log in.</p>
     <p style="margin:0 0 6px;line-height:1.6;"><b>How to get in</b></p>
     <ol style="margin:0 0 12px;padding-left:20px;line-height:1.7;">
       <li>Open the staff log in page with the button below.</li>
       <li>Copy the username above, paste it into the Username box and press <b>Continue</b>.</li>
       <li>Create a password only you know, then press <b>Create password and log in</b>.</li>
       <li>You land in your panel. Follow the short steps there: an optional photo, your details, and where and when you see patients.</li>
       <li>When you save, your profile goes live and patients can find and book you.</li>
     </ol>
     ${button("Open staff log in", loginUrl)}
     <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">From then on, log in with your username and your password. Keep your username private. Daktarly staff will never ask you for your password.</p>`,
  ),
});

// To a doctor: a hospital would like to list them. They decide inside their Daktarly panel.
export const doctorInviteEmail = (doctor: string, hospital: string, area: string, panelUrl: string): Omit<Message, "to"> => ({
  subject: `${hospital} would like to add you on Daktarly`,
  text: `Hello ${doctor},\n\n${hospital}${area ? ` (${area})` : ""} would like to list you as one of its doctors on Daktarly.\n\nNothing changes until you say yes. Log in to your doctor panel to approve or decline:\n${panelUrl}\n\nIf you approve, you will appear on the hospital's doctors page and your profile will show the hospital's name. You can leave the hospital later from your Admin panel.\n\nIf you do not know this hospital, just decline or ignore this email.\n\nDaktarly`,
  html: layout(
    "A hospital would like to add you",
    `<p style="margin:0 0 12px;line-height:1.6;">Hello ${esc(doctor)},</p>
     <p style="margin:0 0 16px;line-height:1.6;"><b>${esc(hospital)}</b>${area ? ` (${esc(area)})` : ""} would like to list you as one of its doctors on Daktarly.</p>
     <p style="margin:0 0 16px;line-height:1.6;">Nothing changes until you say yes. Log in to your doctor panel to approve or decline.</p>
     ${button("Review the invitation", panelUrl)}
     <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#8a8c91;">If you approve, you appear on the hospital's doctors page and your profile shows the hospital's name. You can leave the hospital later from your Admin panel.</p>
     <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">If you do not know this hospital, just decline or ignore this email.</p>`,
  ),
});

// To a patient when they become the next in line: it is their turn.
export const patientYourTurnEmail = (name: string, doctor: string, token: number, appointmentUrl: string): Omit<Message, "to"> => ({
  subject: `It is your turn with ${doctor}`,
  text: `Hello ${name},\n\nYou are next in line for your appointment with ${doctor} (token ${token}). Please come to the doctor's room now.\n\nYou can follow your appointment here:\n${appointmentUrl}\n\nDaktarly`,
  html: layout(
    "It is your turn",
    `<p style="margin:0 0 12px;line-height:1.6;">Hello ${esc(name)},</p>
     <p style="margin:0 0 16px;line-height:1.6;">You are <b>next in line</b> for your appointment with <b>${esc(doctor)}</b> (token <b>${token}</b>). Please come to the doctor's room now.</p>
     ${button("See your appointment", appointmentUrl)}
     <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">The time you spend with the doctor is recorded and shown in your dashboard.</p>`,
  ),
});

// To the applicant after rejection, with the reason the administrator wrote.
export const applicationRejectedEmail = (name: string, reason: string, applyUrl: string): Omit<Message, "to"> => ({
  subject: "About your Daktarly application",
  text: `Hello ${name},\n\nThank you for applying. We could not approve your application this time.\n\nReason:\n${reason}\n\nYou are welcome to apply again with corrected or clearer documents:\n${applyUrl}\n\nDaktarly`,
  html: layout(
    "About your application",
    `<p style="margin:0 0 12px;line-height:1.6;">Hello ${esc(name)},</p>
     <p style="margin:0 0 12px;line-height:1.6;">Thank you for applying. We could not approve your application this time.</p>
     <p style="margin:0 0 6px;line-height:1.6;"><b>Reason</b></p>
     <div style="margin:0 0 16px;padding:14px 18px;background:#f1ede3;border:1px solid #ded8c8;line-height:1.6;white-space:pre-wrap;">${esc(reason)}</div>
     <p style="margin:0 0 4px;line-height:1.6;">You are welcome to apply again with corrected or clearer documents.</p>
     ${button("Apply again", applyUrl)}`,
  ),
});

// ---------- Doctor conduct reports ----------

export interface ReportedDoctorDetails {
  doctorName: string;
  count: number;
  threshold: number;
  profileUrl: string;
  reports: { date: string; reasons: string[]; note: string }[]; // newest first
}

// To the Daktarly administrator when a doctor reaches the report limit: who, how many, what for, and a button to the
// doctor's page (where the reports, the reviews and the warn, ban and remove choices are).
export const doctorReportedEmail = (d: ReportedDoctorDetails): Omit<Message, "to"> => {
  const lines = d.reports.slice(0, 25);
  const reportText = lines.map((r, i) => `${i + 1}. ${r.date}: ${r.reasons.join("; ")}${r.note ? `\n   Patient's note: ${r.note}` : ""}`).join("\n");
  const reportHtml = lines
    .map(
      (r, i) =>
        `<p style="margin:0 0 12px;font-size:14px;line-height:1.5;"><b>${i + 1}. ${esc(r.date)}</b><br>${r.reasons.map((x) => esc(x)).join("<br>")}${r.note ? `<br><span style="color:#8a8c91;">Patient's note: ${esc(r.note)}</span>` : ""}</p>`,
    )
    .join("");
  return {
    subject: `${d.doctorName} has been reported ${d.count} times`,
    text: `${d.doctorName} has now been reported by ${d.count} patients (alert every ${d.threshold} reports).\n\nReports, newest first:\n${reportText}\n\nOpen the doctor's page to see the reports, the reviews and how this doctor treats patients, then choose a warning (1 day), a 30 day ban or removal (log in as an administrator first):\n${d.profileUrl}\n`,
    html: layout(
      "A doctor has been reported",
      `<p style="margin:0 0 16px;line-height:1.6;"><b>${esc(d.doctorName)}</b> has now been reported by <b>${d.count}</b> patients.</p>
       <h2 style="margin:20px 0 10px;font-size:16px;font-weight:700;">Reports, newest first</h2>
       ${reportHtml}
       ${button("Open the doctor's page", d.profileUrl)}
       <p style="margin:0;font-size:13px;line-height:1.6;color:#8a8c91;">Log in with your administrator account. At the bottom of the page you can read the reports and the reviews, then give a warning (1 day), ban for 30 days, or remove the doctor.</p>`,
    ),
  };
};
