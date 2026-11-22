import { getAuth } from "firebase-admin/auth";
import { app, db } from "../_lib/deps.js";
import { patient1DayBeforeReminderEmail, sendMail } from "../_lib/email.js";
import { route } from "../_lib/http.js";
import { siteUrl } from "../_lib/applications.js";

// GET/POST /api/appointments/reminders
// Scans for upcoming appointments scheduled for tomorrow and sends a 1-day advance reminder email.
export default route(async (_body, _ip, req) => {
  const store = db();
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;

  const snap = await store
    .collection("appointments")
    .where("date", "==", tomorrowStr)
    .where("status", "==", "booked")
    .get();

  let sent = 0;
  for (const doc of snap.docs) {
    const d = doc.data();
    if (d.reminded1DayBefore || !d.patientId) continue;

    try {
      const email = (await getAuth(app()).getUser(d.patientId)).email;
      if (email) {
        const token = Number(d.token) || 1;
        const estMins = (token - 1) * 9;
        const sessHour = d.session === "evening" ? 18 : d.session === "afternoon" ? 14 : 9;
        const turnDate = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), sessHour, estMins);
        const estTurn = turnDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

        const sessionWindows: Record<string, { name: string; time: string }> = {
          morning: { name: "Morning", time: "9:00 am to 12:00 pm" },
          afternoon: { name: "Afternoon", time: "2:00 pm to 5:00 pm" },
          evening: { name: "Evening", time: "6:00 pm to 9:00 pm" },
        };
        const sw = sessionWindows[String(d.session)] || { name: "Visiting Session", time: "Scheduled Hours" };

        const formattedDate = tomorrow.toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        });

        await sendMail({
          to: email,
          ...patient1DayBeforeReminderEmail(
            String(d.patientName || "Patient"),
            String(d.doctorName || "Doctor"),
            token,
            formattedDate,
            sw.name,
            sw.time,
            String(d.hospital || "Hospital"),
            String(d.area || "Dhaka"),
            Number(d.fee) || 0,
            estTurn,
            `${siteUrl(req)}/#/appointment/${doc.id}`,
          ),
        });

        await doc.ref.update({ reminded1DayBefore: true });
        sent++;
      }
    } catch (err) {
      console.warn("Failed to send 1-day reminder for appointment", doc.id, err);
    }
  }

  return { ok: true, tomorrow: tomorrowStr, remindersSent: sent };
});
