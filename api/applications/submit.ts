import { Timestamp } from "firebase-admin/firestore";
import { db, getDeps } from "../_lib/deps.js";
import { applicationReceivedEmail, applicationReviewEmail, sendMail } from "../_lib/email.js";
import { HttpError, route } from "../_lib/http.js";
import { adminInbox, cleanApplication, documentList, extraDetails, siteUrl } from "../_lib/applications.js";

// POST /api/applications/submit   { kind, name, contact, email, phone, area, regno, ..., documents, confirm }   ->   { ok: true }
// Saves the application, then emails the administrator everything with a link to review it.
// Every required document must be there, or nothing is saved.

export default route(
  async (body, ip, req) => {
    const hour = Math.floor(Date.now() / 3_600_000);
    await getDeps().limit(`apply-${ip}-${hour}`, 6, "Too many applications from this connection. Please try again later.");

    const input = cleanApplication(body);
    const store = db();

    const waiting = await store.collection("applications").where("email", "==", input.email).where("status", "==", "pending").limit(1).get();
    if (!waiting.empty) throw new HttpError("An application with this email is already waiting to be checked. We will email you the result.", 409);
    const existing = await store.collection("staff").where("email", "==", input.email).limit(1).get();
    if (!existing.empty) throw new HttpError("This email already belongs to an approved Daktarly doctor or hospital account.", 409);

    const ref = store.collection("applications").doc();
    await ref.set({ ...input, status: "pending", createdAt: Timestamp.now() });

    try {
      const reviewUrl = `${siteUrl(req)}/#/review/${ref.id}`;
      await sendMail({
        to: adminInbox(),
        ...applicationReviewEmail({
          kind: input.kind,
          name: input.name,
          contact: input.contact,
          email: input.email,
          phone: input.phone,
          area: input.area,
          regno: input.regno,
          message: input.message,
          extra: extraDetails(input),
          documents: documentList(input),
          reviewUrl,
        }),
      });
    } catch (e) {
      // The administrator would never see it, so do not keep an application nobody was told about.
      await ref.delete().catch(() => undefined);
      throw e;
    }

    // A courtesy copy for the applicant. If it fails the application is still safely received.
    await sendMail({ to: input.email, ...applicationReceivedEmail(input.contact) }).catch((e) => console.error("Receipt email failed:", e));
    return { ok: true };
  },
  { maxBody: 40_000 },
);
