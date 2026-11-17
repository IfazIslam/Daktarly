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

Not built yet (next step): the patient list, check in and check out, reject from the queue, patient view of their check in status, and the hospital's list of doctors. The panel page shows a placeholder for these.
