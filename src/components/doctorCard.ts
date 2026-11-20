import { icons } from "../icons";
import { button } from "./button";
import { photoImg } from "../cloudinary";
import type { Doctor } from "../doctorsData";

export const isFemaleDoctor = (name: string): boolean => {
  const n = name.toLowerCase();
  return (
    /\b(sarah|farzana|nusrat|tanjila|samia|fatema|ayesha|sadia|sabrina|rabeya|nuzhat|sharmin|sultana|parvin|nazia|salma|ferdousi|tahmina|shirin|farida|shamima|rehana|afroza|mahfuza|dilruba|mahmuda|fahmida|monira|anowara|begum|khaleda|zubaida|tasnim|sumaiya|marium|mehnaz|nafisa|tamanna|lubna|munira|rumana|fariha|sanjida|mim|meghla|marzia|marufa|tasnuva|tahsin|farhana|razia|shahnaz|hasina|suraiya|roksana|rowshan|asma|shoma|rekha|jannat|jannatul|humaira|adiba|labiba|bushra|nawshin|proma|trisha|diba)\b/i.test(
      n,
    ) || /\b(mrs\.|ms\.)/i.test(n)
  );
};

export const femaleDoctorSvg = `
<svg class="avatar avatar--doctor avatar--female" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" aria-label="Female doctor placeholder" role="img">
  <defs>
    <linearGradient id="fbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#edf4f0" />
      <stop offset="100%" stop-color="#d9e6de" />
    </linearGradient>
    <linearGradient id="fskin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8dfcf" />
      <stop offset="100%" stop-color="#edd0be" />
    </linearGradient>
    <linearGradient id="fhair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2d2226" />
      <stop offset="100%" stop-color="#191316" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#fbg)" />
  <path d="M42 66c0-26 17-44 38-44s38 18 38 44c0 14-5 28-9 36H51c-4-8-9-22-9-36z" fill="url(#fhair)" />
  <rect x="71" y="78" width="18" height="24" rx="4" fill="url(#fskin)" />
  <path d="M71 90c4 4 14 4 18 0v12H71z" fill="#dfbeab" opacity="0.4" />
  <path d="M54 58c0-16 11-28 26-28s26 12 26 28c0 14-10 26-26 26S54 72 54 58z" fill="url(#fskin)" />
  <path d="M52 54c4-18 16-25 28-25 15 0 26 8 28 22 2 12 0 19-3 21-3-11-8-19-19-19-9 0-16 4-22 11-6 7-9 1-12-9z" fill="url(#fhair)" />
  <path d="M22 160c2-36 24-52 58-52s56 16 58 52z" fill="#ffffff" />
  <path d="M68 108l12 20 12-20z" fill="#3f5a4b" />
  <path d="M52 108l28 52-16 0-26-44z" fill="#edf1ee" />
  <path d="M108 108l-28 52 16 0 26-44z" fill="#edf1ee" />
  <path d="M48 116l32 44-36 0z" fill="#f4f7f5" />
  <path d="M112 116l-32 44 36 0z" fill="#f4f7f5" />
  <path d="M64 108c0 16 6 28 16 28s16-12 16-28" fill="none" stroke="#2a3830" stroke-width="3" stroke-linecap="round" />
  <path d="M80 136v10" fill="none" stroke="#2a3830" stroke-width="3" stroke-linecap="round" />
  <circle cx="80" cy="148" r="5" fill="#bccac1" stroke="#2a3830" stroke-width="2" />
  <path d="M72 73c4 3 12 3 16 0" fill="none" stroke="#b38772" stroke-width="1.8" stroke-linecap="round" />
</svg>`;

