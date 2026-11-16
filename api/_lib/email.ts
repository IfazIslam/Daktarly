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

const ACCENT = "#8e2352";

const layout = (title: string, body: string): string => `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f5f3ef;font-family:Arial,Helvetica,sans-serif;color:#3b3d42;">
<div style="max-width:620px;margin:0 auto;background:#ffffff;padding:32px;border:1px solid #e4d3dc;">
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
     <div style="margin:24px 0;padding:22px 24px;background:#f9f1f5;border:1px solid #e4d3dc;text-align:center;">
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
