# Doctor and hospital approval

How it works

1. A doctor or hospital fills in **For Hospitals & Doctors > Apply to join**. Every field and **every document is required**: the form will not send without them, and the server refuses the application too.
2. The files go to Cloudinary, then the application goes to the server (`api/applications/submit`). You get an email with every detail, a link to each document, and a **Review and decide** button. The applicant gets a "we received it" email.
3. The button opens `#/review/<id>`. Log in with your administrator account (see below), check everything, then press **Accept** or **Reject**.
   - **Reject** needs a short reason. The applicant gets it by email and can apply again.
   - **Accept** creates a doctor admin or hospital admin account nobody can see the password of, and emails the applicant only an **admin username** (for example `dr-k3m9x2q7ab4n`). You never see the username: it is not stored on the application.
4. The applicant opens the **staff log in** link in the email, pastes the username, presses Continue, and is asked to **create a password**. This works once. After that they log in with the username and their password.
5. They land on their admin panel (`#/staff`). Doctor admin and hospital admin are different roles (`doctor_admin`, `hospital_admin`).

Set up once (Vercel > Settings > Environment Variables, then redeploy)

- `SUPER_ADMIN_EMAILS` your email(s), comma separated. Create a normal Daktarly account with that email and **verify the email** (the link Firebase sends). Only these accounts can review.
- `SITE_URL` your site address, for example `https://daktarly.vercel.app`, so links in emails point to the right place.
- `ADMIN_EMAIL` (optional) where applications are sent. Defaults to the first `SUPER_ADMIN_EMAILS` address.
- Already needed: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `FIREBASE_SERVICE_ACCOUNT`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`.

Firebase: publish the new `firestore.rules` (it adds a `staff` rule). Applications are stored in the `applications` collection, which the website cannot read or write at all; only the server can.

Cloudinary: the upload preset must be **unsigned** and must allow PDFs. If PDF uploads fail, create a second unsigned preset (no format restriction) and put its name in `VITE_CLOUDINARY_DOCS_PRESET`. If a PDF opens with an error, in Cloudinary > Settings > Security turn on "PDF and ZIP files delivery".

Privacy note: document links are long random addresses, but anyone who has a link can open the file. They are only ever sent to the administrator. For a real launch, move the documents to private storage.

Local testing: the API routes only run on Vercel (or `vercel dev`). With plain `npm run dev`, set `VITE_API_URL` in `.env` to your deployed site.

## Doctor profile and going live

After the first log in a doctor lands in the **Doctor admin panel** and is walked through four short steps: an optional photo (there is an "I would rather not add a photo" choice), their details (name, specialty, degrees, experience, a short description, what they treat), where and when they see patients (hospital or chamber, area, fee, days, sessions, patients per session), and a review. Saving calls `api/staff/profile`, which creates the doctor's public page in the `doctors` collection (id shown in `#/doctor/<id>`). Patients then find the doctor in search and can book. The doctor can edit the profile any time; the server only lets a doctor change their own page.

Usernames are now 8 characters after the prefix (for example `dr-k3m9x2q7`); older 12 character usernames still work.

Not built yet (next step): the patient list, check in and check out, the patient's view of their check in status, and the hospital's list of doctors. The doctor panel shows placeholders for applied, checked in and rejected patients; reviews and rating are live once patients review.

## Doctor panel: Home, Queue, Patient view, Admin panel, Dashboard

- **Home** (`#/staff`): today's numbers and the top five patients in the queue.
- **Queue** (`#/staff/queue`): every patient booked for today, in order (morning, afternoon, evening, then token). Only the first in line can be changed: **Check in** (starts the timer, emails the patient), **Not arrived**, **Reject**, then **Check out** (stops the timer). The server (`api/staff/visit.ts`) enforces this, so nobody can be picked out of order.
- **Patient view** (`#/staff/patient`): a short profile (photo, age, sex, allergies, smoking, conditions, medicines) of the patient who is checked in now, and only that patient (`api/staff/current.ts`). Nothing about other doctors is returned.
- **Admin panel** (`#/staff/admin`) and **Dashboard** (`#/staff/dashboard`) are opened from the profile menu and have a Back button. The Dashboard is the doctor's whole history, live: patients seen, no-shows, average time, fees collected, new and follow-up patients, day by day.
- **Fees:** a new patient pays the standard fee. A patient who finished a visit with the same doctor within the follow-up period (default 15 days, set by the doctor) is marked a follow-up patient at check in and pays the follow-up fee. The amount is stored on the booking as `feeCharged`.
- **Live updates:** the panel listens to Firestore. This needs the updated `firestore.rules` (the doctor may read bookings made with their own page). Until the rules are published it falls back to asking the server every 4 seconds.

## Hospitals inviting doctors who are already on Daktarly

1. A hospital admin opens **Find doctors**, searches by name, specialty or degree, can open the doctor's public profile, and presses **Invite**. This creates a `pending` document in the `invites` collection and emails the doctor (`api/_lib/doctorLink.ts`, email in `api/_lib/email.ts`).
2. The doctor logs in; **Home** shows a **Hospital invitations** bar with **Approve** and **Decline**. Only **Approve** sets the doctor's `clinicId`, `hospital` and `area`, so they appear on the hospital's doctors page and in Our Doctors. The place they practised before is remembered.
3. **Remove** (hospital's Doctors tab) takes a joined doctor off the list. Their own page stays and gets its earlier place back. A doctor can also press **Leave this hospital** in their Admin panel. A hospital can **Cancel** an invitation that is still waiting.
4. A doctor who is listed under a hospital cannot change the hospital name from their own form: saving the profile never moves them.

No new Vercel function was added (all of it runs inside `api/staff/profile.ts`, which is why the 12 function limit still holds). No new Firestore rule is needed: `invites` stays closed to the website and only the server uses it.
