// Sample doctors. The doctors are made up; hospitals and areas are real places in Dhaka.
// This file is the seed for the "doctors" collection in Firestore (npm run seed) and the fallback the
// site uses when the database has no doctors yet. The pages read doctors through catalog.ts.
export type Slot = "morning" | "afternoon" | "evening";

export interface Doctor {
  id: string; // readable id, also used in the page address (#/doctor/<id>)
  clinicId: string; // the hospital or clinic where the doctor practises (see clinicsData.ts)
  name: string;
  phone?: string;
  specialty: string;
  hospital: string;
  area: string;
  rating: number;
  reviews: number;
  fee: number; // the fee for a new patient
  feeFollowUp?: number; // the lower fee for a patient who visited recently (0 or missing: the same fee)
  followUpDays?: number; // how many days after a visit the follow-up fee applies
  days: number[]; // 0 = Sunday ... 6 = Saturday
  slots: Slot[];
  capacity: number; // patients the doctor sees in one session (morning, afternoon or evening)
  degrees: string;
  experience: number; // years
  about: string; // short description
  bio: string; // the doctor's own words about themselves (doctors will write this themselves later)
  treats: string[]; // what the doctor treats
  keywords: string[];
  photo?: string;
  treated?: number; // patients the doctor has seen (checked out), kept up to date by the check-out step
}

export const getDoctorPhone = (doctorId: string, customPhone?: string, fallbackPhone?: string): string => {
  if (customPhone && customPhone.trim()) return customPhone.trim();
  if (fallbackPhone && fallbackPhone.trim()) return fallbackPhone.trim();
  let hash = 0;
  for (let i = 0; i < doctorId.length; i++) {
    hash = (hash << 5) - hash + doctorId.charCodeAt(i);
    hash |= 0;
  }
  const prefixes = ["01711", "01819", "01712", "01911", "01678", "01715", "01817", "01914", "01716", "01811"];
  const prefix = prefixes[Math.abs(hash) % prefixes.length];
  const num = String(Math.abs(hash * 31) % 900000 + 100000);
  return `${prefix}-${num}`;
};

const sortNatural = (list: string[]): string[] =>
  [...list].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

export const places: string[] = sortNatural([
  "Agargaon", "Azimpur", "Badda", "Banani", "Banasree", "Bangla Motor", "Baridhara", "Bashundhara R/A",
  "Cantonment", "Demra", "Dhanmondi", "Eskaton", "Farmgate", "Gabtoli", "Green Road", "Gulistan",
  "Gulshan 1", "Gulshan 2", "Hazaribagh", "Jatrabari", "Kafrul", "Kakrail", "Kalabagan", "Kalyanpur",
  "Karwan Bazar", "Khilgaon", "Lalbagh", "Lalmatia", "Malibagh", "Mirpur 1", "Mirpur 2", "Mirpur 6",
  "Mirpur 10", "Mirpur 11", "Mirpur 12", "Mirpur 14", "Moghbazar", "Mohakhali", "Mohammadpur",
  "Motijheel", "Mugda", "New Market", "Old Dhaka", "Pallabi", "Paltan", "Panthapath", "Rampura",
  "Sadarghat", "Segunbagicha", "Shahbag", "Shantinagar", "Shyamoli", "Tejgaon", "Uttara", "Wari",
]);

export const hospitals: string[] = sortNatural([
  "Ad-din Women’s Medical College Hospital",
  "Anwer Khan Modern Medical College Hospital",
  "Bangabandhu Sheikh Mujib Medical University (BSMMU)",
  "Bangladesh Specialized Hospital",
  "BIRDEM General Hospital",
  "Central Hospital",
  "Dhaka Medical College Hospital",
  "Dhaka Shishu Hospital",
  "Evercare Hospital Dhaka",
  "Green Life Medical College Hospital",
  "Holy Family Red Crescent Medical College Hospital",
  "Ibn Sina Hospital",
  "Kurmitola General Hospital",
  "Labaid Specialized Hospital",
  "Mitford Hospital (Sir Salimullah Medical College)",
  "National Institute of Cardiovascular Diseases (NICVD)",
  "National Institute of Neurosciences & Hospital",
  "Popular Medical College Hospital",
  "Samorita Hospital",
  "Shaheed Suhrawardy Medical College Hospital",
  "Square Hospitals",
  "United Hospital",
  "Uttara Adhunik Medical College Hospital",
]);

