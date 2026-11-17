// Images are stored in Cloudinary. Firebase only keeps the image's link (for example users/{uid}.photo).
//
// The browser uploads with an "unsigned upload preset": a setting made in the Cloudinary console that allows
// uploads with just the cloud name. The API secret is never used here (it would be visible to every visitor).
// Delivery links ask Cloudinary to pick the best format (f_auto), quality (q_auto) and size for each place.

const env = import.meta.env;
const CLOUD = env.VITE_CLOUDINARY_CLOUD_NAME ?? "";
const PRESET = env.VITE_CLOUDINARY_UPLOAD_PRESET ?? "";

export const cloudinaryReady = Boolean(CLOUD && PRESET);

const BASE = CLOUD ? `https://res.cloudinary.com/${CLOUD}/image/upload/` : "";

export const isCloudinaryUrl = (url: string): boolean => Boolean(BASE) && url.startsWith(BASE);

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

interface Size {
  w: number;
  h?: number; // with h the picture is cropped to fit; without it only the width is limited
}

// A delivery link at a given size, in the best format and quality. Other links are returned unchanged.
export const optimizedUrl = (url: string, size: Size): string => {
  if (!isCloudinaryUrl(url)) return url;
  const crop = size.h ? `c_fill,g_auto,w_${size.w},h_${size.h}` : `c_limit,w_${size.w}`;
  return `${BASE}f_auto,q_auto,${crop}/${url.slice(BASE.length)}`;
};

interface ImgOptions extends Size {
  alt?: string;
  eager?: boolean; // above the fold: load at once instead of lazily
}

// An <img> that loads the right size for the screen (1x and 2x), lazily, without blocking the page.
// Cloudinary pictures are requested with CORS so the service worker can keep them in the browser cache.
export const photoImg = (url: string, o: ImgOptions): string => {
  const alt = esc(o.alt ?? "");
  if (!isCloudinaryUrl(url)) return `<img src="${esc(url)}" alt="${alt}" decoding="async" />`;
  const one = optimizedUrl(url, { w: o.w, h: o.h });
  const two = optimizedUrl(url, { w: o.w * 2, h: o.h ? o.h * 2 : undefined });
  const dims = o.h ? ` width="${o.w}" height="${o.h}"` : "";
  return `<img src="${esc(one)}" srcset="${esc(one)} 1x, ${esc(two)} 2x" alt="${alt}"${dims} crossorigin="anonymous" decoding="async" loading="${o.eager ? "eager" : "lazy"}" />`;
};

// ---------- Preparing and uploading ----------

export const MAX_ORIGINAL_MB = 10;

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image. Please choose a JPG, PNG or WebP picture."));
    };
    img.src = url;
  });

const square = (img: HTMLImageElement, side: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const s = Math.min(img.width, img.height);
  canvas.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, side, side);
  return canvas;
};

export interface Prepared {
  blob: Blob; // a 512 pixel square JPEG, the one that is uploaded
  thumb: string; // a tiny data link, shown at once while the real picture loads
}

// Shrinks a chosen picture before it is sent: small uploads are fast, and phones take photos of many megabytes.
export const prepareSquare = async (file: File): Promise<Prepared> => {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a picture file.");
  if (file.size > MAX_ORIGINAL_MB * 1024 * 1024) throw new Error(`That picture is larger than ${MAX_ORIGINAL_MB} MB. Please choose a smaller one.`);
  const img = await loadImage(file);
  const big = square(img, 512);
  const blob = await new Promise<Blob>((resolve, reject) =>
    big.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not prepare that image."))), "image/jpeg", 0.85),
  );
  return { blob, thumb: square(img, 64).toDataURL("image/jpeg", 0.6) };
};

// The network failed (offline, timeout): the upload can be tried again later. A reply from Cloudinary that
// says "no" is a different error and is not retried.
export class UploadNetworkError extends Error {}

export interface Uploaded {
  url: string; // the link to keep in Firebase
  publicId: string;
}

export const uploadImage = async (blob: Blob): Promise<Uploaded> => {
  if (!cloudinaryReady) {
    throw new Error("Daktarly is not connected to Cloudinary yet. Check VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env, then restart the site.");
  }
  const form = new FormData();
  form.append("file", blob);
  form.append("upload_preset", PRESET);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 45000);
  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: "POST", body: form, signal: controller.signal });
  } catch {
    throw new UploadNetworkError("Could not reach the image server.");
  } finally {
    window.clearTimeout(timer);
  }

  const data = (await response.json().catch(() => ({}))) as { secure_url?: string; public_id?: string; error?: { message?: string } };
  if (!response.ok || !data.secure_url) {
    const message = data.error?.message ?? "";
    console.error("Cloudinary upload failed:", message || response.status);
    throw new Error(
      /preset/i.test(message)
        ? "Image uploads are not set up yet (the Cloudinary upload preset is missing or not unsigned)."
        : "The picture could not be uploaded. Please try again.",
    );
  }
  return { url: data.secure_url, publicId: data.public_id ?? "" };
};

// ---------- Documents (PDF, JPG, PNG) for doctor and hospital applications ----------
// Uses the same unsigned upload. PDFs go to the "raw" endpoint and pictures to the "image" endpoint, always into
// the documents folder (see DOCS_FOLDER). A separate unsigned preset can be set in VITE_CLOUDINARY_DOCS_PRESET; if it is not set, the picture preset is used.
// The link that comes back is not guessable, and it is only ever shown to the Daktarly administrator.

const DOCS_PRESET = env.VITE_CLOUDINARY_DOCS_PRESET?.trim() || PRESET;

// Documents go to their own Cloudinary folder, never into the profile pictures folder.
// The folder is sent with every upload, so it applies even if the upload preset has a different folder set.
export const DOCS_FOLDER = (env.VITE_CLOUDINARY_DOCS_FOLDER ?? "").trim() || "daktarly/documents";

// PDFs are uploaded as "raw" files. Cloudinary then serves the file as it is, so the link opens in the browser's
// own PDF viewer. (As an "image" upload, a PDF is passed through Cloudinary's image delivery, which is blocked by
// default for PDFs and left the page blank, waiting for Cloudinary.) JPG and PNG scans stay normal images.
const isPdf = (file: File): boolean => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export const uploadDocument = async (file: File): Promise<string> => {
  if (!CLOUD || !DOCS_PRESET) {
    throw new Error("Daktarly is not connected to Cloudinary yet. Check VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env, then restart the site.");
  }
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", DOCS_PRESET);
  form.append("folder", DOCS_FOLDER);
  form.append("asset_folder", DOCS_FOLDER);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 120000);
  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/${isPdf(file) ? "raw" : "image"}/upload`, { method: "POST", body: form, signal: controller.signal });
  } catch {
    throw new UploadNetworkError(`Could not upload “${file.name}”. Please check your connection and try again.`);
  } finally {
    window.clearTimeout(timer);
  }

  const data = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!response.ok || !data.secure_url) {
    const message = data.error?.message ?? "";
    console.error("Cloudinary document upload failed:", message || response.status);
    throw new Error(
      /preset/i.test(message)
        ? "Document uploads are not set up yet (the Cloudinary upload preset is missing or not unsigned)."
        : `“${file.name}” could not be uploaded. Please try again.`,
    );
  }
  return data.secure_url;
};
