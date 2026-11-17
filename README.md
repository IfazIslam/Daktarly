# Daktarly

Find doctors and hospitals in Dhaka, book appointments with a token number, and see recommendations based on your health answers.

Built with TypeScript and Vite. Accounts, doctors, hospitals, appointments and reviews use Firebase (Authentication and Cloud Firestore).

## Run it

```
npm install
cp .env.example .env     # then fill in your Firebase web app settings
npm run dev
```

`.env` is private and is not committed. See `FIREBASE_SETUP.md` for the Firebase steps (publish `firestore.rules`, fill the database with `npm run seed`, restrict the API key).

## Deploy

Free on Vercel, with Gmail sending the emails: see `VERCEL_DEPLOY.md`. Password reset: `PASSWORD_RESET.md`. Doctor and hospital approval: `ADMIN_APPROVAL.md`.

## Folders

- `src/pages` the pages (home, doctors, hospitals, appointments, profile, ...)
- `src/components` shared pieces (header, booking, reviews, calendar, ...)
- `src/auth.ts`, `src/booking.ts`, `src/reviews.ts`, `src/catalog.ts` the data layer
- `firestore.rules` the database security rules
- `api/` the small server routes that run on Vercel (password reset codes by email)
- `functions/` an older Firebase Functions version (needs the paid Blaze plan, not required)
- `scripts/seed.ts` copies the sample doctors and hospitals into Firestore
- `TODO.md` what is done and what is next

## Security

Never commit `.env` or `serviceAccountKey.json`. Both are in `.gitignore`.
