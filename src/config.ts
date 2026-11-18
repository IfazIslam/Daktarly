// Placeholder organization details. Replace when real ones exist.
export const org = {
  name: "Daktarly",
  phone: "+880 1731 052 442",
  phoneHref: "+8801731052442",
  email: "ifaz.software.eng@gmail.com",
  // Copyright starts here; the end year follows the current year automatically.
  foundedYear: 2026,
};

export const socials = [
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61577536236600", icon: "facebook" },
  { label: "LinkedIn", href: "www.linkedin.com/in/ifaz-islam-45b74725b", icon: "linkedin" },
  { label: "YouTube", href: "https://www.youtube.com/@HUD_Off", icon: "youtube" },
  { label: "Twitter", href: "https://x.com/IfazIslam2022", icon: "x" },
  { label: "Instagram", href: "https://www.instagram.com/ifaz_islam/", icon: "instagram" },
  { label: "Email", href: `mailto:${org.email}`, icon: "gmail" },
] as const;

// Placeholder numbers for the About section. Big values are shown compactly (10,000 becomes 10K).
export const stats = {
  hospitals: 128,
  doctors: 2400,
  patients: 48500,
};
