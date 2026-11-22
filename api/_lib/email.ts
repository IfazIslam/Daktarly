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
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const ACCENT = "#3f5a4b";

const layout = (title: string, body: string, subtitle?: string): string => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:32px 16px;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#212a26;-webkit-font-smoothing:antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="table-layout:fixed;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background-color:#ffffff;border-radius:18px;border:1px solid #dce5e0;box-shadow:0 12px 36px rgba(39,59,48,0.07);overflow:hidden;">
          
          <!-- Modern Header Banner -->
          <tr>
            <td style="padding:32px 36px 28px;background:linear-gradient(135deg, #3f5a4b 0%, #273b30 100%);color:#ffffff;text-align:left;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td>
                    <div style="display:inline-block;padding:4px 12px;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.25);border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#ffffff;margin-bottom:10px;">
                      Daktarly Health
                    </div>
                    <h1 style="margin:0;font-size:25px;font-weight:800;letter-spacing:-0.03em;line-height:1.2;color:#ffffff;">
                      ${esc(title)}
                    </h1>
                    ${subtitle ? `<p style="margin:6px 0 0;font-size:14px;color:rgba(255,255,255,0.85);line-height:1.4;">${esc(subtitle)}</p>` : ""}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding:34px 36px 28px;color:#2d3a33;font-size:15px;line-height:1.65;">
              ${body}
            </td>
          </tr>

          <!-- Modern Branded Footer -->
          <tr>
            <td style="padding:24px 36px;background-color:#f8faf9;border-top:1px solid #eaf0ec;text-align:center;">
              <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#3f5a4b;letter-spacing:-0.01em;">
                Daktarly Platform
              </p>
              <p style="margin:0 0 10px;font-size:12px;color:#7a8a81;line-height:1.5;">
                Modern healthcare appointments, queues, and clinic workflows.
              </p>
              <p style="margin:0;font-size:11px;color:#9baba3;">
                &copy; ${new Date().getFullYear()} Daktarly. All rights reserved. &bull; Automated notification &bull; Please do not reply directly.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const button = (label: string, href: string): string =>
  `<div style="margin:26px 0 20px;text-align:left;">
     <a href="${esc(href)}" style="display:inline-block;padding:13px 30px;background:linear-gradient(135deg, #3f5a4b 0%, #273b30 100%);color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;border-radius:999px;box-shadow:0 6px 18px rgba(39,59,48,0.25);letter-spacing:0.01em;">
       ${esc(label)} &rarr;
     </a>
   </div>`;

const row = (label: string, value: string): string =>
  `<tr>
     <td style="padding:10px 14px 10px 0;color:#687d72;font-size:13px;font-weight:600;vertical-align:top;white-space:nowrap;border-bottom:1px solid #eef3f0;">${esc(label)}</td>
     <td style="padding:10px 0;vertical-align:top;color:#1c2922;font-weight:500;border-bottom:1px solid #eef3f0;">${esc(value) || "-"}</td>
   </tr>`;

