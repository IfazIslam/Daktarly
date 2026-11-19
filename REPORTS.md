# Reporting a doctor

What it does
- Every doctor page has a "Report this doctor" section at the bottom (patients only).
- A patient can report only a doctor who has checked them in, and the same doctor only once every 3 days.
- In the Admin panel, a rounded red banner with an animated alert bell says "You have N reports" and has a Read report
  button. It opens a pop-up window (dark background) listing what to improve, with the time left before each report
  disappears (24 hours). The doctor never sees who reported or what the patient wrote.
- When a doctor reaches 3 reports (and every 3 more), an email with the reports and the doctor's page link goes to
  ADMIN_EMAIL (or the first SUPER_ADMIN_EMAILS address). Change `REPORT_ALERT_AT` in `api/_lib/reports.ts` (3 is the
  testing value; use 10 for live).
- The administrator opens the doctor's page and, at the bottom, reads the reports and chooses: warning (1 day
  suspension), ban for 30 days, or remove from Daktarly for good.
- While suspended: the doctor sees only a notice in their panel (and the server refuses their other requests), the page
  is hidden from patients, and new bookings are closed.

To switch on after deploying
1. Publish the updated `firestore.rules` (Firebase console > Firestore > Rules). One line was added so a suspended
   doctor cannot be booked.
2. No new settings: the email uses the existing GMAIL_* and SUPER_ADMIN_EMAILS / ADMIN_EMAIL settings.
3. No new Vercel function files were added (everything goes through `/api/staff/profile`, so the 12 function limit holds).
