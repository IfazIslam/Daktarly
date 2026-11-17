# Daktarly: project to-do list

Built from the "Full Website Development Checklist" PDF and checked against what is already in this project.

**Legend:** ✅ done (front end) · 🟡 started or placeholder · ⬜ not started

> Today the whole site is a front end only: sample data, a guest login ("Ifaz") and nothing saved on a server.
> The biggest job is the backend (step 0). Almost every item below needs it.

---

## 0. Foundation (do first, everything depends on it)

- [x] ✅ Backend chosen: Firebase (Authentication + Firestore), settings kept in a private `.env` (see `FIREBASE_SETUP.md`)
- [ ] 🟡 Design the database: `users/{uid}` is done (profile + health answers). Still to do: doctors, clinics, specialties, schedules, appointments, tokens, reviews, notifications, audit logs
- [x] ✅ Real authentication: email and password, Google sign in, password reset, email verification link. Guest login removed
- [ ] 🟡 Roles and permissions: `role` field exists (new accounts are always `patient`, rules stop self-promotion). Doctor, clinic admin and super admin roles still to do
- [x] ✅ Registration questions: 8 health questions at sign up, editable in My profile (used later to recommend doctors and hospitals)
- [ ] Publish `firestore.rules` in the Firebase console and restrict the API key (see `FIREBASE_SETUP.md`)
- [x] ✅ Recommended doctors and hospitals on the Our Doctors page after login, from the health answers (`src/recommend.ts`)
- [x] ✅ Doctors and clinics now load from Firestore (`npm run seed` fills them; sample data is the fallback)
- [x] ✅ Dashboard uses real appointments
- [ ] Move `#/` hash routes to real routes if SEO matters
- [ ] File storage for uploaded documents (doctor and hospital verification)
- [ ] Environment config, error handling, loading and empty states

## 1. Public website

| # | Page / feature | Status | What is left |
|---|---|---|---|
| 1 | Home page | ✅ | Connect featured doctors and clinics to real data |
| 2 | About us | ✅ | Final mission and vision text |
| 3 | Find doctors | 🟡 | Filters by place, date, hospital, name work and read from Firestore. Add fee and specialty filters, real slots |
| 4 | Doctor details page | ✅ | Profile, own words, what they treat, qualifications, availability, booking and patient reviews |
| 5 | Find clinics | ✅ | `#/clinics`: search by name, area or specialty |
| 6 | Clinic details page | ✅ | Doctors, services, treatments, advancements, things to know, contact, booking and reviews (hospitals fill in their own details later) |
| 7 | Specialties | 🟡 | Services page exists. Add a page to browse by specialty |
| 8 | AI assistant | 🟡 | Chat screen calls Gemini through api/chat.ts (needs GEMINI_API_KEY on Vercel). Doctor recommendations still to add (section 2) |
| 9 | Contact us | ⬜ | Contact form and page. Only phone and email in header and footer now |
| 10 | Login | ✅ | Real login with Firebase (email and password, Google) |
| 11 | Register | ✅ | Two-step sign up with calendar and 8 health questions, saved to Firestore |
| 12 | Forgot password | ✅ | 6-digit code emailed from Daktarly, then a new password (needs the functions deployed) |

## 2. Patient module

- [x] ✅ Registration and login
- [x] ✅ Patient profile: view and edit (saved in Firestore, including health answers)
- [ ] 🟡 Doctor search and filters (see 1.3)
- [x] ✅ View doctor profile (days and times; bookable slots come with booking)
- [x] ✅ Book appointment: choose doctor (or from a hospital page), date the doctor sits, and session
- [x] ✅ Token generation (next token of the session, never reused)
- [x] ✅ Booking confirmation page with details and token
- [x] ✅ My appointments (upcoming, past, cancelled)
- [x] ✅ Cancel up to 2 hours before the session starts
- [x] ✅ Reschedule to another session (old one cancelled in the same step)
- [ ] ⬜ Live queue: position and status
- [ ] ⬜ Estimated waiting time
- [ ] 🟡 AI assistant guidance (see section 3)
- [ ] ⬜ Notifications (in site and email)
- [x] ✅ Appointment history (Dashboard now uses real appointments)
- [x] ✅ Doctor and hospital reviews (only after a past appointment, one per visit)
- [ ] ⬜ Change password (while logged in)

