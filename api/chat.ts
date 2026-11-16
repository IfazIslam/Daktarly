import { getAuth } from "firebase-admin/auth";
import { app, getDeps } from "./_lib/deps.js";
import { HttpError, route } from "./_lib/http.js";

// POST /api/chat   { messages: [{ role: "user" | "model", text }], context?: string }   ->   { ok: true, reply }
// Header: Authorization: Bearer <Firebase ID token>   (only signed-in patients can chat)
// The Gemini key (GEMINI_API_KEY) stays on the server. The browser never sees it.

export const config = { maxDuration: 60 };

const MODEL = "gemini-3.8-flash";
const MAX_MESSAGES = 20; // how much of the conversation is sent to Gemini
const MAX_TEXT = 4000; // characters per message
const MAX_CONTEXT = 1500;
const HOURLY_LIMIT = 60; // messages per person per hour, so a stolen login cannot run up the bill

const SYSTEM = `You are the Daktarly assistant, a friendly health guide inside Daktarly, a website for finding doctors and booking appointments in Bangladesh.

What you do:
- Listen to how the person feels and help them work out what to do next: what might be going on in general terms, home care for minor problems, what kind of specialist usually handles it, and what to ask at a visit.
- Ask one or two short follow-up questions when the description is vague (how long, how bad, other symptoms) before giving advice.
- Use the "About this person" notes, if present, to adjust your tone and caution. For example, someone who is often unwell or has a long-term condition should be encouraged to see a doctor sooner. Do not repeat those notes back unless it helps.

Rules:
- You do not diagnose and you do not replace a doctor. Say what is possible or common, never claim certainty.
- Do not recommend or name specific doctors, clinics or hospitals. You may name the type of specialist (for example "a cardiologist").
- Do not give prescription medicine doses. Common over-the-counter care such as rest, fluids or paracetamol per the packet label is fine.
- If something sounds urgent (chest pain, trouble breathing, signs of stroke, heavy bleeding, fainting, a seizure, thoughts of self-harm, a very high fever in a baby), say clearly to go to the nearest hospital or call 999 now.
- Stay on health and Daktarly topics. Politely decline anything else.
- Reply in the language the person writes in (English or Bangla).
- Keep replies short and warm: usually 3 to 8 sentences. Plain text only. No markdown symbols such as ** or #. Use short paragraphs, and "- " at the start of a line for a list when a list really helps.`;

interface Turn {
  role: "user" | "model";
  text: string;
}

// Checks what the browser sent and puts it in the shape Gemini needs: it must start with and end with
// the person's turn, and the roles must alternate.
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
    throw e; // a server problem, not the visitor's
  }
};

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

const askGemini = async (turns: Turn[], context: string): Promise<string> => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("The server setting GEMINI_API_KEY is missing. Add it in Vercel > Settings > Environment Variables.");

  const system = context ? `${SYSTEM}\n\nAbout this person (private notes from their Daktarly profile):\n${context}` : SYSTEM;
    let response!: Response;
  let json: GeminiResponse | null = null;
  const RETRY_STATUS = new Set([500, 502, 503, 504]);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
          generationConfig: { temperature: 0.6, maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: "low" } },
        }),
        signal: AbortSignal.timeout(18_000),
      });
    } catch (e) {
      const timedOut = (e as { name?: string }).name === "TimeoutError";
      console.error(`Gemini request failed (${timedOut ? "timeout" : "network"}), attempt ${attempt}, model ${MODEL}:`, e);
      if (attempt < 3) { await new Promise((r) => setTimeout(r, attempt * 1000)); continue; }
      throw new HttpError(timedOut ? "The assistant took too long to answer. Please try again." : "We could not reach the assistant. Please try again in a moment.", 504);
    }

    json = (await response.json().catch(() => null)) as GeminiResponse | null;
    if (response.ok) break;

    console.error(`Gemini error (model ${MODEL}, attempt ${attempt}):`, response.status, json?.error?.status, json?.error?.message);
    if (response.status === 429) throw new HttpError("The assistant is very busy right now. Please try again in a minute.", 503);
    if (RETRY_STATUS.has(response.status) && attempt < 3) { await new Promise((r) => setTimeout(r, attempt * 1000)); continue; }
    if (RETRY_STATUS.has(response.status)) throw new HttpError("The assistant is very busy right now. Please try again in a moment.", 503);
    throw new Error(`Gemini answered ${response.status}`);
  }

  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();
  if (!text) {
    console.error("Gemini gave no text:", json?.promptFeedback?.blockReason, json?.candidates?.[0]?.finishReason);
    return "I am sorry, I could not answer that one. Could you describe it in a different way? If it is urgent, please go to the nearest hospital or call 999.";
  }
  return text;
};

export default route(
  async (body, _ip, req) => {
    const uid = await uidFrom(req.headers.authorization);
    const turns = cleanTurns(body.messages);
    const hour = Math.floor(Date.now() / 3_600_000);
    await getDeps().limit(`chat-${uid}-${hour}`, HOURLY_LIMIT, "You have sent a lot of messages. Please take a break and try again in a little while.");
    return { ok: true, reply: await askGemini(turns, cleanContext(body.context)) };
  },
  { maxBody: 300_000 },
);

