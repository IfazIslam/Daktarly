import { db, getDeps } from "../_lib/deps.js";
import { route } from "../_lib/http.js";
import { USERNAME_PATTERN, normaliseUsername } from "../_lib/applications.js";

// POST /api/staff/status   { username }   ->   { ok: true, state: "needs-password" | "ready" | "unknown" }
// Lets the log in panel know whether to ask for a new password (first log in) or the existing one.

export default route(async (body, ip) => {
  const hour = Math.floor(Date.now() / 3_600_000);
  await getDeps().limit(`staffstatus-${ip}-${hour}`, 60, "Too many attempts. Please try again later.");
  const username = normaliseUsername(body.username);
  if (!USERNAME_PATTERN.test(username)) return { ok: true, state: "unknown" };
  const found = await db().collection("staff").where("usernameLower", "==", username).limit(1).get();
  if (found.empty) return { ok: true, state: "unknown" };
  return { ok: true, state: found.docs[0].data().mustSetPassword === true ? "needs-password" : "ready" };
});