## 3. Doctor module

- [x] ✅ Email system on the server (Vercel API routes + Gmail sender named "Daktarly", free), first used for forgot password (`PASSWORD_RESET.md`, `VERCEL_DEPLOY.md`)
- [x] ✅ Doctor and hospital applications: every document required, sent to the administrator by email, accept or reject, username emailed, password created on first log in (`ADMIN_APPROVAL.md`)
- [ ] ⬜ Doctor profile: manage information and photo
- [ ] ⬜ Qualifications and experience
- [ ] ⬜ Specialty
- [ ] ⬜ Consultation fee: set it, or request approval
- [ ] ⬜ Manage schedule: available days and times
- [ ] ⬜ View appointments
- [ ] ⬜ Patient list (relevant appointment details only)
- [ ] ⬜ Manage the daily queue
- [ ] ⬜ Update appointment status: checked in, in progress, completed, no-show
- [ ] ⬜ Appointment history
- [ ] ⬜ Doctor dashboard

## 4. Clinic admin module

- [ ] 🟡 Clinic registration: application form with documents is built (not connected)
- [ ] ⬜ Clinic dashboard (daily overview)
- [ ] ⬜ Manage doctors: add, edit, deactivate, assign
- [ ] ⬜ Manage staff accounts and permissions
- [ ] ⬜ Manage patients (relevant appointment records)
- [ ] ⬜ Manage appointments
- [ ] ⬜ Manage schedules
- [ ] ⬜ Manage queue
- [ ] ⬜ No-show management
- [ ] ⬜ Action history
- [ ] ⬜ Reports: appointments and operations

## 5. Super admin module

- [ ] ⬜ Manage all users and roles
- [ ] ⬜ Approve and verify doctor accounts (review uploaded documents, BMDC number)
- [ ] ⬜ Approve and verify clinic applications (licence documents)
- [ ] ⬜ Manage clinics and specialties
- [ ] ⬜ Monitor appointments across the platform
- [ ] ⬜ Manage reviews and complaints
- [ ] ⬜ System statistics and reports
- [ ] ⬜ Audit logs and system activity
- [ ] ⬜ Website settings and content

## 6. AI and smart features

### AI symptom assistant
- [ ] 🟡 Conversational chat screen (built; replies are placeholder text)
- [ ] ⬜ Connect a real model (Gemini) through a backend, never from the browser. The key is already in `.env` as `GEMINI_API_KEY` (server-side only, not exposed to the browser)
- [ ] ⬜ Follow-up questions about duration and severity
- [ ] ⬜ Suggest the type of specialist
- [ ] ⬜ Match real doctors from the database
- [ ] ⬜ Show available slots and a "Book now" button
- [ ] ⬜ Emergency warning signs: detect them, advise urgent care, stop normal booking
- [ ] ⬜ Safety rules: never diagnose, never prescribe, always say suggestions are not a diagnosis
- [ ] ⬜ Use the patient's profile (age, how often they get sick) to personalise replies

### Smart queue engine
- [ ] ⬜ Unique token per doctor and per date
- [ ] ⬜ Queue position = patients ahead in the active queue
- [ ] ⬜ Waiting time = patients ahead × doctor's recent average consultation time (example: 4 × 15 min = about 60 min)
- [ ] ⬜ Update when staff mark checked in, in progress or completed
- [ ] ⬜ Refresh periodically now, WebSockets later

### Automated reminders
- [ ] ⬜ Booking confirmation email
- [ ] ⬜ Reminder 24 hours before
- [ ] ⬜ Reminder 2 hours before
- [x] ✅ Cancellation and rescheduling notices

