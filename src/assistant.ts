import { auth } from "./firebase";
import { ageFromDob } from "./auth";
import type { Profile } from "./auth";
import { NONE_KEY, questions } from "./health";

// Talks to the assistant on the server (api/chat.ts), which calls Google's Gemini. The Gemini key lives only
// on the server. On Vercel the site and the API share one address. While running only `npm run dev`, set
// VITE_API_URL in .env to your deployed site to chat for real.

export class AssistantError extends Error {}

export interface Turn {
  role: "user" | "model";
  text: string;
}

const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

// A short description of the patient, built from their profile, so the assistant can talk to them personally.
export const profileContext = (p: Profile): string => {
  const lines: string[] = [];
  const age = ageFromDob(p.dob);
  if (p.firstName) lines.push(`First name: ${p.firstName}`);
  if (age !== null) lines.push(`Age: ${age}`);
  if (p.sex && p.sex !== "Prefer not to say") lines.push(`Sex: ${p.sex}`);
  if (p.health) {
    for (const q of questions) {
      const value = p.health[q.id];
      const keys = (Array.isArray(value) ? value : [value]).filter((k) => k && k !== NONE_KEY);
      if (!keys.length) continue;
      const labels = keys.map((k) => q.options.find((o) => o.key === k)?.label ?? k);
      lines.push(`${q.label} ${labels.join("; ")}`);
    }
  }
  return lines.join("\n");
};

// A doctor the assistant is allowed to suggest, taken from the doctors listed on Daktarly.
export interface Candidate {
  name: string;
  specialty: string;
  hospital: string;
  area: string;
  fee: number;
  experience: number;
  rating: number;
  reviews: number;
  treats: string[];
}

export const askAssistant = async (messages: Turn[], context: string, signal: AbortSignal, doctors: Candidate[] = []): Promise<string> => {
  const user = auth?.currentUser;
  if (!user) throw new AssistantError("Please log in to chat with the assistant.");

  let response: Response;
  try {
    const token = await user.getIdToken();
    response = await fetch(`${API}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages, context, doctors }),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new AssistantError("We could not reach the assistant. Please check your connection and try again.");
  }

  const json = (await response.json().catch(() => null)) as { ok?: boolean; reply?: string; error?: string } | null;
  if (response.ok && json?.ok && typeof json.reply === "string" && json.reply) return json.reply;
  // The address answered with a web page, not JSON: the API is not there (npm run dev alone does not run it).
  if (!json || response.status === 404 || response.status === 405 || response.ok) {
    throw new AssistantError("The assistant is not available here: the server part is not running. Deploy to Vercel, or set VITE_API_URL in .env.");
  }
  if ([400, 401, 429, 503, 504].includes(response.status) && json.error) throw new AssistantError(json.error);
  console.error("Assistant failed:", response.status, json.error);
  throw new AssistantError("Something went wrong. Please try again in a moment.");
};
