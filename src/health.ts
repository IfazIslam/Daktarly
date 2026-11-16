// The health questions asked at sign up (and editable in My profile).
// The answers describe the patient's usual condition. Later they will be used to recommend the
// top rated doctors and hospitals for that condition on the Our Doctors page. The "specialty" hints
// match the specialties in doctorsData.ts so the recommendation step can use them directly.

export interface Option {
  key: string;
  label: string;
  specialty?: string;
}

export interface Health {
  frequency: string;
  problems: string[];
  conditions: string[];
  duration: string;
  impact: string;
  medicines: string;
  allergies: string[];
  tobacco: string;
}

export interface Question {
  id: keyof Health;
  label: string;
  multi: boolean;
  options: Option[];
}

const NONE = "none"; // the "None of these" choice of a multiple choice question clears the others

export const sexOptions = ["Female", "Male", "Prefer not to say"];

export const questions: Question[] = [
  {
    id: "frequency",
    label: "How often do you get sick?",
    multi: false,
    options: [
      { key: "daily", label: "Almost every day" },
      { key: "weekly", label: "A few times a week" },
      { key: "monthly", label: "About once a month" },
      { key: "quarterly", label: "Every few months" },
      { key: "rarely", label: "Rarely or almost never" },
    ],
  },
  {
    id: "problems",
    label: "What do you usually get sick with?",
    multi: true,
    options: [
      { key: "fever-cold", label: "Fever, cold or flu", specialty: "General Medicine" },
      { key: "headache", label: "Headaches or migraines", specialty: "Neurology" },
      { key: "stomach", label: "Stomach or digestion problems", specialty: "Gastroenterology" },
      { key: "skin", label: "Skin or hair problems", specialty: "Dermatology" },
      { key: "breathing", label: "Cough or breathing trouble", specialty: "General Medicine" },
      { key: "pain", label: "Joint, back or muscle pain", specialty: "Orthopedics" },
      { key: "heart", label: "Chest pain or a racing heart", specialty: "Cardiology" },
      { key: "fatigue", label: "Tiredness or weakness", specialty: "General Medicine" },
      { key: "mood", label: "Stress, anxiety or low mood", specialty: "Psychiatry" },
      { key: "ent", label: "Ear, nose or throat problems", specialty: "ENT" },
      { key: "eyes", label: "Eye problems", specialty: "Ophthalmology" },
      { key: "womens", label: "Women’s health or pregnancy", specialty: "Gynecology" },
      { key: NONE, label: "None of these" },
    ],
  },
  {
    id: "conditions",
    label: "Do you have a long-term condition?",
    multi: true,
    options: [
      { key: "diabetes", label: "Diabetes", specialty: "Endocrinology" },
      { key: "blood-pressure", label: "High blood pressure", specialty: "Cardiology" },
      { key: "heart-disease", label: "Heart disease", specialty: "Cardiology" },
      { key: "asthma", label: "Asthma or lung disease", specialty: "General Medicine" },
      { key: "thyroid", label: "Thyroid problems", specialty: "Endocrinology" },
      { key: "kidney", label: "Kidney disease", specialty: "General Medicine" },
      { key: "arthritis", label: "Arthritis", specialty: "Orthopedics" },
      { key: "mental", label: "Depression or anxiety", specialty: "Psychiatry" },
      { key: NONE, label: "None of these" },
    ],
  },
  {
    id: "duration",
    label: "How long have these problems lasted?",
    multi: false,
    options: [
      { key: "none", label: "I have no current problem" },
      { key: "weeks", label: "Less than a month" },
      { key: "months", label: "One to six months" },
      { key: "half-year", label: "Six months to a year" },
      { key: "long", label: "More than a year" },
    ],
  },
  {
    id: "impact",
    label: "How much do they affect your daily life?",
    multi: false,
    options: [
      { key: "none", label: "Not at all" },
      { key: "mild", label: "A little" },
      { key: "moderate", label: "Quite a lot" },
      { key: "severe", label: "Severely" },
    ],
  },
  {
    id: "medicines",
    label: "Do you take medicine regularly?",
    multi: false,
    options: [
      { key: "no", label: "No" },
      { key: "some", label: "Yes, one or two medicines" },
      { key: "many", label: "Yes, three or more" },
    ],
  },
  {
    id: "tobacco",
    label: "Do you smoke or use tobacco?",
    multi: false,
    options: [
      { key: "no", label: "No" },
      { key: "quit", label: "I quit" },
      { key: "sometimes", label: "Sometimes" },
      { key: "daily", label: "Yes, every day" },
    ],
  },
  {
    id: "allergies",
    label: "Do you have any allergies?",
    multi: true,
    options: [
      { key: "medicine", label: "Medicines" },
      { key: "food", label: "Food" },
      { key: "dust", label: "Dust or pollen" },
      { key: "other", label: "Something else" },
      { key: NONE, label: "None" },
    ],
  },
];

export const NONE_KEY = NONE;

// Makes sure data read from the database has the right shape (answers may be missing or old).
export const cleanHealth = (raw: unknown): Health | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const text = (k: string): string => (typeof r[k] === "string" ? (r[k] as string) : "");
  const list = (k: string): string[] =>
    Array.isArray(r[k]) ? (r[k] as unknown[]).filter((v): v is string => typeof v === "string") : [];
  return {
    frequency: text("frequency"),
    problems: list("problems"),
    conditions: list("conditions"),
    duration: text("duration"),
    impact: text("impact"),
    medicines: text("medicines"),
    allergies: list("allergies"),
    tobacco: text("tobacco"),
  };
};
