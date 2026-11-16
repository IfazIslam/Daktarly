import { getDeps } from "../_lib/deps.js";
import { route } from "../_lib/http.js";
import { requestReset } from "../_lib/passwordReset.js";

// POST /api/password-reset/request   { email }   ->   { ok: true, cooldown }
// Emails a 6-digit code. The answer is the same whether or not the email has an account.
export default route(async (body, ip) => ({ ok: true, ...(await requestReset(body.email, ip, getDeps())) }));