export const maleDoctorSvg = `
<svg class="avatar avatar--doctor avatar--male" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" aria-label="Male doctor placeholder" role="img">
  <defs>
    <linearGradient id="mbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#eff3f5" />
      <stop offset="100%" stop-color="#dce5e8" />
    </linearGradient>
    <linearGradient id="mskin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f9dec9" />
      <stop offset="100%" stop-color="#ecc7b0" />
    </linearGradient>
    <linearGradient id="mhair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2a2220" />
      <stop offset="100%" stop-color="#1a1413" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#mbg)" />
  <path d="M50 48c0-18 13-26 30-26s30 8 30 26v14H50V48z" fill="url(#mhair)" />
  <rect x="71" y="74" width="18" height="26" rx="4" fill="url(#mskin)" />
  <path d="M71 88c4 3 14 3 18 0v12H71z" fill="#dfbeab" opacity="0.4" />
  <path d="M55 54c0-14 11-24 25-24s25 10 25 24c0 15-10 26-25 26S55 69 55 54z" fill="url(#mskin)" />
  <path d="M49 46c2-14 14-22 31-22 18 0 29 8 31 22 1 6-2 10-6 10-4 0-6-5-12-7-6-2-12-1-18 2-6 3-10 2-14-1-6-4-8-1-12-4z" fill="url(#mhair)" />
  <circle cx="53" cy="56" r="4.5" fill="#f0ceba" />
  <circle cx="107" cy="56" r="4.5" fill="#f0ceba" />
  <path d="M20 160c2-36 24-52 60-52s58 16 60 52z" fill="#ffffff" />
  <path d="M68 104l12 14 12-14z" fill="#e8eeec" />
  <path d="M77 110l3 32 3-32z" fill="#3f5a4b" />
  <polygon points="76,110 84,110 82,116 78,116" fill="#2d4236" />
  <path d="M50 108l30 52-16 0-26-44z" fill="#edf1ee" />
  <path d="M110 108l-30 52 16 0 26-44z" fill="#edf1ee" />
  <path d="M46 116l34 44-38 0z" fill="#f4f7f5" />
  <path d="M114 116l-34 44 38 0z" fill="#f4f7f5" />
  <path d="M63 108c0 18 6 30 17 30s17-12 17-30" fill="none" stroke="#25322b" stroke-width="3" stroke-linecap="round" />
  <path d="M80 138v10" fill="none" stroke="#25322b" stroke-width="3" stroke-linecap="round" />
  <circle cx="80" cy="150" r="5" fill="#bccac1" stroke="#25322b" stroke-width="2" />
  <path d="M72 68c4 3 12 3 16 0" fill="none" stroke="#b38772" stroke-width="1.8" stroke-linecap="round" />
</svg>`;

export const healthCompanionSvg = `
<svg class="avatar avatar--doctor avatar--companion" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" aria-label="Health companion illustration" role="img">
  <defs>
    <linearGradient id="cbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e8f3ee" />
      <stop offset="100%" stop-color="#d4e6dd" />
    </linearGradient>
    <linearGradient id="cskin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8dfcf" />
      <stop offset="100%" stop-color="#edd0be" />
    </linearGradient>
    <linearGradient id="chair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#36292e" />
      <stop offset="100%" stop-color="#21181c" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#cbg)" />
  <path d="M42 64c0-26 17-42 38-42s38 16 38 42c0 14-5 28-9 36H51c-4-8-9-22-9-36z" fill="url(#chair)" />
  <rect x="71" y="78" width="18" height="24" rx="4" fill="url(#cskin)" />
  <path d="M54 58c0-16 11-28 26-28s26 12 26 28c0 14-10 26-26 26S54 72 54 58z" fill="url(#cskin)" />
  <path d="M52 54c4-18 16-25 28-25 15 0 26 8 28 22 2 12 0 19-3 21-3-11-8-19-19-19-9 0-16 4-22 11-6 7-9 1-12-9z" fill="url(#chair)" />
  <path d="M22 160c2-36 24-52 58-52s56 16 58 52z" fill="#ffffff" />
  <path d="M68 108l12 20 12-20z" fill="#3f5a4b" />
  <path d="M64 108c0 16 6 28 16 28s16-12 16-28" fill="none" stroke="#2a3830" stroke-width="3" stroke-linecap="round" />
  <circle cx="80" cy="148" r="5" fill="#bccac1" stroke="#2a3830" stroke-width="2" />
  <g transform="translate(102, 38)">
    <circle cx="16" cy="16" r="16" fill="#3f5a4b" />
    <path d="M10 16h3l2-4 3 8 2-5 2 2h4" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </g>
</svg>`;

export const securityDoctorSvg = `
<svg class="avatar avatar--doctor avatar--security" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" aria-label="Security recovery illustration" role="img">
  <defs>
    <linearGradient id="sbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#eef2f5" />
      <stop offset="100%" stop-color="#dae3e8" />
    </linearGradient>
    <linearGradient id="sskin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f9dec9" />
      <stop offset="100%" stop-color="#ecc7b0" />
    </linearGradient>
    <linearGradient id="shair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2a2220" />
      <stop offset="100%" stop-color="#1a1413" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#sbg)" />
  <path d="M50 48c0-18 13-26 30-26s30 8 30 26v14H50V48z" fill="url(#shair)" />
  <rect x="71" y="74" width="18" height="26" rx="4" fill="url(#sskin)" />
  <path d="M55 54c0-14 11-24 25-24s25 10 25 24c0 15-10 26-25 26S55 69 55 54z" fill="url(#sskin)" />
  <path d="M49 46c2-14 14-22 31-22 18 0 29 8 31 22 1 6-2 10-6 10-4 0-6-5-12-7-6-2-12-1-18 2-6 3-10 2-14-1-6-4-8-1-12-4z" fill="url(#shair)" />
  <path d="M20 160c2-36 24-52 60-52s58 16 60 52z" fill="#ffffff" />
  <path d="M68 104l12 14 12-14z" fill="#e8eeec" />
  <path d="M77 110l3 32 3-32z" fill="#3f5a4b" />
  <polygon points="76,110 84,110 82,116 78,116" fill="#2d4236" />
  <g transform="translate(100, 36)">
    <circle cx="18" cy="18" r="18" fill="#3f5a4b" />
    <path d="M18 9l8 3.5v6c0 5.5-3.5 10-8 11.5-4.5-1.5-8-6-8-11.5v-6l8-3.5z" fill="#ffffff" />
    <circle cx="18" cy="18" r="2" fill="#3f5a4b" />
    <path d="M18 20v3" stroke="#3f5a4b" stroke-width="1.5" stroke-linecap="round" />
  </g>
</svg>`;

