// Placeholder organization details. Replace when real ones exist.
export const org = {
  name: "Daktarly",
  phone: "+880 1234 567 890",
  phoneHref: "+8801234567890",
  email: "hello@daktarly.example",
  // Copyright starts here; the end year follows the current year automatically.
  foundedYear: 2026,
};

export const socials = [
  { label: "Facebook", href: "https://www.facebook.com/", icon: "facebook" },
  { label: "LinkedIn", href: "https://www.linkedin.com/", icon: "linkedin" },
  { label: "YouTube", href: "https://www.youtube.com/", icon: "youtube" },
  { label: "Twitter", href: "https://twitter.com/", icon: "x" },
  { label: "Instagram", href: "https://www.instagram.com/", icon: "instagram" },
  { label: "Email", href: `mailto:${org.email}`, icon: "gmail" },
] as const;

// Placeholder numbers for the About section. Big values are shown compactly (10,000 becomes 10K).
export const stats = {
  hospitals: 128,
  doctors: 2400,
  patients: 48500,
};
