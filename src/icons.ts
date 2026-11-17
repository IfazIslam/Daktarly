const svg = (body: string, size = 18): string =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  phone: svg(
    `<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>`,
  ),
  mail: svg(`<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M3 6l9 7 9-7"/>`),
  user: svg(`<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>`),
  arrow: svg(`<path d="M4 12h15M13 6l6 6-6 6"/>`, 16).replace('class="icon"', 'class="icon btn-arrow"'),
  close: svg(`<path d="M5 5l14 14M19 5L5 19"/>`, 22),
  filter: svg(`<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>`),
  star: svg(`<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7z"/>`, 15).replace('fill="none"', 'fill="currentColor"').replace('stroke-width="1.6"', 'stroke-width="1.2"'),
  arrowRight: svg(`<path d="M4 12h15M13 6l6 6-6 6"/>`, 16),
  arrowLeft: svg(`<path d="M20 12H5M11 6l-6 6 6 6"/>`, 16),
  chevron: svg(`<path d="M6 9l6 6 6-6"/>`, 14),
  search: svg(`<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>`),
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
