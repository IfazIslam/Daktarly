import { getAuth } from "firebase-admin/auth";
import { app, getDeps } from "./_lib/deps.js";
import { HttpError, route } from "./_lib/http.js";

// POST /api/chat   { messages: [{ role: "user" | "model", text }], context?: string }   ->   { ok: true, reply }
// Header: Authorization: Bearer <Firebase ID token>   (only signed-in patients can chat)
// The Gemini key (GEMINI_API_KEY) stays on the server. The browser never sees it.

export const config = { maxDuration: 60 };

// Ultra-fast lightweight models for rapid real-time health assistance.
// Defaults to gemini-2.5-flash-lite, then falls back to gemini-1.5-flash or gemini-2.5-flash.
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
const FALLBACK_MODELS = ["gemini-1.5-flash", "gemini-2.5-flash", "gemini-2.0-flash"];

const MAX_MESSAGES = 16;
const MAX_TEXT = 3000;
const MAX_CONTEXT = 1200;
const MAX_DOCTORS = 15;
const HOURLY_LIMIT = 60;

const SYSTEM = `You are the Daktarly assistant, a friendly, ultra-responsive health guide inside Daktarly, a website for finding doctors and booking appointments in Bangladesh.

What you do:
- Listen to how the person feels and help them work out what to do next: what might be going on in general terms, home care for minor problems, what kind of specialist usually handles it, and what to ask at a visit.
- Ask one short follow-up question when the description is vague (how long, how bad, other symptoms) before giving advice.
- Use the "About this person" notes, if present, to adjust your tone and caution.

Rules:
- You do not diagnose and you do not replace a doctor. Say what is possible or common, never claim certainty.
- Doctors: when the person asks for a doctor, or clearly wants one, suggest 1 to 3 doctors from the "Doctors on Daktarly" list below that fit what they described. Use the exact name from the list and say in one short line why that doctor fits. Never invent or name a doctor, clinic or hospital that is not in that list. If no doctor in the list fits, say so honestly, name the kind of specialist to look for, and suggest the Our Doctors page. If the person has not asked for a doctor, you may mention that you can suggest one, but do not name doctors unasked.
- Do not give prescription medicine doses. Common over-the-counter care such as rest, fluids or paracetamol per the packet label is fine.
- If something sounds urgent (chest pain, trouble breathing, signs of stroke, heavy bleeding, fainting, a seizure, thoughts of self-harm, a very high fever in a baby), say clearly to go to the nearest hospital or call 999 now.
- Stay on health and Daktarly topics. Politely decline anything else.
- Reply in the language the person writes in (English or Bangla).
- Keep replies short, warm, and concise: 3 to 6 sentences. Plain text only. No markdown symbols like ** or #. Use short paragraphs.`;

interface Turn {
  role: "user" | "model";
  text: string;
}

const cleanTurns = (raw: unknown): Turn[] => {
  if (!Array.isArray(raw)) throw new HttpError("That message could not be read. Please try again.", 400);
  const turns: Turn[] = [];
  for (const item of raw.slice(-MAX_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const { role, text } = item as Record<string, unknown>;
    if ((role !== "user" && role !== "model") || typeof text !== "string") continue;
    const clean = text.trim().slice(0, MAX_TEXT);
    if (!clean) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.text += `\n\n${clean}`;
    else turns.push({ role, text: clean });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") {
    throw new HttpError("That message could not be read. Please try again.", 400);
  }
  return turns;
};

const cleanContext = (raw: unknown): string =>
  typeof raw === "string" ? raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, MAX_CONTEXT) : "";

const uidFrom = async (authorization: unknown): Promise<string> => {
  const token = /^Bearer\s+(.+)$/i.exec(String(authorization ?? ""))?.[1];
  if (!token) throw new HttpError("Please log in to chat with the assistant.", 401);
  try {
    return (await getAuth(app()).verifyIdToken(token)).uid;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code.startsWith("auth/")) throw new HttpError("Your login has expired. Please log in again.", 401);
    throw e;
  }
};

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

const cleanDoctors = (raw: unknown): string => {
  if (!Array.isArray(raw)) return "";
  const t = (v: unknown, max: number): string =>
    typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
  const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const lines: string[] = [];
  for (const item of raw.slice(0, MAX_DOCTORS)) {
    if (!item || typeof item !== "object") continue;
    const d = item as Record<string, unknown>;
    const name = t(d.name, 80);
    if (!name) continue;
    const treats = Array.isArray(d.treats) ? d.treats.map((x) => t(x, 60)).filter(Boolean).slice(0, 10).join(", ") : "";
    const rating = n(d.rating) > 0 ? `, rated ${n(d.rating).toFixed(1)}` : "";
    lines.push(
      `- ${name}: ${t(d.specialty, 50)}; ${t(d.hospital, 60)}, ${t(d.area, 40)}; fee ${Math.max(0, Math.round(n(d.fee)))} taka${rating}; treats: ${treats || "general"}`,
    );
  }
  return lines.join("\n");
};

const askGemini = async (turns: Turn[], context: string, doctors: string): Promise<string> => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("The server setting GEMINI_API_KEY is missing. Add it in Vercel > Settings > Environment Variables.");

  let system = context ? `${SYSTEM}\n\nAbout this person:\n${context}` : SYSTEM;
  system += doctors
    ? `\n\nDoctors on Daktarly:\n${doctors}`
    : `\n\nDoctors on Daktarly: none available right now.`;

  // Unique list of models starting with the chosen model
  const candidateModels = Array.from(new Set([MODEL, ...FALLBACK_MODELS]));
  let json: GeminiResponse | null = null;
  let ok = false;

  for (const model of candidateModels) {
    if (ok) break;

    // Fast generation payload: turns off thinking for immediate token emission
    const requestPayload = {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 500,
        thinkingConfig: { thinkingBudget: 0 },
      },
    };

    try {
      let response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(requestPayload),
        signal: AbortSignal.timeout(9_000),
      });

      // If a model errors with 400 because it does not support thinkingBudget, retry immediately without thinkingConfig
      if (response.status === 400) {
        const payloadNoThinking = {
          ...requestPayload,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 500,
          },
        };
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(payloadNoThinking),
          signal: AbortSignal.timeout(9_000),
        });
      }

      if (response.ok) {
        json = (await response.json().catch(() => null)) as GeminiResponse | null;
        if (json?.candidates?.[0]?.content?.parts?.length) {
          ok = true;
          break;
        }
      } else {
        console.warn(`Gemini model ${model} answered status ${response.status}`);
        // If 404 (model name doesn't exist), don't retry it; instantly jump to next candidate model
        if (response.status === 404) continue;
      }
    } catch (err) {
      console.warn(`Gemini model ${model} call error:`, err);
    }
  }

  if (!ok) throw new HttpError("The assistant is very busy right now. Please try again in a moment.", 503);

  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();

  if (!text) {
    return "I am sorry, I could not answer that. Could you describe your symptoms in a few words? If this is an emergency, please visit the nearest hospital or call 999.";
  }
  return text;
};

export default route(
  async (body, _ip, req) => {
    const uid = await uidFrom(req.headers.authorization);
    const turns = cleanTurns(body.messages);
    const hour = Math.floor(Date.now() / 3_600_000);
    await getDeps().limit(`chat-${uid}-${hour}`, HOURLY_LIMIT, "You have sent a lot of messages. Please take a break and try again in a little while.");
    return { ok: true, reply: await askGemini(turns, cleanContext(body.context), cleanDoctors(body.doctors)) };
  },
  { maxBody: 300_000 },
);
