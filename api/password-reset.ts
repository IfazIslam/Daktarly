import { getDeps } from "./_lib/deps.js";
import { route } from "./_lib/http.js";
import { confirmReset, requestReset } from "./_lib/passwordReset.js";

// POST /api/password-reset
// Handles both request (emails a 6-digit code) and confirm (checks code and sets password).
export default route(async (body, ip, req) => {
  const url = req.url || "";
  const isConfirm = url.includes("/confirm") || body.action === "confirm" || (Boolean(body.code) && Boolean(body.password));

  if (isConfirm) {
    await confirmReset(body.email, body.code, body.password, ip, getDeps());
    return { ok: true };
  }

  return { ok: true, ...(await requestReset(body.email, ip, getDeps())) };
});
