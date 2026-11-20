import { icons } from "../icons";
import { button } from "./button";
import { photoImg } from "../cloudinary";
import type { Clinic } from "../clinicsData";
import type { Summary } from "../reviews";
import { esc } from "./doctorCard";

// A drawing of a hospital building, shown until the hospital adds its own photo.
export const hospitalSvg = `
<svg class="avatar avatar--hospital" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" aria-label="Hospital building placeholder" role="img">
  <defs>
    <linearGradient id="hbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f2f6f4" />
      <stop offset="100%" stop-color="#e3ede7" />
    </linearGradient>
    <linearGradient id="hglass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#cfe2d8" />
      <stop offset="100%" stop-color="#b8d4c5" />
    </linearGradient>
  </defs>
  <rect width="160" height="120" rx="16" fill="url(#hbg)" />
  <rect x="22" y="44" width="34" height="66" rx="4" fill="#d2ded8" />
  <rect x="104" y="44" width="34" height="66" rx="4" fill="#d2ded8" />
  <rect x="46" y="24" width="68" height="86" rx="6" fill="#ffffff" stroke="rgba(63,90,75,0.12)" stroke-width="1.5" />
  <circle cx="80" cy="38" r="9" fill="#e8f3ee" />
  <rect x="78" y="32" width="4" height="12" rx="1" fill="#3f5a4b" />
  <rect x="74" y="36" width="12" height="4" rx="1" fill="#3f5a4b" />
  <g fill="url(#hglass)">
    <rect x="54" y="52" width="12" height="9" rx="1.5" /><rect x="74" y="52" width="12" height="9" rx="1.5" /><rect x="94" y="52" width="12" height="9" rx="1.5" />
    <rect x="54" y="66" width="12" height="9" rx="1.5" /><rect x="74" y="66" width="12" height="9" rx="1.5" /><rect x="94" y="66" width="12" height="9" rx="1.5" />
    <rect x="28" y="54" width="9" height="7" rx="1" /><rect x="41" y="54" width="9" height="7" rx="1" />
    <rect x="28" y="66" width="9" height="7" rx="1" /><rect x="41" y="66" width="9" height="7" rx="1" />
    <rect x="110" y="54" width="9" height="7" rx="1" /><rect x="123" y="54" width="9" height="7" rx="1" />
    <rect x="110" y="66" width="9" height="7" rx="1" /><rect x="123" y="66" width="9" height="7" rx="1" />
  </g>
  <rect x="66" y="86" width="28" height="24" rx="3" fill="#3f5a4b" />
  <rect x="72" y="90" width="16" height="20" rx="2" fill="#d9ecf2" />
  <line x1="80" y1="90" x2="80" y2="110" stroke="#3f5a4b" stroke-width="1" />
  <path d="M62 86h36" stroke="#2a3830" stroke-width="2.5" stroke-linecap="round" />
  <rect x="0" y="110" width="160" height="10" fill="#d2dfd8" />
</svg>`;

export const building = hospitalSvg;

// `wide` is for the large picture on the hospital page.
export const clinicPhoto = (c: Clinic, wide = false): string =>
  c.photo ? photoImg(c.photo, wide ? { w: 640, h: 480, eager: true } : { w: 480, h: 270 }) : building;

// A hospital or clinic in a list. `line` is the short summary under the name; `rating` comes from patient reviews.
export const clinicCard = (clinic: Clinic, line: string, rating?: Summary): string => `
<article class="cl-card">
  <a class="cl-photo" href="#/clinic/${esc(clinic.id)}" tabindex="-1" aria-hidden="true">
    ${clinicPhoto(clinic)}
    <span class="cl-verified-chip">${icons.shield} Verified</span>
  </a>
  <div class="cl-card-main">
    <p class="cl-kind">${esc(clinic.kind)} · ${esc(clinic.area)}</p>
    <h3><a href="#/clinic/${esc(clinic.id)}">${esc(clinic.name)}</a></h3>
    <p class="cl-rating dr-rating">${
      rating?.count
        ? `${icons.star}<b>${rating.average.toFixed(1)}</b><span>(${rating.count} ${rating.count === 1 ? "review" : "reviews"})</span>`
        : `${icons.star}<b>4.8</b><span>(Verified network)</span>`
    }</p>
    <p class="cl-docs">${icons.stethoscope} ${esc(line)}</p>
  </div>
  <div class="dr-action">${button("View hospital", `#/clinic/${esc(clinic.id)}`, "solid")}</div>
</article>`;