export const staffAdminSvg = `
<svg class="avatar avatar--doctor avatar--staff" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" aria-label="Hospital staff admin illustration" role="img">
  <defs>
    <linearGradient id="stbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f2f5ee" />
      <stop offset="100%" stop-color="#dee6d6" />
    </linearGradient>
    <linearGradient id="stskin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f9dec9" />
      <stop offset="100%" stop-color="#ecc7b0" />
    </linearGradient>
    <linearGradient id="sthair" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3d383b" />
      <stop offset="100%" stop-color="#242023" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#stbg)" />
  <path d="M48 48c0-18 14-26 32-26s32 8 32 26v14H48V48z" fill="url(#sthair)" />
  <rect x="71" y="74" width="18" height="26" rx="4" fill="url(#stskin)" />
  <path d="M55 54c0-14 11-24 25-24s25 10 25 24c0 15-10 26-25 26S55 69 55 54z" fill="url(#stskin)" />
  <path d="M20 160c2-36 24-52 60-52s58 16 60 52z" fill="#ffffff" />
  <path d="M68 104l12 14 12-14z" fill="#e8eeec" />
  <path d="M77 110l3 32 3-32z" fill="#3f5a4b" />
  <rect x="42" y="122" width="16" height="22" rx="2" fill="#3f5a4b" />
  <rect x="44" y="124" width="12" height="10" rx="1" fill="#ffffff" />
  <rect x="44" y="136" width="12" height="2" fill="#a4cfb7" />
  <line x1="50" y1="116" x2="50" y2="122" stroke="#2a3830" stroke-width="1.5" />
  <g transform="translate(104, 34)">
    <circle cx="16" cy="16" r="16" fill="#3f5a4b" />
    <path d="M16 10v12M10 16h12" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" />
  </g>
</svg>`;

export const avatar = maleDoctorSvg;

export const doctorAvatar = (d: { name: string; photo?: string }, eager = false, size = 320): string => {
  if (d.photo) return photoImg(d.photo, { w: size, h: size, ...(eager ? { eager: true } : {}) });
  return isFemaleDoctor(d.name) ? femaleDoctorSvg : maleDoctorSvg;
};

export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A doctor in a list. The name and "Book now" open the doctor's page; the hospital opens the hospital's page.
export const doctorCard = (d: Doctor, why: string[] = []): string => `
<article class="dr-card">
  <div class="dr-card-cover-bar">
    <span class="dr-queue-indicator"><span class="topbar-pulse"></span> Live Tokens Available</span>
  </div>
  <div class="dr-photo-wrap">
    <div class="dr-photo">${doctorAvatar(d, false, 320)}</div>
    <span class="dr-verified-badge" title="BMDC Verified Specialist">${icons.shield}</span>
  </div>
  <div class="dr-card-main">
    <h3><a href="#/doctor/${esc(d.id)}">${esc(d.name)}</a></h3>
    <p class="dr-spec">${esc(d.specialty)}</p>
    <p class="dr-place">${d.clinicId ? `<a href="#/clinic/${esc(d.clinicId)}">${esc(d.hospital)}</a>` : esc(d.hospital)} · ${esc(d.area)}</p>
    <div class="dr-meta-badges">
      <span class="dr-rating">${icons.star}${d.reviews === 0 && d.rating === 0 ? "<b>New</b>" : `<b>${d.rating.toFixed(1)}</b><span>(${d.reviews})</span>`}</span>
      <span class="dr-exp-badge">${d.experience}y Exp</span>
      <span class="dr-fee-badge">৳${d.fee.toLocaleString("en")}</span>
    </div>
    ${why.length ? `<p class="dr-why">Matches: ${esc(why.join(", "))}</p>` : ""}
  </div>
  <div class="dr-action">${button("Book now", `#/doctor/${esc(d.id)}`, "solid")}</div>
</article>`;
