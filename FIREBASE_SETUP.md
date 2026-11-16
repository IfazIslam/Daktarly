# Firebase setup for Daktarly

The site uses **Firebase Authentication** (email and password, and Google) and **Cloud Firestore**.

## 1. Keep the settings private
- The settings live in `.env` (copy `.env.example` and fill it in). `.env` is in `.gitignore`, so git never uploads it.
- Keep the GitHub repository **private** (it is a university project).
- A Firebase web API key can never be fully hidden: the browser needs it, so it is visible to anyone who opens the running site. That is normal for Firebase. The things that protect your data are the steps below.

## 2. Publish the Firestore rules (important)
**Publish them again whenever `firestore.rules` changes.** The latest version adds rules for appointments, session counters (tokens) and reviews. Booking and reviews will not work until it is published.
1. Firebase console > **Firestore Database** > **Rules**.
2. Paste the contents of `firestore.rules` and click **Publish**.
3. If the database was created in **test mode**, it is open to everyone and stops working after 30 days. Publishing these rules fixes both.

With these rules each person can only read and change their own `users/{uid}` document, new accounts are always `patient`, and everything else is closed.

## 3. Put the doctors and hospitals in the database
The site shows doctors and hospitals from Firestore. Until you do this step it shows the built-in sample data instead, so nothing breaks.
1. Publish the latest `firestore.rules` first (step 2). It now lets everyone read `doctors` and `clinics`, but nobody can change them from the website.
2. Firebase console > **Project settings** > **Service accounts** > **Generate new private key**.
3. Save the downloaded file in the project folder as `serviceAccountKey.json`. It is private like a password and is in `.gitignore`. Never commit or share it.
4. Run `npm install`, then `npm run seed`. You should see "Wrote 25 documents to clinics" and "Wrote 14 documents to doctors".
5. Refresh the site. In the Firebase console you will now see the `doctors` and `clinics` collections.

**Run the seed again after every update** (`npm run seed`). Doctors now carry a `capacity` (patients per session), and the booking rules read it from the database.

Running the seed again is safe: it overwrites the same documents and deletes nothing. To change a doctor or hospital for now, edit `src/doctorsData.ts` or `src/clinicsData.ts` and run the seed again.

## 4. Restrict the API key (recommended)
Google Cloud console > **APIs & Services** > **Credentials** > the browser key for this project:
- **Application restrictions:** HTTP referrers. Add `localhost:*` while developing and your real website address when you publish.
- **API restrictions:** keep it to the Firebase APIs the site uses (Identity Toolkit, Token Service, Cloud Firestore).

## 5. Authentication settings
Firebase console > **Authentication**:
- **Sign-in method:** Email/Password and Google turned on (done).
- **Settings > Authorized domains:** `localhost` is there by default. Add your real domain when you deploy, or Google sign-in will say the address is not allowed.

## 6. Run it
```
npm install
npm run dev
```
If you already ran `npm install firebase`, keep your version: any current Firebase 11 or 12 works.

## Not enabled on purpose
Google Analytics (`measurementId`) is not started, to keep patient visits private. Add it later only after the Privacy Notice covers it.

## Pictures
Pictures are stored in Cloudinary, not Firebase. See `CLOUDINARY_SETUP.md`. Publish the latest `firestore.rules` too: profile photos must now be Cloudinary links.

## Booking, tokens and reviews (how they work)
- **Sessions.** Each doctor sees up to `capacity` patients in a morning, afternoon or evening session. Booking gives the next token (1, 2, 3 ...) of that session. Tokens are never reused, even after a cancellation, but the seat becomes free again.
- **Cancel and reschedule.** Allowed up to 2 hours before the session starts (the rules enforce this too). A reschedule books the new time and cancels the old one in one step.
- **Reviews.** Only a patient with a past, uncancelled appointment at that doctor or hospital can review them, once per appointment (also enforced by the rules).
- **Collections.** `appointments` (only the patient can read their own), `sessions` (public seat counts) and `reviews` (public).
- **Known limits for now.** Without Cloud Functions a determined user could still misuse the open collections in small ways (for example, booking many sessions). Adding Cloud Functions later will let the server do the booking and keep the rating averages.
- **Test once.** After publishing the rules, book one appointment, cancel it, and post one review. If you see "The database refused this request", the rules are not published or were pasted in the wrong place.

## Chatbot key (Gemini)
- `GEMINI_API_KEY` in `.env` is the key for the chatbot. It is deliberately **not** named `VITE_...`, so Vite does not copy it into the website code that visitors download.
- It must only be used by a server (a Cloud Function or a small backend) that receives the patient's message, calls Gemini and returns the answer. Putting it in browser code would let anyone copy it from the page and use your quota.
- In Google Cloud console > APIs & Services > Credentials, restrict this key to the **Generative Language API** only.
- The chat screen still shows placeholder replies. The chatbot is the last item in `TODO.md`.
