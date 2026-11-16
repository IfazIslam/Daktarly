// Sample hospitals and clinics. The names and areas are real places in Dhaka; the contact details and
// opening hours below are placeholders until each hospital joins Daktarly and gives its own.
// This file is the seed for the "clinics" collection in Firestore (npm run seed) and the fallback the
// site uses when the database has no clinics yet. The pages read clinics through catalog.ts.

export interface Clinic {
  id: string; // readable id, also used in the page address (#/clinic/<id>)
  name: string;
  kind: "Hospital" | "Clinic";
  area: string;
  address: string;
  phone: string;
  hours: string[];
  about: string;
  photo?: string; // a picture of the building (hospitals will upload their own later)
  services: string[]; // what the hospital offers, in its own words
  treatments: string[]; // treatments and procedures it provides
  advancements: string[]; // modern equipment and strengths
  limitations: string[]; // honest things patients should know
}

type Basic = Pick<Clinic, "id" | "name" | "kind" | "area">;

const basics: Basic[] = [
  { id: "ad-din-womens-medical-college-hospital", name: "Ad-din Women’s Medical College Hospital", kind: "Hospital", area: "Moghbazar" },
  { id: "anwer-khan-modern-medical-college-hospital", name: "Anwer Khan Modern Medical College Hospital", kind: "Hospital", area: "Dhanmondi" },
  { id: "bangabandhu-sheikh-mujib-medical-university-bsmmu", name: "Bangabandhu Sheikh Mujib Medical University (BSMMU)", kind: "Hospital", area: "Shahbag" },
  { id: "bangladesh-specialized-hospital", name: "Bangladesh Specialized Hospital", kind: "Hospital", area: "Shyamoli" },
  { id: "birdem-general-hospital", name: "BIRDEM General Hospital", kind: "Hospital", area: "Shahbag" },
  { id: "central-hospital", name: "Central Hospital", kind: "Hospital", area: "Green Road" },
  { id: "dhaka-medical-college-hospital", name: "Dhaka Medical College Hospital", kind: "Hospital", area: "Shahbag" },
  { id: "dhaka-shishu-hospital", name: "Dhaka Shishu Hospital", kind: "Hospital", area: "Agargaon" },
  { id: "evercare-hospital-dhaka", name: "Evercare Hospital Dhaka", kind: "Hospital", area: "Bashundhara R/A" },
  { id: "green-life-medical-college-hospital", name: "Green Life Medical College Hospital", kind: "Hospital", area: "Green Road" },
  { id: "holy-family-red-crescent-medical-college-hospital", name: "Holy Family Red Crescent Medical College Hospital", kind: "Hospital", area: "Eskaton" },
  { id: "ibn-sina-hospital", name: "Ibn Sina Hospital", kind: "Hospital", area: "Dhanmondi" },
  { id: "kurmitola-general-hospital", name: "Kurmitola General Hospital", kind: "Hospital", area: "Cantonment" },
  { id: "labaid-specialized-hospital", name: "Labaid Specialized Hospital", kind: "Hospital", area: "Dhanmondi" },
  { id: "mitford-hospital-sir-salimullah-medical-college", name: "Mitford Hospital (Sir Salimullah Medical College)", kind: "Hospital", area: "Old Dhaka" },
  { id: "national-institute-of-cardiovascular-diseases-nicvd", name: "National Institute of Cardiovascular Diseases (NICVD)", kind: "Hospital", area: "Agargaon" },
  { id: "national-institute-of-neurosciences-and-hospital", name: "National Institute of Neurosciences & Hospital", kind: "Hospital", area: "Agargaon" },
  { id: "popular-medical-college-hospital", name: "Popular Medical College Hospital", kind: "Hospital", area: "Dhanmondi" },
  { id: "samorita-hospital", name: "Samorita Hospital", kind: "Hospital", area: "Panthapath" },
  { id: "shaheed-suhrawardy-medical-college-hospital", name: "Shaheed Suhrawardy Medical College Hospital", kind: "Hospital", area: "Agargaon" },
  { id: "square-hospitals", name: "Square Hospitals", kind: "Hospital", area: "Panthapath" },
  { id: "united-hospital", name: "United Hospital", kind: "Hospital", area: "Gulshan 2" },
  { id: "uttara-adhunik-medical-college-hospital", name: "Uttara Adhunik Medical College Hospital", kind: "Hospital", area: "Uttara" },
  { id: "partner-clinic-mirpur-10", name: "Partner Clinic", kind: "Clinic", area: "Mirpur 10" },
  { id: "partner-clinic-mirpur-1", name: "Partner Clinic", kind: "Clinic", area: "Mirpur 1" },
];

const SAMPLE_PHONE = "+880 1234 567 890";

// Partner Clinic is made up, so it can show sample details. The real hospitals above are left empty on
// purpose: we do not make claims about them. They add their own details when they join Daktarly.
const sampleDetails = {
  services: ["General check-ups", "Child health and vaccination", "Basic lab tests", "Online appointment booking"],
  treatments: ["Treatment of common illnesses", "Blood pressure and sugar monitoring", "Minor wound care"],
  advancements: ["Appointments and tokens through Daktarly", "Digital patient records"],
  limitations: ["No emergency care or inpatient beds", "Complex cases are referred to a hospital"],
};

export const clinics: Clinic[] = basics.map((b) => ({
  ...b,
  ...(b.kind === "Clinic" ? sampleDetails : { services: [], treatments: [], advancements: [], limitations: [] }),
  address: `${b.area}, Dhaka`,
  phone: SAMPLE_PHONE,
  hours:
    b.kind === "Hospital"
      ? ["Emergency: open 24 hours", "Outpatient: Saturday to Thursday, 9:00 am to 9:00 pm"]
      : ["Saturday to Thursday: 4:00 pm to 10:00 pm", "Friday: closed"],
  about:
    b.kind === "Hospital"
      ? `${b.name} is a hospital in ${b.area}, Dhaka. Its doctors listed on Daktarly are shown below.`
      : `A partner clinic in ${b.area}, Dhaka. Its doctors listed on Daktarly are shown below.`,
}));
