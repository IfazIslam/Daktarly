// Checks everything a visitor sends. The website also checks, but the server never trusts it.

export class ValidationError extends Error {}

export type Kind = "doctor" | "hospital";

export interface DocMeta {
  slot: string;
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "upload" | "authenticated" | "private";
  format: string;
  bytes: number;
  filename: string;
  version?: number; // set by the server after it checks the file at Cloudinary
}

export interface Application {
  kind: Kind;
  name: string;
  contact: string;
  email: string;
  phone: string;
  regno: string;
  specialty: string;
  degrees: string;
  years: number | null;
  places: string;
  address: string;
  doctorCount: number | null;
  website: string;
  message: string;
  documents: DocMeta[];
}

// The documents each kind of applicant must send (the ids match the website's form).
export const requiredSlots: Record<Kind, string[]> = {
  doctor: ["bmdc", "degrees", "nid"],
  hospital: ["licence", "trade", "contactid"],
};
export const allSlots: Record<Kind, string[]> = {
  doctor: ["bmdc", "degrees", "nid", "chamber", "photo"],
  hospital: ["licence", "trade", "contactid", "doctorlist"],
};

const MAX_DOCS = 14;
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

const text = (v: unknown, label: string, max: number, required = false): string => {
  if (v === undefined || v === null || v === "") {
    if (required) throw new ValidationError(`Please fill in: ${label}.`);
    return "";
  }
  if (typeof v !== "string") throw new ValidationError(`${label} is not valid.`);
  // Control characters are removed; line breaks are kept for the message.
  const clean = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (required && !clean) throw new ValidationError(`Please fill in: ${label}.`);
  if (clean.length > max) throw new ValidationError(`${label} is too long.`);
  return clean;
};

const count = (v: unknown, label: string, min: number, max: number): number | null => {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${label} is not valid.`);
  return Math.round(n);
};

const doc = (raw: unknown, kind: Kind): DocMeta => {
  if (!raw || typeof raw !== "object") throw new ValidationError("A document is not valid.");
  const d = raw as Record<string, unknown>;
  const slot = text(d.slot, "document type", 30, true);
  if (!allSlots[kind].includes(slot)) throw new ValidationError("A document is not valid.");
  const publicId = text(d.publicId, "document", 220, true);
  if (!/^[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(publicId)) throw new ValidationError("A document is not valid.");
  const resourceType = d.resourceType === "raw" ? "raw" : "image";
  const deliveryType = d.deliveryType === "private" ? "private" : d.deliveryType === "authenticated" ? "authenticated" : "upload";
  const format = text(d.format, "document format", 10).toLowerCase();
  if (format && !/^(pdf|jpe?g|png)$/.test(format)) throw new ValidationError("Documents must be PDF, JPG or PNG files.");
  const bytes = count(d.bytes, "document size", 0, 25 * 1024 * 1024) ?? 0;
  const filename = text(d.filename, "file name", 120).replace(/[<>"']/g, "_");
  return { slot, publicId, resourceType, deliveryType, format, bytes, filename };
};

export const parseApplication = (data: unknown): Application => {
  if (!data || typeof data !== "object") throw new ValidationError("The application is empty.");
  const d = data as Record<string, unknown>;
  const kind: Kind | null = d.kind === "doctor" ? "doctor" : d.kind === "hospital" ? "hospital" : null;
  if (!kind) throw new ValidationError("Please choose whether you are a doctor or a hospital or clinic.");

  const email = text(d.email, "Email", 254, true).toLowerCase();
  if (!EMAIL.test(email)) throw new ValidationError("Please enter a valid email address.");
  const phone = text(d.phone, "Phone", 30, true);
  if (!/^[0-9+()\-\s]{6,30}$/.test(phone)) throw new ValidationError("Please enter a valid phone number.");
  if (d.confirm !== true) throw new ValidationError("Please confirm that your details and documents are true.");

  const application: Application = {
    kind,
    name: text(d.name, "Name", 120, true),
    contact: text(d.contact, "Contact person", 120, true),
    email,
    phone,
    regno: text(d.regno, kind === "doctor" ? "BMDC registration number" : "Licence number", 60, true),
    specialty: text(d.specialty, "Specialty", 80, kind === "doctor"),
    degrees: text(d.degrees, "Degrees", 160, kind === "doctor"),
    years: count(d.years, "Years of experience", 0, 70),
    places: text(d.places, "Where you practise", 240),
    address: text(d.address, "Address", 240, kind === "hospital"),
    doctorCount: count(d.doctorCount, "Number of doctors", 1, 100000),
    website: text(d.website, "Website", 200),
    message: text(d.message, "Message", 1500),
    documents: [],
  };
  if (application.website && !/^https?:\/\/[^\s]+$/i.test(application.website)) throw new ValidationError("Please enter a valid website address.");

  if (!Array.isArray(d.documents) || d.documents.length > MAX_DOCS) throw new ValidationError("Please upload your documents again.");
  application.documents = d.documents.map((x) => doc(x, kind));
  const have = new Set(application.documents.map((x) => x.slot));
  const missing = requiredSlots[kind].filter((s) => !have.has(s));
  if (missing.length) throw new ValidationError("Some required documents are missing. Please upload them and try again.");
  return application;
};
