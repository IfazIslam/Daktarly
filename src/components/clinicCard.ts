import { icons } from "../icons";
import { button } from "./button";
import { photoImg } from "../cloudinary";
import type { Clinic } from "../clinicsData";
import type { Summary } from "../reviews";
import { esc } from "./doctorCard";

// A drawing of a hospital building, shown until the hospital adds its own photo.
export const building = `
<svg class="avatar" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect class="avatar-bg" width="120" height="90" />
  <rect class="avatar-fg" x="30" y="26" width="60" height="64" />
  <rect class="avatar-bg" x="55" y="12" width="10" height="26" />
  <rect class="avatar-bg" x="49" y="18" width="22" height="10" />
  <rect class="avatar-bg" x="38" y="40" width="10" height="9" /><rect class="avatar-bg" x="55" y="40" width="10" height="9" /><rect class="avatar-bg" x="72" y="40" width="10" height="9" />
  <rect class="avatar-bg" x="38" y="56" width="10" height="9" /><rect class="avatar-bg" x="72" y="56" width="10" height="9" />
  <rect class="avatar-bg" x="53" y="68" width="14" height="22" />
</svg>`;

// `wide` is for the large picture on the hospital page.
export const clinicPhoto = (c: Clinic, wide = false): string =>
  c.photo ? photoImg(c.photo, wide ? { w: 640, h: 480, eager: true } : { w: 480, h: 270 }) : building;

// A hospital or clinic in a list. `line` is the short summary under the name; `rating` comes from patient reviews.
export const clinicCard = (clinic: Clinic, line: string, rating?: Summary): string => `
<article class="cl-card">
  <a class="cl-photo" href="#/clinic/${esc(clinic.id)}" tabindex="-1" aria-hidden="true">${clinicPhoto(clinic)}</a>
  <p class="cl-kind">${esc(clinic.kind)} · ${esc(clinic.area)}</p>
  <h3><a href="#/clinic/${esc(clinic.id)}">${esc(clinic.name)}</a></h3>
  <p class="cl-rating dr-rating">${
    rating?.count
      ? `${icons.star}<b>${rating.average.toFixed(1)}</b><span>(${rating.count} ${rating.count === 1 ? "review" : "reviews"})</span>`
      : `<span>No reviews yet</span>`
  }</p>
  <p class="cl-docs">${esc(line)}</p>
  <div class="dr-action">${button("View details", `#/clinic/${esc(clinic.id)}`, "solid")}</div>
</article>`;
