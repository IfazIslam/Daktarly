const svg = (body: string, size = 20): string =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  phone: svg(
    `<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>`,
  ),
  mail: svg(`<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M3 6l9 7 9-7"/>`),
  user: svg(`<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>`),
  arrow: svg(`<path d="M4 12h15M13 6l6 6-6 6"/>`, 16).replace('class="icon"', 'class="icon btn-arrow"'),
  close: svg(`<path d="M6 6l12 12M18 6L6 18"/>`, 20),
  filter: svg(`<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>`),
  star: svg(`<path d="M12 2.5l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 16.8l-5.6 2.9 1.1-6.2L3 9.1l6.2-.9L12 2.5z"/>`, 16).replace('fill="none"', 'fill="currentColor"').replace('stroke-width="1.8"', 'stroke-width="1.2"'),
  arrowRight: svg(`<path d="M5 12h14M13 6l6 6-6 6"/>`, 16),
  arrowLeft: svg(`<path d="M19 12H5M11 6l-6 6 6 6"/>`, 16),
  chevron: svg(`<path d="M6 9l6 6 6-6"/>`, 14),
  search: svg(`<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>`),
  
  // Navigation & App icons
  home: svg(`<path d="M3 9.5l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-10z"/><path d="M9 21v-7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v7"/>`),
  stethoscope: svg(`<path d="M4.5 4v5a4.5 4.5 0 0 0 9 0V4"/><circle cx="4.5" cy="4" r="1.5"/><circle cx="13.5" cy="4" r="1.5"/><path d="M9 13.5v3a4.5 4.5 0 0 0 9 0v-1.5"/><circle cx="18" cy="12" r="2.5"/>`),
  hospital: svg(`<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M12 8v6M9 11h6"/><rect x="9.5" y="17" width="5" height="4"/>`),
  chat: svg(`<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>`),
  spark: svg(`<path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>`, 18),
  magic: svg(`<path d="M15 4V2m0 16v-2m4-7h2M4 11h2m9.5-6.5l1.5 1.5m-11 11l1.5-1.5m9.5 0l-1.5-1.5m-8-8l1.5 1.5"/><path d="M14 8l-9 9a2.12 2.12 0 0 0 3 3l9-9L14 8z"/>`),
  share: svg(`<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>`),
  install: svg(`<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 18h.01"/><path d="M12 7v6M9.5 10.5l2.5 2.5 2.5-2.5"/>`),
  calendar: svg(`<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>`),
  token: svg(`<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V8z"/><path d="M12 8v8M9 12h6"/>`),
  shield: svg(`<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>`),
  clock: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>`),
  check: svg(`<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>`),
  copy: svg(`<rect x="9" y="9" width="13" height="13" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`),
  pen: svg(`<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>`),
  crop: svg(`<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>`),
  rotate: svg(`<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 8"/><path d="M21 3v5h-5"/>`),
  menu: svg(`<path d="M4 6h16M4 12h16M4 18h16"/>`),
  bell: svg(`<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>`),
  trash: svg(`<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`),
  send: svg(`<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>`),
  plus: svg(`<path d="M12 5v14M5 12h14"/>`),
  info: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M12 12v4"/>`),
  logout: svg(`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>`),
  apple: svg(`<path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.61-.74 1.04-1.79.92-2.87-.9.04-2 .6-2.65 1.34-.56.63-.99 1.67-.86 2.71 1 .08 1.98-.44 2.59-1.18z"/>`),
  android: svg(`<rect x="4" y="9" width="16" height="11" rx="2.5"/><path d="M7 9V7a5 5 0 0 1 10 0v2"/><circle cx="9" cy="5.5" r=".8" fill="currentColor"/><circle cx="15" cy="5.5" r=".8" fill="currentColor"/><path d="M6 3.5l1.5 2M18 3.5l-1.5 2"/>`),

  // Social
  facebook: svg(
    `<path d="M15 4h-2.5A3.5 3.5 0 0 0 9 7.5V10H6.5v3H9v7h3v-7h2.5l.5-3h-3V7.5c0-.3.2-.5.5-.5H15z"/>`,
    20,
  ),
  linkedin: svg(
    `<path d="M4 9h3v11H4z"/><circle cx="5.5" cy="5" r="1.5"/><path d="M10 9h3v1.5A4 4 0 0 1 20 13v7h-3v-6.5a2 2 0 0 0-4 0V20h-3z"/>`,
    20,
  ),
  youtube: svg(`<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.5 9.5v5l4-2.5z"/>`, 20),
  x: svg(`<path d="M4 4h4l12 16h-4zM4 20l6.5-7M20 4l-6.5 7"/>`, 20),
  instagram: svg(
    `<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6"/>`,
    20,
  ),
  gmail: svg(`<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M3 6l9 7 9-7"/>`, 20),
};
