# Cloudinary setup for Daktarly

Images are stored in **Cloudinary**. **Firebase** keeps only the link to each image (for example `users/{uid}.photo`).

## How it works
1. The patient picks a picture. The browser shrinks it to a 512 pixel square (a few dozen KB) and shows it at once.
2. The browser uploads it straight to Cloudinary with an **unsigned upload preset** (no secret needed).
3. Cloudinary answers with the picture's link. The site saves that link in Firebase.
4. Pages show the picture through that link with `f_auto,q_auto` and a size that fits the place (a small card, a large profile), in the best format for the browser (WebP or AVIF where supported). Pictures load lazily and are kept in the browser cache.

If the connection is lost, the picture stays on the device and uploads automatically when the site is online again.

## 1. Create the unsigned upload preset (one time)
Cloudinary console > **Settings** (gear) > **Upload** > **Upload presets** > **Add upload preset**:
- **Upload preset name:** any name works, but it must match `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env` exactly (Cloudinary may fill in a random one such as `1640a96f-...`; that is fine, copy it into `.env`)
- **Signing mode:** **Unsigned**
- **Asset folder / Folder:** `daktarly/profiles`
- **Generated public ID:** *Auto-generate an unguessable public ID value* (not the filename, so nobody can guess or overwrite another picture)
- **Overwrite assets with the same public ID:** off
- **Allowed formats:** `jpg, png, webp`
- **Incoming transformation** (Edit): `c_limit,w_1024,h_1024,q_auto` (the biggest an uploaded picture can be)
- **Unique filename:** on

Save it. Without this step uploads fail with "Image uploads are not set up yet".

## 2. Keep the secret out of the website
- The website only needs `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET`. Both are safe to be public.
- `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `CLOUDINARY_URL` in `.env` have no `VITE_` prefix on purpose, so they are **not** put in the website code. The website does not use them. A server (a Cloud Function) will use them later, for example to delete pictures that are no longer used.
- The API secret was shared in a chat. If you want to be safe, open **Settings > API Keys** in Cloudinary, generate a new key pair, delete the old one, and update `.env`. Nothing in the website breaks, because it does not use them.

## 3. Optional hardening (Cloudinary console)
- **Settings > Security > Restricted media types:** allow only images.
- **Settings > Security > Allowed fetch domains / Strict transformations:** turn on strict transformations later if you want to stop people from asking for any size they like. The site's own sizes are `w_144`, `w_288`, `w_320`, `w_416`, `w_480`, `w_640`, `w_832`, `w_960` and `w_1280`; add them as allowed transformations first.
- Unsigned uploads can create new pictures but cannot overwrite or delete any. Old profile pictures stay in the folder; a server job can clean them later.

## 4. Caching
`public/sw.js` is a service worker (active in the built site, not in `npm run dev`). It keeps Cloudinary pictures and the site's built files in the browser, so repeat visits are fast and pages still open on a weak connection. It never stores anything from Firebase, so patient data is never kept in that cache. The doctors and hospitals list is also kept in the browser for 30 minutes and refreshed in the background.
After changing `public/sw.js`, bump `VERSION` in it so old caches are removed.

## Using images elsewhere
Any page can show a Cloudinary picture with `photoImg(url, { w, h })` from `src/cloudinary.ts`. To upload more pictures (doctors, hospitals), use `uploadImage(blob)` and save the returned `url` in the matching Firebase document. The Firestore rules accept profile photos only if they start with `https://res.cloudinary.com/girbejji/image/upload/` (change the cloud name in `firestore.rules` if you ever move to another Cloudinary account).

## Documents (PDF, JPG, PNG) for doctor and hospital applications
- Documents are uploaded to the folder `daktarly/documents` (change it with `VITE_CLOUDINARY_DOCS_FOLDER`). Profile pictures stay in `daktarly/profiles`. The folder is sent with every upload, so it does not depend on the preset's folder setting.
- PDFs are uploaded as **raw** files, so the link opens straight in the browser's PDF viewer. JPG and PNG scans are normal image uploads.
- The preset used for documents (`VITE_CLOUDINARY_DOCS_PRESET`, or the picture preset if empty) must allow `pdf` in **Allowed formats** (or leave that field empty).
