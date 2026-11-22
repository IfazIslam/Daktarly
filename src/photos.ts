import { getSession, updateProfile } from "./auth";
import type { Profile } from "./auth";
import { cloudinaryReady, photoImg, prepareSquare, uploadImage, UploadNetworkError } from "./cloudinary";
import type { Prepared } from "./cloudinary";
import { icons } from "./icons";

// The profile picture, local first:
//  1. A chosen picture is only a preview on the Profile page (nothing is uploaded yet).
//  2. "Save photo" uploads it to Cloudinary once, and the link is saved in Firebase (users/{uid}.photo).
//  3. If there is no connection, the picture waits on this device and is uploaded as soon as the site is
//     online again (this tab, or the next time the site opens).
// Only ONE upload can run at a time, so pressing Save twice, or saving the profile while the picture is on its
// way, can never upload the same picture twice.
// A tiny copy of the picture stays as the background while the full picture loads, so avatars never flash empty.

interface Entry {
  thumb: string; // a tiny data link
  full?: string; // the 512 pixel picture, kept only while waiting to upload
  pending: boolean;
}

const KEY = (uid: string): string => `daktarly.photo.${uid}`;

const read = (uid: string): Entry | null => {
  try {
    const raw = localStorage.getItem(KEY(uid));
    return raw ? (JSON.parse(raw) as Entry) : null;
  } catch {
    return null;
  }
};

const write = (uid: string, entry: Entry | null): void => {
  try {
    if (entry) localStorage.setItem(KEY(uid), JSON.stringify(entry));
    else localStorage.removeItem(KEY(uid));
  } catch {
    /* storage is full or unavailable: the picture just will not be kept for offline */
  }
};

const announce = (): void => {
  window.dispatchEvent(new CustomEvent("daktarly-photo"));
};

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// What goes inside an avatar box: the picture, or the first letter of the name.
export const avatarInner = (p: Profile, size = 144): string => {
  const entry = read(p.uid);
  if (entry?.pending && entry.thumb) return `<img src="${esc(entry.thumb)}" alt="" />`;

  let photo = p.photo;
  if (!photo) {
    try {
      if (p.role === "hospital_admin") {
        photo = localStorage.getItem(`daktarly_clinic_photo_${p.uid}`) || "";
      } else if (p.role === "doctor_admin") {
        photo = localStorage.getItem(`daktarly_doctor_photo_${p.uid}`) || "";
      } else {
        photo = localStorage.getItem(`daktarly_patient_photo_${p.uid}`) || "";
      }
    } catch {}
  }

  if (photo) {
    const img = photoImg(photo, { w: size, h: size, alt: "", eager: true });
    // The tiny copy is the background while the full picture is loading.
    return entry?.thumb ? img.replace("<img ", `<img style="background:url('${esc(entry.thumb)}') center/cover" `) : img;
  }

  if (p.role === "hospital_admin") {
    return icons.hospital;
  }

  if (p.role === "doctor_admin") {
    return `<svg class="icon icon-avatar-doc" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/><path d="M12 11v3M10.5 12.5h3"/></svg>`;
  }

  if (p.role === "super_admin") {
    return icons.shield;
  }

  return icons.user;
};

export const hasPendingPhoto = (uid: string): boolean => read(uid)?.pending === true;

export type ChangeResult = "uploaded" | "queued";

export type Draft = Prepared;

// Prepares a chosen picture for the preview. Nothing is sent anywhere.
export const prepareDraft = (file: File): Promise<Draft> => prepareSquare(file);

// The one upload that may be running. A second request for the same moment gets the same answer.
let inflight: Promise<ChangeResult> | null = null;

const send = async (uid: string, blob: Blob, thumb: string): Promise<void> => {
  const uploaded = await uploadImage(blob);
  await updateProfile({ photo: uploaded.url });
  write(uid, { thumb, pending: false });
  announce();
};

export const isUploadingPhoto = (): boolean => inflight !== null;

// Uploads the chosen picture: once.
export const saveDraft = (draft: Draft): Promise<ChangeResult> => {
  if (inflight) return inflight;
  inflight = (async (): Promise<ChangeResult> => {
    const session = getSession();
    if (!session) throw new Error("Please log in to change your photo.");
    if (!cloudinaryReady) await uploadImage(new Blob()); // throws the "not connected to Cloudinary" message
    const full = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read that image."));
      reader.readAsDataURL(draft.blob);
    });

    // Local first: the picture is kept on this device before anything is sent, in case the connection drops.
    write(session.uid, { thumb: draft.thumb, full, pending: true });
    announce();
    try {
      await send(session.uid, draft.blob, draft.thumb);
      return "uploaded";
    } catch (e) {
      if (e instanceof UploadNetworkError) return "queued"; // kept on this device, retried when online
      write(session.uid, null); // Cloudinary or Firebase refused it: do not keep retrying
      announce();
      throw e;
    }
  })().finally(() => {
    inflight = null;
  });
  return inflight;
};

export const removePhoto = async (): Promise<void> => {
  const session = getSession();
  if (!session) return;
  await updateProfile({ photo: "" });
  write(session.uid, null);
  announce();
};

// Uploads a picture that was waiting for a connection. Called when the site opens, on login and when the
// browser goes back online. It never runs while another upload is in progress.
export const retryPendingPhoto = (): Promise<void> => {
  const session = getSession();
  if (!session || inflight) return Promise.resolve();
  const entry = read(session.uid);
  if (!entry?.pending || !entry.full) return Promise.resolve();

  const run = (async (): Promise<ChangeResult> => {
    try {
      const blob = await (await fetch(entry.full!)).blob();
      await send(session.uid, blob, entry.thumb);
      return "uploaded";
    } catch (e) {
      if (!(e instanceof UploadNetworkError)) {
        console.warn("Giving up on the waiting picture:", e);
        write(session.uid, null);
        announce();
      }
      return "queued";
    }
  })().finally(() => {
    inflight = null;
  });
  inflight = run;
  return run.then(() => undefined);
};