export const slotLabels: Record<string, string> = {
  any: "Any time",
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

export const doctors: Doctor[] = [
  { id: "dr-nusrat-jahan", clinicId: "square-hospitals", name: "Dr. Nusrat Jahan", phone: "01711-234567", specialty: "General Medicine", hospital: "Square Hospitals", area: "Panthapath", rating: 4.9, reviews: 412, fee: 1000, days: [0, 1, 2, 3, 4], slots: ["morning", "evening"], capacity: 25,
    degrees: "MBBS, FCPS (Medicine)", experience: 14,
    about: "Treats everyday illnesses in adults, from fevers and infections to regular check-ups, and refers you to a specialist when you need one.",
    bio: "I like to listen first. Many problems are easier to solve once I understand the whole picture, so I take my time with every patient and explain things in plain words.",
    treats: ["Fever, cough and common infections", "Stomach upsets and headaches", "Blood pressure and sugar checks", "Regular health check-ups", "Referrals to specialists"],
    keywords: ["fever", "cold", "flu", "cough", "infection", "headache", "checkup", "physician"] },
  { id: "dr-arif-rahman", clinicId: "united-hospital", name: "Dr. Arif Rahman", phone: "01819-345678", specialty: "Cardiology", hospital: "United Hospital", area: "Gulshan 2", rating: 4.8, reviews: 356, fee: 1500, days: [0, 1, 2, 3, 4], slots: ["afternoon", "evening"], capacity: 15,
    degrees: "MBBS, MD (Cardiology)", experience: 18,
    about: "Cares for adults with heart and blood pressure problems, including chest pain, palpitations and follow-up after heart treatment.",
    bio: "I became a heart doctor because I wanted to help people live without fear of their heart. I will explain your tests clearly and plan treatment together with you.",
    treats: ["Chest pain and palpitations", "High blood pressure", "Heart rhythm problems", "Check-ups after heart treatment", "Cholesterol"],
    keywords: ["heart", "chest pain", "blood pressure", "hypertension", "palpitation"] },
  { id: "dr-sadia-karim", clinicId: "labaid-specialized-hospital", name: "Dr. Sadia Karim", phone: "01712-456789", specialty: "Dermatology", hospital: "Labaid Specialized Hospital", area: "Dhanmondi", rating: 4.7, reviews: 298, fee: 1000, days: [0, 2, 4, 6], slots: ["morning", "afternoon"], capacity: 20,
    degrees: "MBBS, DDV (Dermatology)", experience: 11,
    about: "Treats skin, hair and nail problems such as acne, rashes, eczema and allergies, for adults and teenagers.",
    bio: "Skin problems can affect confidence as much as health. I focus on simple, steady treatment and on teaching you how to look after your skin at home.",
    treats: ["Acne and pimples", "Rashes, eczema and allergies", "Hair and scalp problems", "Fungal infections", "Nail problems"],
    keywords: ["skin", "rash", "acne", "allergy", "eczema", "hair"] },
  { id: "dr-tanvir-hossain", clinicId: "evercare-hospital-dhaka", name: "Dr. Tanvir Hossain", phone: "01911-567890", specialty: "Orthopedics", hospital: "Evercare Hospital Dhaka", area: "Bashundhara R/A", rating: 4.7, reviews: 241, fee: 1500, days: [0, 1, 2, 3, 4], slots: ["evening"], capacity: 15,
    degrees: "MBBS, MS (Orthopedics)", experience: 16,
    about: "Treats bone and joint problems, back and knee pain, fractures and sports injuries.",
    bio: "My goal is to get you moving without pain. I prefer the simplest treatment that works, and I will always tell you when surgery is not needed.",
    treats: ["Back and neck pain", "Knee and joint pain", "Fractures and sprains", "Sports injuries", "Arthritis"],
    keywords: ["bone", "joint", "knee", "back pain", "spine", "fracture", "sports injury"] },
  { id: "dr-farhana-islam", clinicId: "popular-medical-college-hospital", name: "Dr. Farhana Islam", phone: "01678-678901", specialty: "Pediatrics", hospital: "Popular Medical College Hospital", area: "Dhanmondi", rating: 4.9, reviews: 527, fee: 800, days: [0, 1, 2, 3, 4, 6], slots: ["morning", "afternoon", "evening"], capacity: 25,
    degrees: "MBBS, FCPS (Paediatrics)", experience: 20,
    about: "Looks after babies and children, from vaccinations and growth checks to fevers and common childhood illnesses.",
    bio: "Children are not small adults, and parents need reassurance too. I enjoy making clinic visits calm for both, and I am always happy to answer your questions.",
    treats: ["Fevers and infections in children", "Vaccinations", "Growth and development checks", "Coughs, colds and tummy trouble", "Newborn care"],
    keywords: ["child", "baby", "infant", "kid", "vaccination", "fever"] },
  { id: "dr-imran-chowdhury", clinicId: "ibn-sina-hospital", name: "Dr. Imran Chowdhury", phone: "01715-789012", specialty: "ENT", hospital: "Ibn Sina Hospital", area: "Dhanmondi", rating: 4.5, reviews: 188, fee: 900, days: [0, 1, 3, 4], slots: ["evening"], capacity: 20,
    degrees: "MBBS, MS (ENT)", experience: 12,
    about: "Treats ear, nose and throat problems, including sinus trouble, tonsils and hearing concerns.",
    bio: "Ear, nose and throat problems can be tiring and hard to ignore. I aim to find the cause quickly and treat it properly, not just the symptoms.",
    treats: ["Sinus and nose problems", "Ear pain and hearing", "Throat and tonsil problems", "Dizziness", "Snoring"],
    keywords: ["ear", "nose", "throat", "sinus", "tonsil", "hearing"] },
  { id: "dr-mehnaz-akter", clinicId: "ad-din-womens-medical-college-hospital", name: "Dr. Mehnaz Akter", phone: "01817-890123", specialty: "Gynecology", hospital: "Ad-din Women’s Medical College Hospital", area: "Moghbazar", rating: 4.6, reviews: 264, fee: 1000, days: [0, 1, 2, 3, 4], slots: ["morning", "afternoon"], capacity: 15,
    degrees: "MBBS, FCPS (Obstetrics & Gynaecology)", experience: 15,
    about: "Provides care for women’s health, pregnancy check-ups and maternity care.",
    bio: "I support women through every stage of life with respect and privacy. You can ask me anything, and we will decide on your care together.",
    treats: ["Women’s health check-ups", "Pregnancy care", "Period problems", "Family planning", "Menopause"],
    keywords: ["pregnancy", "women", "period", "maternity"] },
  { id: "dr-rafiq-ahmed", clinicId: "bangladesh-specialized-hospital", name: "Dr. Rafiq Ahmed", phone: "01914-901234", specialty: "Psychiatry", hospital: "Bangladesh Specialized Hospital", area: "Shyamoli", rating: 4.4, reviews: 97, fee: 1200, days: [1, 3, 6], slots: ["afternoon", "evening"], capacity: 12,
    degrees: "MBBS, MD (Psychiatry)", experience: 13,
    about: "Supports people with stress, anxiety, low mood and sleep problems through assessment and treatment.",
    bio: "Mental health care starts with being heard. I offer a quiet, judgment-free space and treatment that fits your life.",
    treats: ["Anxiety and stress", "Low mood and depression", "Sleep problems", "Panic attacks", "Addiction support"],
    keywords: ["mental health", "anxiety", "stress", "depression", "sleep"] },
  { id: "dr-kamal-uddin", clinicId: "national-institute-of-neurosciences-and-hospital", name: "Dr. Kamal Uddin", phone: "01716-012345", specialty: "Neurology", hospital: "National Institute of Neurosciences & Hospital", area: "Agargaon", rating: 4.6, reviews: 173, fee: 1000, days: [0, 1, 2, 3], slots: ["morning"], capacity: 15,
    degrees: "MBBS, MD (Neurology)", experience: 17,
    about: "Treats problems of the brain and nerves, including headaches, migraine, seizures and stroke follow-up.",
    bio: "I treat the brain and nerves with patience. I will explain what is happening in your body so that you know what to expect.",
    treats: ["Headaches and migraine", "Seizures", "Stroke follow-up", "Numbness and weakness", "Dizziness and balance"],
    keywords: ["headache", "migraine", "stroke", "seizure", "nerve"] },
  { id: "dr-shirin-sultana", clinicId: "uttara-adhunik-medical-college-hospital", name: "Dr. Shirin Sultana", phone: "01811-123456", specialty: "Ophthalmology", hospital: "Uttara Adhunik Medical College Hospital", area: "Uttara", rating: 4.5, reviews: 132, fee: 800, days: [0, 2, 3, 4], slots: ["morning", "evening"], capacity: 20,
    degrees: "MBBS, MS (Ophthalmology)", experience: 10,
    about: "Cares for eye health, including vision problems, cataracts and eye check-ups.",
    bio: "Good eyesight changes how you see everything. I take care to check your eyes thoroughly and explain each result.",
    treats: ["Blurred vision", "Cataracts", "Eye infections and allergies", "Glasses and eye check-ups", "Diabetic eye checks"],
    keywords: ["eye", "vision", "cataract", "glasses"] },
  { id: "dr-mahfuz-alam", clinicId: "birdem-general-hospital", name: "Dr. Mahfuz Alam", phone: "01713-234567", specialty: "Endocrinology", hospital: "BIRDEM General Hospital", area: "Shahbag", rating: 4.8, reviews: 389, fee: 800, days: [0, 1, 2, 3, 4], slots: ["morning", "afternoon"], capacity: 15,
    degrees: "MBBS, MD (Endocrinology)", experience: 19,
    about: "Treats diabetes, thyroid and hormone problems, and helps with long-term sugar control.",
    bio: "Long-term conditions like diabetes need a partner, not just a prescription. I help my patients build habits that keep their numbers steady.",
    treats: ["Diabetes", "Thyroid problems", "Hormone problems", "Weight and metabolism", "Bone health"],
    keywords: ["diabetes", "sugar", "thyroid", "hormone", "weight"] },
  { id: "dr-nazia-rahman", clinicId: "central-hospital", name: "Dr. Nazia Rahman", phone: "01814-345678", specialty: "Gastroenterology", hospital: "Central Hospital", area: "Green Road", rating: 4.3, reviews: 76, fee: 1000, days: [1, 2, 4, 6], slots: ["afternoon"], capacity: 20,
    degrees: "MBBS, MD (Gastroenterology)", experience: 9,
    about: "Treats stomach, liver and digestion problems such as gastric pain, acidity and bowel trouble.",
    bio: "Stomach and liver problems often have simple causes. I look for the cause first, and I will guide you on diet as well as medicines.",
    treats: ["Gastric pain and acidity", "Bowel problems", "Liver conditions", "Jaundice", "Bloating and indigestion"],
    keywords: ["stomach", "gastric", "liver", "digestion", "acidity"] },
  { id: "dr-habibur-rahman", clinicId: "partner-clinic-mirpur-10", name: "Dr. Habibur Rahman", phone: "01915-456789", specialty: "General Medicine", hospital: "Partner Clinic", area: "Mirpur 10", rating: 4.2, reviews: 54, fee: 600, days: [0, 1, 2, 3, 4, 6], slots: ["evening"], capacity: 25,
    degrees: "MBBS", experience: 8,
    about: "A general physician for fevers, coughs, common infections and routine check-ups.",
    bio: "I am here for the everyday problems that cannot wait. If something needs a specialist, I will point you to the right one.",
    treats: ["Fever, cough and common infections", "Stomach upsets and headaches", "Blood pressure and sugar checks", "Regular health check-ups", "Referrals to specialists"],
    keywords: ["fever", "cold", "cough", "checkup", "physician"] },
  { id: "dr-tasnim-haque", clinicId: "partner-clinic-mirpur-1", name: "Dr. Tasnim Haque", phone: "01679-567890", specialty: "Pediatrics", hospital: "Partner Clinic", area: "Mirpur 1", rating: 4.4, reviews: 61, fee: 700, days: [0, 2, 4], slots: ["morning", "evening"], capacity: 25,
    degrees: "MBBS, DCH", experience: 7,
    about: "A child health doctor for vaccinations, fevers and everyday childhood illnesses.",
    bio: "I enjoy working with children and families. I try to keep every visit gentle, and I explain what to watch for at home.",
    treats: ["Fevers and infections in children", "Vaccinations", "Growth and development checks", "Coughs, colds and tummy trouble", "Newborn care"],
    keywords: ["child", "baby", "infant", "vaccination", "fever"] },
];

export interface Filters {
  place: string;
  date: string;
  slot: string;
  query: string;
  hospital: string;
}

const norm = (s: string): string =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const byRating = (a: Doctor, b: Doctor): number => b.rating - a.rating || b.reviews - a.reviews;

export const filterDoctors = (list: Doctor[], f: Filters): Doctor[] => {
  const place = norm(f.place);
  const hospital = norm(f.hospital);
  const tokens = norm(f.query).split(" ").filter(Boolean);
  const placeExact = places.some((p) => norm(p) === place);
  const hospitalExact = hospitals.some((h) => norm(h) === hospital);
  const day = f.date ? new Date(`${f.date}T00:00:00`).getDay() : null;

  return list
    .filter((d) => {
      if (place && !(placeExact ? norm(d.area) === place : norm(d.area).includes(place))) return false;
      if (hospital && !(hospitalExact ? norm(d.hospital) === hospital : norm(d.hospital).includes(hospital)))
        return false;
      if (tokens.length) {
        const hay = norm(`${d.name} ${d.specialty} ${d.hospital} ${d.degrees} ${d.treats.join(" ")} ${d.keywords.join(" ")}`);
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      if (day !== null && !d.days.includes(day)) return false;
      if (f.slot && f.slot !== "any" && !d.slots.includes(f.slot as Slot)) return false;
      return true;
    })
    .sort(byRating);
};