## 7. Final checklist from the PDF

### Priority 1: core website
- [ ] 🟡 Homepage, navigation and footer
- [x] ✅ Patient registration and login
- [ ] 🟡 Doctor account and login
- [ ] 🟡 Doctor search and filters
- [x] ✅ Doctor profile and clinic pages
- [ ] ⬜ Clinic management
- [x] ✅ Appointment booking and available slots
- [x] ✅ Token generation and confirmation
- [x] ✅ Patient dashboard (real appointments)
- [ ] ⬜ Doctor dashboard
- [ ] ⬜ Clinic admin dashboard

### Priority 2: advanced features
- [ ] 🟡 AI symptom assistant
- [ ] ⬜ Follow-up questions and specialist suggestions
- [ ] ⬜ Real doctor matching from the database
- [ ] ⬜ Live queue tracking
- [ ] ⬜ Estimated waiting time
- [ ] ⬜ Email reminders
- [x] ✅ Cancellation and rescheduling
- [x] ✅ Doctor reviews
- [ ] ⬜ Admin reports

### Priority 3: finalisation
- [ ] ⬜ Super admin dashboard
- [ ] ⬜ Audit logs
- [ ] ⬜ Role and permission testing
- [ ] ⬜ Security testing
- [ ] 🟡 Responsive testing (chat, profile and dashboard checked on a phone-sized screen; rest not yet)
- [ ] ⬜ Performance testing
- [ ] ⬜ Deployment
- [ ] ⬜ Technical and user documentation

---

## Signed-in app (done)
- [x] ✅ Signed-in home page with quick actions, next appointment and recommendations (the introduction is at `#/welcome` and in the footer)
- [x] ✅ Signed-in menu: Home, Our Doctors, Hospitals, Appointments, Chat
- [x] ✅ Doctor and hospital pages open as full views with a Back button
- [x] ✅ Image storage: Cloudinary (pictures) + Firebase (links). Profile photo uploads work, local first, with offline retry (see `CLOUDINARY_SETUP.md`)
- [x] ✅ Faster loading: optimized image links, browser cache (service worker), saved doctors and hospitals list
- [ ] Hospital and doctor photos: the display code is ready; uploading them needs the doctor and clinic accounts (a drawing is shown until then)
- [ ] Delete unused pictures from Cloudinary (needs a server; the API secret is kept for that)
- [ ] Doctors write their own profile text, hospitals fill in services and advancements (needs the doctor and clinic accounts)
- [ ] Rating averages computed by the server (Cloud Functions) instead of in the browser

## Next up (from your plan)
- [ ] Two admin panels: doctor administration, and developer admin
- [ ] Use the email system to verify doctors and send them login credentials (the partner logic exists in `functions/` for Firebase; it can be moved to `api/` the same way, then the website form has to call it)

## Decisions made
- Booking works by session: a doctor sees a set number of patients per morning, afternoon or evening, and each booking gets a token number. Patients can cancel or reschedule up to 2 hours before the session. The fee is paid at the hospital.
- The AI chatbot is built **last**, after everything else. The chat screen stays as a placeholder until then.

## Suggested build order

1. **Foundation** (section 0): backend, database, real login, roles.
2. **Core booking:** doctor and clinic pages, doctor schedules, slots, booking, token, confirmation, my appointments.
3. **Doctor and clinic dashboards:** schedule, appointments, status updates (this feeds the queue).
4. **Queue and reminders:** live queue, waiting time, emails, cancel and reschedule.
5. **Reviews, then the AI assistant** (needs real doctors and slots to match).
6. **Super admin, reports and audit logs.**
7. **Testing and deployment** (security, roles, responsive, performance, documentation).

## Notes

- The PDF spells the name "Dakterly". The project uses **Daktarly**.
- Decision needed before step 1: which backend and database to use. Everything else follows from it.
- Privacy: patient records, uploaded documents and chat messages are sensitive. Plan encryption, access rules and the Privacy Notice page before real users arrive.
