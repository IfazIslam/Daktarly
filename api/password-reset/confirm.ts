import { getDeps } from "../_lib/deps.js";
import { route } from "../_lib/http.js";
import { confirmReset } from "../_lib/passwordReset.js";

// POST /api/password-reset/confirm   { email, code, password }   ->   { ok: true }
// Checks the code and sets the new password.
export default route(async (body, ip) => {
  await confirmReset(body.email, body.code, body.password, ip, getDeps());
  return { ok: true };
});
