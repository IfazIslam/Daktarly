import { db } from "../_lib/deps.js";
import { requireSuperAdmin } from "../_lib/admin.js";
import { documentList, extraDetails } from "../_lib/applications.js";
import type { Application } from "../_lib/applications.js";
import { HttpError, route } from "../_lib/http.js";

// POST /api/applications/get   { id }   ->   { ok: true, application }      (administrators only)

const ID = /^[A-Za-z0-9]{10,40}$/;

export default route(async (body, _ip, req) => {
  await requireSuperAdmin(req.headers.authorization);
  const id = String(body.id ?? "");
  if (!ID.test(id)) throw new HttpError("That application link is not valid.", 400);

  const snap = await db().collection("applications").doc(id).get();
  if (!snap.exists) throw new HttpError("That application was not found.", 404);
  const d = snap.data() as Application & { status: string; reason?: string; createdAt?: { toMillis(): number }; decidedAt?: { toMillis(): number } };

  return {
    ok: true,
    application: {
      id,
      status: d.status,
      kind: d.kind,
      name: d.name,
      contact: d.contact,
      email: d.email,
      phone: d.phone,
      area: d.area,
      regno: d.regno,
      message: d.message,
      extra: extraDetails(d),
      documents: documentList(d),
      reason: d.reason ?? "",
      createdAt: d.createdAt?.toMillis() ?? null,
      decidedAt: d.decidedAt?.toMillis() ?? null,
    },
  };
});
