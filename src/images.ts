// Photos live in src/image as 1.jpg, 2.jpg ... (any number). Missing files are simply skipped.
const files = import.meta.glob("./image/*.{jpg,jpeg,png,webp}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export const imageUrl = (n: number): string => {
  const hit = Object.keys(files).find((k) => new RegExp(`/${n}\\.(jpe?g|png|webp)$`, "i").test(k));
  return hit ? files[hit] : "";
};

export const img = (n: number, cls: string): string => {
  const src = imageUrl(n);
  return src ? `<img class="${cls}" src="${src}" alt="" ${n > 1 ? 'loading="lazy"' : ""} />` : "";
};

// Uses image `preferred` when it exists, otherwise falls back to another photo.
export const imgWithFallback = (preferred: number, fallback: number, cls: string): string =>
  img(imageUrl(preferred) ? preferred : fallback, cls);

// Looks up a photo by file name without extension, e.g. namedImageUrl("doctor") finds src/image/doctor.png.
export const namedImageUrl = (name: string): string => {
  const hit = Object.keys(files).find((k) => new RegExp(`/${name}\\.(jpe?g|png|webp)$`, "i").test(k));
  return hit ? files[hit] : "";
};
