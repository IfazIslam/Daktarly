import { icons } from "../icons";
import { button } from "./button";
import { photoImg } from "../cloudinary";
import type { Doctor } from "../doctorsData";

export const avatar = `
<svg class="avatar" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect class="avatar-bg" width="120" height="90" />
  <circle class="avatar-fg" cx="60" cy="36" r="15" />
  <path class="avatar-fg" d="M27 90c0-19 14-29 33-29s33 10 33 29z" />
</svg>`;

export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A doctor in a list. The name and "Book now" open the doctor's page; the hospital opens the hospital's page.
export const doctorCard = (d: Doctor, why: string[] = []): string => `
<article class="dr-card">
  <div class="dr-photo">${d.photo ? photoImg(d.photo, { w: 320, h: 320 }) : avatar}</div>
  <h3><a href="#/doctor/${esc(d.id)}">${esc(d.name)}</a></h3>
  <p class="dr-spec">${esc(d.specialty)}</p>
  <p class="dr-place">${d.clinicId ? `<a href="#/clinic/${esc(d.clinicId)}">${esc(d.hospital)}</a>` : esc(d.hospital)} · ${esc(d.area)}</p>
  <p class="dr-meta">
    <span class="dr-rating">${icons.star}${d.reviews === 0 && d.rating === 0 ? "<b>New</b>" : `<b>${d.rating.toFixed(1)}</b><span>(${d.reviews} reviews)</span>`}</span>
    <span class="dr-fee">৳${d.fee.toLocaleString("en")}</span>
  </p>
  ${why.length ? `<p class="dr-why">Matches: ${esc(why.join(", "))}</p>` : ""}
  <div class="dr-action">${button("Book now", `#/doctor/${esc(d.id)}`, "solid")}</div>
</article>`;