// To someone who forgot their password: a 6-digit code to type on the website.
export const resetCodeEmail = (code: string, minutes: number): Omit<Message, "to"> => ({
  subject: "Your Daktarly verification code",
  text: `Reset your password\n\nWe received a request to reset the password of your Daktarly account. Enter this code on the website to choose a new password:\n\n${code}\n\nThis code expires in ${minutes} minutes and works once.\n\nNever share this code with anyone. Daktarly staff will never ask you for it.\n\nIf you did not ask to reset your password, you can ignore this email. Your password will not change.\n\nDaktarly`,
  html: layout(
    "Reset your password",
    `<p style="margin:0 0 16px;line-height:1.65;font-size:15px;">We received a request to reset the password for your Daktarly account. Use the one-time security code below to proceed:</p>
     <div style="margin:26px 0;padding:24px 20px;background:linear-gradient(180deg, #f0f7f3 0%, #e6f1eb 100%);border:2px dashed #3f5a4b;border-radius:14px;text-align:center;">
       <div style="font-size:12px;font-weight:750;letter-spacing:0.08em;text-transform:uppercase;color:#3f5a4b;margin-bottom:8px;">One-Time Verification Code</div>
       <div style="font-size:42px;line-height:1.1;font-weight:800;letter-spacing:12px;color:#273b30;font-family:Consolas, Monaco, 'Courier New', monospace;padding-left:12px;">${esc(code)}</div>
       <div style="font-size:12px;color:#687d72;margin-top:10px;">Expires in <b>${minutes} minutes</b> &bull; Single-use only</div>
     </div>
     <div style="padding:14px 18px;background:#fbfbfb;border-left:4px solid #3f5a4b;border-radius:6px;margin:20px 0 24px;">
       <p style="margin:0;font-size:13px;line-height:1.6;color:#33423a;">
         <strong style="color:#273b30;">Security reminder:</strong> Never share this code with anyone. Daktarly support or staff will never request this code.
       </p>
     </div>
     <p style="margin:0;font-size:13px;line-height:1.6;color:#83938b;">If you did not make this request, you can safely ignore this email. Your account credentials remain secure.</p>`,
    "Account Security & Verification",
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

// To the Daktarly administrator: everything the applicant filled in, links to their proof documents, and a button
// that goes to the admin review page.
export const applicationReviewEmail = (d: ReviewDetails): Omit<Message, "to"> => {
  const kindText = d.kind === "doctor" ? "Doctor" : "Hospital or clinic";
  const docsHtml = d.documents
    .map(
      (doc) =>
        `<div style="margin:0 0 10px;padding:12px 14px;background:#f5f8f6;border-radius:8px;border:1px solid #e3ede7;">
           <div style="font-weight:700;color:#273b30;margin-bottom:4px;font-size:13px;">${esc(doc.label)}</div>
           <div style="font-size:13px;">
             ${doc.urls.map((u, i) => `<a href="${esc(u)}" style="color:${ACCENT};font-weight:600;text-decoration:none;">View File ${i + 1}</a> &nbsp;(<a href="${esc(downloadUrl(u))}" style="color:#687d72;text-decoration:none;">download</a>)`).join(" &nbsp;|&nbsp; ")}
           </div>
         </div>`,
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
      `New ${kindText} Application`,
      `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin-bottom:24px;">${detailLines.map(([k, v]) => row(k, v)).join("")}</table>
       <h2 style="margin:24px 0 12px;font-size:16px;font-weight:800;color:#212a26;">Submitted Credentials & Documents</h2>
       <div style="margin-bottom:20px;">${docsHtml}</div>
       ${button("Review Application & Decide", d.reviewUrl)}
       <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
         Admin sign-in required. You can review all documents and approve or reject this provider.
       </p>`,
      "Admin Verification Queue",
    ),
  };
};

// To the applicant: we have it.
export const applicationReceivedEmail = (name: string): Omit<Message, "to"> => ({
  subject: "We received your Daktarly application",
  text: `Thank you, ${name}.\n\nWe received your application and documents. Our team will check them and email you at this address with the result, usually within a few working days.\n\nDaktarly`,
  html: layout(
    "Application Received",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <p style="margin:0 0 16px;line-height:1.65;font-size:15px;">
       Thank you for submitting your application to join the Daktarly healthcare network. We have successfully received your credentials and supporting documents.
     </p>
     <div style="margin:22px 0;padding:20px;background:#f4f8f5;border-left:4px solid #3f5a4b;border-radius:8px;">
       <div style="font-weight:750;color:#273b30;margin-bottom:6px;font-size:14px;">What happens next?</div>
       <p style="margin:0;font-size:13px;line-height:1.6;color:#45564c;">
         Our compliance desk will verify your council registration and uploaded paperwork. You will receive an email confirmation as soon as verification concludes, typically within 24–48 working hours.
       </p>
     </div>
     <p style="margin:0;font-size:13px;line-height:1.6;color:#85968e;">
       If you need to supplement any information, you may reply through our verification support.
     </p>`,
    "Verification Status Update",
  ),
});

// To the applicant after approval: a congratulation, the admin username (no password; they choose one on first log in)
// and the steps from the first log in to a public profile.
export const applicationApprovedEmail = (name: string, username: string, loginUrl: string): Omit<Message, "to"> => ({
  subject: "🎉 Congratulations, your Daktarly application is approved!",
  text: `Congratulations, ${name}!\n\nYour application was checked and approved. Welcome to Daktarly.\n\nYour admin username:\n\n${username}\n\nThis username is not a password. You choose your own password the first time you log in.\n\nHow to get in:\n1. Open ${loginUrl}\n2. Copy the username above, paste it into the Username box and press Continue.\n3. Create a password only you know, then press "Create password and log in".\n4. You land in your panel. Follow the short steps there: an optional photo, your details, and where and when you see patients.\n5. When you save, your profile goes live and patients can find and book you.\n\nFrom then on, log in with your username and your password. Keep your username private. Daktarly staff will never ask you for your password.\n\nDaktarly`,
  html: layout(
    "Welcome to Daktarly!",
    `<div style="display:inline-block;padding:5px 14px;background:#e2f4ea;border:1px solid #b7e3cc;border-radius:999px;font-size:12px;font-weight:750;color:#1c693a;margin-bottom:16px;">
       ✓ Application Approved & Verified
     </div>
     <p style="margin:0 0 16px;line-height:1.65;font-size:16px;">
       Congratulations, <b>${esc(name)}</b>! Your medical credentials and documentation have been reviewed and approved by the Daktarly verification team.
     </p>
     <div style="margin:24px 0;padding:24px;background:linear-gradient(180deg, #f0f7f3 0%, #e6f1eb 100%);border:1px solid #cfe0d7;border-radius:14px;text-align:center;">
       <div style="font-size:12px;font-weight:750;letter-spacing:0.06em;text-transform:uppercase;color:#3f5a4b;margin-bottom:6px;">Your Dedicated Admin Username</div>
       <div style="font-size:28px;line-height:1.2;font-weight:800;letter-spacing:2px;color:#273b30;font-family:Consolas, Monaco, 'Courier New', monospace;">${esc(username)}</div>
       <p style="margin:8px 0 0;font-size:12px;color:#607369;">
         This is your login identifier. You will set your secure permanent password upon first log in.
       </p>
     </div>
     
     <p style="margin:24px 0 12px;font-weight:750;font-size:15px;color:#212a26;">Getting started in 5 simple steps:</p>
     <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="font-size:14px;line-height:1.6;margin-bottom:20px;">
       <tr>
         <td style="padding:6px 12px 6px 0;vertical-align:top;width:28px;">
           <div style="width:24px;height:24px;border-radius:50%;background:#3f5a4b;color:#ffffff;font-size:12px;font-weight:700;line-height:24px;text-align:center;">1</div>
         </td>
         <td style="padding:6px 0;vertical-align:middle;color:#33423a;">
           Click the button below to open the secure Staff Portal.
         </td>
       </tr>
       <tr>
         <td style="padding:6px 12px 6px 0;vertical-align:top;">
           <div style="width:24px;height:24px;border-radius:50%;background:#3f5a4b;color:#ffffff;font-size:12px;font-weight:700;line-height:24px;text-align:center;">2</div>
         </td>
         <td style="padding:6px 0;vertical-align:middle;color:#33423a;">
           Paste your admin username <b>${esc(username)}</b> and press <b>Continue</b>.
         </td>
       </tr>
       <tr>
         <td style="padding:6px 12px 6px 0;vertical-align:top;">
           <div style="width:24px;height:24px;border-radius:50%;background:#3f5a4b;color:#ffffff;font-size:12px;font-weight:700;line-height:24px;text-align:center;">3</div>
         </td>
         <td style="padding:6px 0;vertical-align:middle;color:#33423a;">
           Create a strong, unique password and confirm your setup.
         </td>
       </tr>
       <tr>
         <td style="padding:6px 12px 6px 0;vertical-align:top;">
           <div style="width:24px;height:24px;border-radius:50%;background:#3f5a4b;color:#ffffff;font-size:12px;font-weight:700;line-height:24px;text-align:center;">4</div>
         </td>
         <td style="padding:6px 0;vertical-align:middle;color:#33423a;">
           Set up your profile, chamber consultation fees, visiting slots, and cover banner.
         </td>
       </tr>
       <tr>
         <td style="padding:6px 12px 6px 0;vertical-align:top;">
           <div style="width:24px;height:24px;border-radius:50%;background:#3f5a4b;color:#ffffff;font-size:12px;font-weight:700;line-height:24px;text-align:center;">5</div>
         </td>
         <td style="padding:6px 0;vertical-align:middle;color:#33423a;">
           Publish your profile to start receiving direct patient bookings and queue management!
         </td>
       </tr>
     </table>

     ${button("Access Staff Portal & Set Password", loginUrl)}

     <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
       Keep your login credentials confidential. Daktarly staff will never contact you asking for your password.
     </p>`,
    "Official Approval & Welcome",
  ),
});

// To a doctor: a hospital would like to list them. They decide inside their Daktarly panel.
export const doctorInviteEmail = (
  name: string,
  hospital: string,
  area: string,
  panelUrl: string,
): Omit<Message, "to"> => ({
  subject: `${hospital} invited you to join on Daktarly`,
  text: `Hello ${name},\n\n${hospital}${area ? ` (${area})` : ""} would like to list you as one of its doctors on Daktarly.\n\nNothing changes until you say yes. Log in to your doctor panel to approve or decline:\n${panelUrl}\n\nIf you approve, you appear on the hospital's doctors page and your profile shows the hospital's name. You can leave the hospital later from your Admin panel.\n\nIf you do not know this hospital, just decline or ignore this email.\n\nDaktarly`,
  html: layout(
    "Hospital Affiliation Invitation",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <p style="margin:0 0 18px;line-height:1.65;font-size:15px;">
       <b>${esc(hospital)}</b>${area ? ` (${esc(area)})` : ""} has extended an invitation to list you on their official facility profile on Daktarly.
     </p>
     <div style="margin:20px 0;padding:18px 22px;background:#f0f7f3;border-radius:12px;border:1px solid #d4e5dc;">
       <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#273b30;">What this means for you:</p>
       <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;color:#45564c;">
         <li>Your profile will display the hospital chamber address and visiting schedule.</li>
         <li>Patients visiting the hospital's page can book appointments directly with you.</li>
         <li>Nothing changes until you approve; you maintain full autonomy and can un-link at any time.</li>
       </ul>
     </div>
     ${button("Review & Respond to Invitation", panelUrl)}
     <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
       If you do not recognize this medical facility or wish to decline, simply disregard or reject the invite from your panel.
     </p>`,
    "Doctor Network Invitation",
  ),
});

// To a patient when they become the next in line: it is their turn.
export const patientYourTurnEmail = (name: string, doctor: string, token: number, appointmentUrl: string): Omit<Message, "to"> => ({
  subject: `🔔 It's your turn with Dr. ${doctor} (Token #${token})`,
  text: `Hello ${name},\n\nYou are next in line for your appointment with Dr. ${doctor} (token #${token}). Please come to the doctor's room now.\n\nYou can follow your appointment here:\n${appointmentUrl}\n\nDaktarly`,
  html: layout(
    "It's Your Turn Now!",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <div style="margin:20px 0 24px;padding:24px;background:linear-gradient(135deg, #3f5a4b 0%, #273b30 100%);color:#ffffff;border-radius:14px;text-align:center;box-shadow:0 8px 24px rgba(39,59,48,0.22);">
       <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.85);margin-bottom:6px;">Now Calling Token</div>
       <div style="font-size:46px;line-height:1.1;font-weight:800;letter-spacing:1px;color:#ffffff;margin-bottom:8px;">#${token}</div>
       <div style="font-size:15px;color:rgba(255,255,255,0.92);font-weight:600;">Dr. ${esc(doctor)}'s Consultation Room</div>
     </div>
     <p style="margin:0 0 16px;line-height:1.65;font-size:15px;color:#2d3a33;">
       You are <b>next in line</b>. Please make your way to the consultation room now so the doctor can attend to you promptly.
     </p>
     ${button("Track Live Appointment Status", appointmentUrl)}
     <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
       Your consultation details and digital prescription will appear on your Daktarly patient dashboard following your visit.
     </p>`,
    "Live Queue Notification",
  ),
});

// To a patient when 5 patients are left ahead of them in queue: reminder to head to clinic.
export const patient5AheadReminderEmail = (
  name: string,
  doctor: string,
  token: number,
  hospital: string,
  area: string,
  estimatedMinutes: number,
  appointmentUrl: string,
): Omit<Message, "to"> => ({
  subject: `⏳ 5 patients ahead of you: Dr. ${doctor} (Token #${token})`,
  text: `Hello ${name},\n\nYou have 5 patients ahead of you for your consultation with Dr. ${doctor} (Token #${token}) at ${hospital}, ${area}.\n\nEstimated wait time: ~${estimatedMinutes} minutes.\nWe recommend heading to the clinic now so you arrive comfortably on time.\n\nTrack your live queue position here:\n${appointmentUrl}\n\nDaktarly`,
  html: layout(
    "5 Patients Ahead of Your Turn",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <div style="margin:20px 0 24px;padding:22px 24px;background:linear-gradient(135deg, #3f5a4b 0%, #273b30 100%);color:#ffffff;border-radius:14px;text-align:center;box-shadow:0 8px 24px rgba(39,59,48,0.22);">
       <div style="font-size:12px;font-weight:750;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.85);margin-bottom:6px;">Your Queue Status</div>
       <div style="font-size:38px;line-height:1.15;font-weight:800;letter-spacing:1px;color:#ffffff;margin-bottom:6px;">Token #${token}</div>
       <div style="font-size:15px;color:rgba(255,255,255,0.92);font-weight:600;">5 Patients Ahead &bull; Est. ~${estimatedMinutes} mins remaining</div>
     </div>
     <p style="margin:0 0 16px;line-height:1.65;font-size:15px;color:#2d3a33;">
       Your consultation with <b>Dr. ${esc(doctor)}</b> at <b>${esc(hospital)}</b> (${esc(area)}) is approaching. 
       There are now exactly <b>5 patients ahead of you</b> in line.
     </p>
     <div style="margin:18px 0;padding:16px 20px;background:#f0f7f3;border-left:4px solid #3f5a4b;border-radius:8px;">
       <strong style="color:#273b30;font-size:14px;">Departure Recommendation:</strong>
       <p style="margin:4px 0 0;font-size:13px;line-height:1.55;color:#45564c;">
         Please begin heading to the clinic now to allow time for registration and avoid clinic waiting room delays.
       </p>
     </div>
     ${button("Track Live Appointment & Token Queue", appointmentUrl)}
     <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
       This is an automated queue notification sent by the Daktarly Queue System.
     </p>`,
    "Queue Reminder Notice",
  ),
});

// To a patient 1 day before their scheduled appointment date.
export const patient1DayBeforeReminderEmail = (
  name: string,
  doctor: string,
  token: number,
  dateFormatted: string,
  sessionName: string,
  timeWindow: string,
  hospital: string,
  area: string,
  fee: number,
  estimatedTurn: string,
  appointmentUrl: string,
): Omit<Message, "to"> => ({
  subject: `📅 Reminder: Appointment Tomorrow with Dr. ${doctor} (Token #${token})`,
  text: `Hello ${name},\n\nThis is a reminder that your appointment with Dr. ${doctor} is scheduled for tomorrow, ${dateFormatted} during the ${sessionName} session (${timeWindow}) at ${hospital}, ${area}.\n\nYour Token: #${token}\nEstimated Turn Time: ~${estimatedTurn}\nConsultation Fee: ৳${fee}\n\nView or reschedule your appointment:\n${appointmentUrl}\n\nDaktarly`,
  html: layout(
    "Appointment Tomorrow",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <p style="margin:0 0 16px;line-height:1.65;font-size:15px;color:#2d3a33;">
       This is a friendly reminder that you have a doctor consultation scheduled for <b>tomorrow, ${esc(dateFormatted)}</b>.
     </p>
     <div style="margin:20px 0 24px;padding:22px;background:#f4f8f5;border:1px solid #d4e5dc;border-radius:14px;">
       <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="font-size:14px;line-height:1.6;">
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;width:120px;">Doctor</td>
           <td style="padding:6px 0;color:#1e3d30;font-weight:750;">Dr. ${esc(doctor)}</td>
         </tr>
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;">Your Token</td>
           <td style="padding:6px 0;color:#1e3d30;font-weight:800;font-size:16px;">#${token}</td>
         </tr>
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;">Date &amp; Session</td>
           <td style="padding:6px 0;color:#2d3a33;">${esc(dateFormatted)} &bull; ${esc(sessionName)} (${esc(timeWindow)})</td>
         </tr>
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;">Estimated Turn</td>
           <td style="padding:6px 0;color:#273b30;font-weight:750;">~${esc(estimatedTurn)} (AI Queue Pacing)</td>
         </tr>
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;">Location</td>
           <td style="padding:6px 0;color:#2d3a33;">${esc(hospital)}, ${esc(area)}</td>
         </tr>
         <tr>
           <td style="padding:6px 12px 6px 0;color:#607369;font-weight:600;">Consultation Fee</td>
           <td style="padding:6px 0;color:#2d3a33;">৳${fee.toLocaleString("en")} (Payable directly at the clinic)</td>
         </tr>
       </table>
     </div>
     ${button("View Appointment Details & Live Status", appointmentUrl)}
     <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
       Need to reschedule or cancel? You can manage your booking online up to 2 hours before the session starts.
     </p>`,
    "1-Day Advance Reminder",
  ),
});

// To the applicant after rejection, with the reason the administrator wrote.
export const applicationRejectedEmail = (name: string, reason: string, applyUrl: string): Omit<Message, "to"> => ({
  subject: "About your Daktarly application",
  text: `Hello ${name},\n\nThank you for applying. We could not approve your application this time.\n\nReason:\n${reason}\n\nYou are welcome to apply again with corrected or clearer documents:\n${applyUrl}\n\nDaktarly`,
  html: layout(
    "About your application",
    `<p style="margin:0 0 14px;line-height:1.65;font-size:15px;">Hello <b>${esc(name)}</b>,</p>
     <p style="margin:0 0 16px;line-height:1.65;font-size:15px;">
       Thank you for applying. We could not approve your application at this time.
     </p>
     <div style="margin:20px 0 24px;padding:20px;background:#fef7f6;border:1px solid #f2d1ce;border-radius:12px;">
       <div style="font-weight:750;color:#a8322d;font-size:13px;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px;">Reason Provided:</div>
       <div style="font-size:14px;line-height:1.65;color:#4a2b29;white-space:pre-wrap;">${esc(reason)}</div>
     </div>
     <p style="margin:0 0 6px;line-height:1.65;font-size:14px;color:#45564c;">
       You are welcome to apply again with corrected or clearer documents.
     </p>
     ${button("Apply Again", applyUrl)}`,
    "Application Status",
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
        `<div style="margin:0 0 14px;padding:12px 16px;background:#f9fbf9;border:1px solid #e2ece6;border-radius:8px;font-size:13px;line-height:1.5;">
           <div style="font-weight:750;color:#273b30;margin-bottom:4px;">${i + 1}. ${esc(r.date)}</div>
           <div style="color:#a8322d;font-weight:600;margin-bottom:4px;">${r.reasons.map((x) => esc(x)).join(" &bull; ")}</div>
           ${r.note ? `<div style="color:#576b61;font-style:italic;">Patient note: "${esc(r.note)}"</div>` : ""}
         </div>`,
    )
    .join("");
  return {
    subject: `⚠️ Action Required: ${d.doctorName} reached ${d.count} patient reports`,
    text: `${d.doctorName} has now been reported by ${d.count} patients (alert every ${d.threshold} reports).\n\nReports, newest first:\n${reportText}\n\nOpen the doctor's page to see the reports, the reviews and how this doctor treats patients, then choose a warning (1 day), a 30 day ban or removal (log in as an administrator first):\n${d.profileUrl}\n`,
    html: layout(
      "Doctor Conduct Alert",
      `<div style="margin:0 0 20px;padding:16px 20px;background:#fff8f6;border-left:4px solid #e05345;border-radius:8px;">
         <p style="margin:0;font-size:15px;line-height:1.6;color:#3d2422;">
           Doctor <b>${esc(d.doctorName)}</b> has accumulated <b>${d.count}</b> patient incident reports (alert threshold: ${d.threshold}).
         </p>
       </div>
       <h2 style="margin:24px 0 12px;font-size:16px;font-weight:800;color:#212a26;">Recent Patient Reports (Newest First)</h2>
       ${reportHtml}
       ${button("Review Doctor Profile & Take Action", d.profileUrl)}
       <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#85968e;">
         Requires administrator authentication. You can issue a formal 1-day warning, temporary 30-day suspension, or permanent de-listing.
       </p>`,
      "Quality & Trust Administration",
    ),
  };
};
