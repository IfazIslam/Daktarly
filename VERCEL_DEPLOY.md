# Deploying Daktarly on Vercel (free)

Vercel's free **Hobby** plan hosts the website and the small server routes in `api/`, which is where the password reset code and the emails come from. Hobby is meant for personal, non-commercial projects, which fits a university project. Nothing here needs a paid Firebase plan.

## 1. Put the code on GitHub
Push the project to your **private** repository (the `.env` files stay on your computer because `.gitignore` excludes them).

## 2. Create the Vercel project
1. vercel.com > **Add New > Project**, sign in with GitHub, allow access to the `Daktarly` repository.
2. Vercel detects **Vite**. Leave the defaults (build command `npm run build`, output `dist`).
3. Before pressing **Deploy**, open **Environment Variables** and add the values below (for Production and Preview).

### Website settings (public on purpose, they are not secrets)
```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_CLOUDINARY_CLOUD_NAME
VITE_CLOUDINARY_UPLOAD_PRESET
```
Copy the values from your private `.env`. These are put into the website when it is built, so after changing one, **redeploy**.

### Server settings (secret, only the API routes can see them)
```
GMAIL_USER                 the Gmail address that sends the emails
GMAIL_APP_PASSWORD         the 16-character app password (see PASSWORD_RESET.md)
MAIL_FROM_NAME             Daktarly
FIREBASE_SERVICE_ACCOUNT   the whole text of serviceAccountKey.json
```
`FIREBASE_SERVICE_ACCOUNT`: Firebase console > Project settings > Service accounts > **Generate new private key**, open the downloaded file, copy everything (it is JSON) and paste it as the value.
```
GEMINI_API_KEY            your Google AI Studio key, used by api/chat.ts for the chatbot
GEMINI_MODEL              optional, defaults to gemini-3.8-flash
```
```
SUPER_ADMIN_EMAILS        your administrator email(s), comma separated (see ADMIN_APPROVAL.md)
SITE_URL                  your site address, for example https://daktarly.vercel.app
ADMIN_EMAIL               optional, where applications are sent
```
Do **not** add the Cloudinary API secret yet: nothing uses it. After adding the Gemini key, **redeploy** so the chatbot can use it.

## 3. After the first deploy
1. Open your Vercel address (for example `https://daktarly.vercel.app`).
2. **Firebase console > Authentication > Settings > Authorized domains > Add domain**: add that address (without `https://`). Without this, Google sign-in on the deployed site says the address is not allowed. Also add it to the website restrictions of your API key (see `FIREBASE_SETUP.md`).
3. Publish `firestore.rules` and run `npm run seed` from your computer if you have not yet.
4. Try **Log in > Forgot password?** with a registered email. The code email should arrive from "Daktarly".

## Testing on your computer
- **Simplest:** run `npm run dev` and, in your private `.env`, set `VITE_API_URL=https://your-app.vercel.app`. The website on your computer then asks your deployed API to send the email. (`ALLOWED_ORIGINS` already allows `http://localhost:5173`.)
- **All local:** install the Vercel tool (`npm i -g vercel`), run `vercel link`, `vercel env pull .env.local`, then `vercel dev`. It serves the site and the API together on port 3000.
Plain `npm run dev` without either of these shows the site, but the forgot-password panel says the server part is not running.

## Limits to know
- Gmail: about 500 emails a day, plenty for this project.
- Vercel Hobby: a generous free allowance for functions and traffic; if it is ever exceeded the project pauses instead of charging.
- Request logs are in Vercel > your project > **Logs**.

## What is not tested yet
I tested the API routes and the website against fake stand-ins, not against Vercel, your Firebase project or Gmail. If the first deploy fails or an email does not arrive, send me the message from the Vercel build log or the function log and I will fix it.
