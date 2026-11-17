import { randomBytes, randomInt } from "node:crypto";
import { HttpError } from "./http.js";

// Rules for doctor and hospital applications. The website checks the same things for the visitor's comfort,
// but only this server-side check counts: nobody can skip a document by calling the API directly.

export type Kind = "doctor" | "hospital";

export const DOC_SLOTS: Record<Kind, { id: string; label: string }[]> = {
  doctor: [
    { id: "bmdc", label: "BMDC registration certificate" },
    { id: "degrees", label: "Degree certificates" },
    { id: "nid", label: "National ID or passport" },
    { id: "chamber", label: "Chamber or appointment letter" },
    { id: "photo", label: "Professional photo" },
  ],
  hospital: [
    { id: "licence", label: "Operating licence" },
    { id: "trade", label: "Trade licence" },
    { id: "contactid", label: "Contact person’s national ID" },
    { id: "doctorlist", label: "List of doctors to add" },
  ],
};

export interface Application {
  kind: Kind;
  name: string;
  contact: string;
  email: string;
  phone: string;
  area: string;
  regno: string;
  message: string;
  specialty: string;
  degrees: string;
  years: string;
  places: string;
  address: string;
  doctorCount: string;
  website: string;
  documents: Record<string, string[]>;
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FILE_URL = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(image|raw|video)\/upload\/[^\s"'<>]+$/;
const MAX_FILES_PER_SLOT = 6;

const bad = (message: string): HttpError => new HttpError(message, 400);

// Checks what the browser sent. Throws a message the visitor can read when something is missing or wrong.
export const cleanApplication = (body: Record<string, unknown>): Application => {
  const kind = body.kind === "doctor" ? "doctor" : body.kind === "hospital" ? "hospital" : null;
  if (!kind) throw bad("Please choose whether you are registering as a doctor or a hospital.");

  const a: Application = {
    kind,
    name: text(body.name, 160),
    contact: text(body.contact, 120),
    email: text(body.email, 254).toLowerCase(),
    phone: text(body.phone, 40),
    area: text(body.area, 120),
    regno: text(body.regno, 80),
    message: text(body.message, 1500),
    specialty: text(body.specialty, 120),
    degrees: text(body.degrees, 200),
    years: text(body.years, 4),
    places: text(body.places, 300),
    address: text(body.address, 300),
    doctorCount: text(body.doctorCount, 6),
    website: text(body.website, 200),
    documents: {},
  };

  if (!a.name) throw bad("Please enter the name.");
  if (!a.contact) throw bad("Please give a contact person.");
  if (!EMAIL.test(a.email)) throw bad("Please enter a valid email address.");
  if (a.phone.length < 6) throw bad("Please enter a phone number we can reach you on.");
  if (!a.area) throw bad("Please enter the area.");
  if (!a.regno) throw bad(kind === "doctor" ? "Please enter your BMDC registration number." : "Please enter your licence number.");
  if (kind === "doctor") {
    if (!a.specialty || !a.degrees) throw bad("Please enter your specialty and degrees.");
    if (!/^\d{1,2}$/.test(a.years)) throw bad("Please enter your years of experience.");
    if (!a.places) throw bad("Please enter the hospitals or chambers where you practise.");
  } else {
    if (!a.address) throw bad("Please enter the full address.");
    if (!/^\d{1,5}$/.test(a.doctorCount) || Number(a.doctorCount) < 1) throw bad("Please enter the approximate number of doctors.");
  }
  if (body.confirm !== true) throw bad("Please confirm that your details and documents are true.");

  const sent = body.documents && typeof body.documents === "object" && !Array.isArray(body.documents) ? (body.documents as Record<string, unknown>) : {};
  const cloud = process.env.VITE_CLOUDINARY_CLOUD_NAME;
  for (const slot of DOC_SLOTS[kind]) {
    const raw = Array.isArray(sent[slot.id]) ? (sent[slot.id] as unknown[]) : [];
    const urls = raw.filter((u): u is string => typeof u === "string").map((u) => u.trim());
    if (!urls.length) throw bad(`Please upload: ${slot.label}.`);
    if (urls.length > MAX_FILES_PER_SLOT) throw bad(`Too many files for: ${slot.label}.`);
    for (const url of urls) {
      if (url.length > 500 || !FILE_URL.test(url) || (cloud && !url.startsWith(`https://res.cloudinary.com/${cloud}/`))) {
        throw bad(`A file for “${slot.label}” could not be accepted. Please upload it again.`);
      }
    }
    a.documents[slot.id] = urls;
  }
  return a;
};

// The doctor or hospital specific details, as label and value, for the emails and the review page.
export const extraDetails = (a: Application): [string, string][] =>
  a.kind === "doctor"
    ? [
        ["Specialty", a.specialty],
        ["Degrees", a.degrees],
        ["Years of experience", a.years],
        ["Hospitals or chambers", a.places],
      ]
    : [
        ["Full address", a.address],
        ["Approximate number of doctors", a.doctorCount],
        ["Website", a.website],
      ];

export const documentList = (a: Application): { label: string; urls: string[] }[] =>
  DOC_SLOTS[a.kind].map((slot) => ({ label: slot.label, urls: a.documents[slot.id] ?? [] }));

// ---------- Staff usernames ----------

// Letters and digits that are easy to read out loud (no 0, 1, i, l, o).
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export const makeUsername = (kind: Kind): string =>
  `${kind === "doctor" ? "dr" : "hosp"}-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

// 8 characters now (easier to type and remember); accounts made earlier have 12.
export const USERNAME_PATTERN = /^(dr|hosp)-[a-z0-9]{8,12}$/;

export const normaliseUsername = (raw: unknown): string => String(raw ?? "").trim().toLowerCase().slice(0, 40);

// Staff accounts are normal Firebase accounts behind a made-up address, so the website can log them in with a username.
export const STAFF_DOMAIN = "staff.daktarly.invalid";
export const staffEmail = (username: string): string => `${username}@${STAFF_DOMAIN}`;

// A long random password nobody sees. The person chooses their own on the first log in.
export const throwawayPassword = (): string => `${randomBytes(24).toString("base64url")}aA1`;

export const passwordProblem = (password: string): string =>
  password.length >= 8 && password.length <= 128 && /[A-Za-z]/.test(password) && /\d/.test(password)
    ? ""
    : "Your password needs at least 8 characters, with a letter and a number.";

// ---------- Addresses and the administrator ----------

export const siteUrl = (req: { headers: Record<string, unknown> }): string => {
  const set = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (set) return set;
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
  return host ? `https://${host}` : "http://localhost:5173";
};

export const superAdminEmails = (): string[] =>
  (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

// Where the "new application" emails go.
export const adminInbox = (): string => {
  const to = process.env.ADMIN_EMAIL?.trim() || superAdminEmails()[0] || process.env.GMAIL_USER?.trim();
  if (!to) throw new Error("Set SUPER_ADMIN_EMAILS (or ADMIN_EMAIL) in Vercel > Settings > Environment Variables so application emails have somewhere to go.");
  return to;
};
