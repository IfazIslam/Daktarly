// Forgot password, with a 6-digit code sent by email. The work happens on the server (api/password-reset/):
//   requestResetCode      asks for a code to be emailed
//   confirmPasswordReset  checks the code and sets the new password
// On Vercel the site and the API share one address, so no setting is needed. While running only `npm run dev`,
// set VITE_API_URL in .env to your deployed site (for example https://daktarly.vercel.app) to test with real email.

export class ResetError extends Error {}

const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

const post = async <T extends { ok: true }>(path: string, data: Record<string, unknown>): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  } catch {
    throw new ResetError("We could not reach Daktarly's server. Please check your connection and try again.");
  }
  const json = (await response.json().catch(() => null)) as (Partial<T> & { error?: string }) | null;

  if (response.ok && json?.ok === true) return json as T;
  // The address answered with a web page, not JSON: the API is not there (npm run dev alone does not run it).
  if (!json || response.status === 404 || response.status === 405 || response.ok) {
    throw new ResetError("Password reset is not available here: the server part is not running. Deploy to Vercel, or set VITE_API_URL in .env.");
  }
  if (response.status === 400 || response.status === 429) throw new ResetError(json.error ?? "Please check what you entered and try again.");
  console.error("Password reset failed:", response.status, json.error);
  throw new ResetError("Something went wrong. Please try again in a moment.");
};

// Emails a code. The answer is the same whether or not the email has an account.
export const requestResetCode = (email: string): Promise<{ ok: true; cooldown: number }> => post("/api/password-reset/request", { email });

export const confirmPasswordReset = (email: string, code: string, password: string): Promise<{ ok: true }> =>
  post("/api/password-reset/confirm", { email, code, password });
