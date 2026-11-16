import type { IncomingMessage, ServerResponse } from "node:http";
import { RateLimitError, ResetError } from "./passwordReset.js";

// A small wrapper for the API routes: CORS, POST only, JSON in and out, and no details leaked on errors.

type Req = IncomingMessage & { body?: unknown };

export type Handler = (body: Record<string, unknown>, ip: string, req: Req) => Promise<Record<string, unknown>>;

const MAX_BODY = 10_000; // bytes: the default, these requests are tiny

// For errors whose message is safe to show the visitor, with the status to answer with (for example 401).
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const send = (res: ServerResponse, status: number, body: Record<string, unknown>): void => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
};

// The website on Vercel calls the API from the same address, so it needs no CORS. While developing with
// `npm run dev` (another address), the allowed origins below can call it.
const allowedOrigins = (): string[] =>
  (process.env.ALLOWED_ORIGINS ?? "http://localhost:5173,http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

const cors = (req: Req, res: ServerResponse): void => {
  const origin = String(req.headers.origin ?? "");
  res.setHeader("Vary", "Origin");
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Max-Age", "600");
  }
};

export const clientIp = (req: Req): string => {
  const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim(); // set by Vercel
  return forwarded || String(req.headers["x-real-ip"] ?? "") || req.socket?.remoteAddress || "unknown";
};

const readJson = async (req: Req, maxBody: number): Promise<Record<string, unknown>> => {
  const bad = new ResetError("That request could not be read. Please try again.");
  let raw: unknown = req.body; // Vercel has usually read it already
  if (raw === undefined) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > maxBody) throw bad;
      chunks.push(chunk as Buffer);
    }
    raw = Buffer.concat(chunks).toString("utf8");
  }
  if (typeof raw === "string") {
    if (raw.length > maxBody) throw bad;
    try {
      raw = JSON.parse(raw || "{}");
    } catch {
      throw bad;
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw bad;
  return raw as Record<string, unknown>;
};

export const route =
  (run: Handler, options: { maxBody?: number } = {}) =>
  async (req: Req, res: ServerResponse): Promise<void> => {
    cors(req, res);
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      return send(res, 405, { error: "Method not allowed." });
    }
    try {
      send(res, 200, await run(await readJson(req, options.maxBody ?? MAX_BODY), clientIp(req), req));
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      if (e instanceof ResetError) return send(res, 400, { error: e.message });
      if (e instanceof RateLimitError) return send(res, 429, { error: e.message });
      console.error("API error:", e); // the details stay in the Vercel logs
      send(res, 500, { error: "Something went wrong. Please try again in a moment." });
    }
  };
