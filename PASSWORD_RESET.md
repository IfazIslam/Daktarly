# Forgot password with a 6-digit code

How it works
1. On the website: Log in > "Forgot password?" > enter the email > **Send code**.
2. The server emails a 6-digit code from **Daktarly** (valid 10 minutes, works once). The code is shown in a large heading in the email.
3. The website asks for the code and a new password. If the code is right the password is changed, every device is signed out, and the email is marked verified (they proved they own it).

The server part is two small API routes in `api/password-reset/` (`request.ts` and `confirm.ts`). They run on **Vercel** next to the website, on the free plan, and send the email through **Gmail**. No email password ever reaches the website. Setup and deploying: `VERCEL_DEPLOY.md`.

## Security built in
- The answer to "send me a code" is always the same, whether or not the email has an account, so nobody can use the form to find out who is registered. Unknown emails also get the same 60 second wait.
- Codes are stored only as a salted slow hash, in a Firestore collection (`passwordResets`) that the website cannot read.
- 5 wrong guesses and the code stops working. 5 codes per email per hour and 20 requests per connection per day. A new code replaces the old one.
- Other websites cannot call the API from a browser (CORS allow-list). Error details stay in the Vercel logs, never in the answer.
- The sender's real address is never in the website, in git, or in the email text. It lives only in Vercel's settings and your private `.env`.

## Gmail sender
Free, sends to anyone, about 500 emails a day. You need a Gmail **app password**: Google Account > Security > turn on **2-Step Verification** > **App passwords** > create one named "Daktarly" > copy the 16 characters into Vercel as `GMAIL_APP_PASSWORD`. It must belong to the `GMAIL_USER` account.

## About hiding the sender's address
Inboxes show "Daktarly" as the sender name, not a personal name. The Gmail address itself is still in the message details (it is how Gmail sends the mail). To hide it completely:
1. Buy a domain (for example `daktarly.com`).
2. Verify it with an email service (Brevo has a free plan of about 300 emails a day; Resend has 3,000 a month, 100 a day, and only sends to anyone once a domain is verified).
3. Send from `noreply@daktarly.com`. Only `sendMail` in `api/_lib/email.ts` changes; nothing on the website changes.

## If an email does not arrive
Check spam first. Then Vercel > your project > **Logs** (filter `/api/password-reset/request`). A wrong app password, 2-Step Verification being off, or a missing setting will be named there.

## Used later
The same email system will send doctors their verification result and login details, and will serve the doctor admin and developer admin panels.

## The old Firebase Functions version
`functions/` also contains a Firebase Functions version of the same reset. The website no longer calls it. Firebase Functions need the paid Blaze plan, so you do not have to deploy them.
