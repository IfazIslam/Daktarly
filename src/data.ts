// Placeholder doctors and services. Replace with real data later.
export interface SearchItem {
  type: "doctor" | "service";
  name: string;
  detail: string;
  keywords: string[];
  href: string;
}

export const searchItems: SearchItem[] = [
  { type: "doctor", name: "Dr. Nusrat Jahan", detail: "General Medicine", href: "#/doctors",
    keywords: ["general", "medicine", "fever", "cold", "flu", "cough", "infection", "headache", "fatigue", "tired", "ill", "sick", "unwell", "checkup", "physician"] },
  { type: "doctor", name: "Dr. Arif Rahman", detail: "Cardiology", href: "#/doctors",
    keywords: ["cardiology", "heart", "chest", "pain", "blood", "pressure", "hypertension", "palpitation", "cholesterol"] },
  { type: "doctor", name: "Dr. Sadia Karim", detail: "Dermatology", href: "#/doctors",
    keywords: ["dermatology", "skin", "rash", "acne", "allergy", "eczema", "itch", "hair", "pimple"] },
  { type: "doctor", name: "Dr. Tanvir Hossain", detail: "Orthopedics", href: "#/doctors",
    keywords: ["orthopedics", "bone", "joint", "knee", "back", "spine", "fracture", "sprain", "muscle", "injury", "pain"] },
  { type: "doctor", name: "Dr. Farhana Islam", detail: "Pediatrics", href: "#/doctors",
    keywords: ["pediatrics", "child", "children", "baby", "infant", "kid", "vaccination", "growth", "fever"] },
  { type: "doctor", name: "Dr. Imran Chowdhury", detail: "Ear, Nose and Throat", href: "#/doctors",
    keywords: ["ent", "ear", "nose", "throat", "sinus", "tonsil", "hearing", "cold", "cough", "sore"] },
  { type: "doctor", name: "Dr. Mehnaz Akter", detail: "Gynecology", href: "#/doctors",
    keywords: ["gynecology", "pregnancy", "pregnant", "women", "period", "maternity"] },
  { type: "doctor", name: "Dr. Rafiq Ahmed", detail: "Psychiatry", href: "#/doctors",
    keywords: ["psychiatry", "mental", "anxiety", "stress", "depression", "sleep", "insomnia", "mood"] },

  { type: "service", name: "Fever and Infection Treatment", detail: "Same-day consultation and care", href: "#/services",
    keywords: ["fever", "treatment", "infection", "cold", "flu", "cough", "ill", "sick", "unwell", "temperature"] },
  { type: "service", name: "Full Body Health Check", detail: "Screening package", href: "#/services",
    keywords: ["health", "check", "checkup", "full", "body", "screening", "package"] },
  { type: "service", name: "Blood Tests and Lab Work", detail: "Book a test, results in your account", href: "#/services",
    keywords: ["blood", "test", "lab", "sugar", "diabetes", "cholesterol", "sample", "report"] },
  { type: "service", name: "Heart Health Package", detail: "Cardiac screening and consultation", href: "#/services",
    keywords: ["heart", "cardiac", "chest", "blood", "pressure", "ecg", "package"] },
  { type: "service", name: "Online Consultation", detail: "Talk to a doctor by video or chat", href: "#/services",
    keywords: ["online", "consultation", "video", "chat", "telemedicine", "remote", "anytime"] },
  { type: "service", name: "Vaccination", detail: "Child and adult immunization", href: "#/services",
    keywords: ["vaccine", "vaccination", "immunization", "child", "baby", "shot"] },
  { type: "service", name: "Membership Plans", detail: "Care for you and your family", href: "#/services",
    keywords: ["membership", "plan", "family", "subscription", "package"] },
];

const stopWords = new Set([
  "i", "im", "am", "have", "has", "had", "need", "want", "for", "to", "my", "me", "with", "of", "in", "on",
  "and", "or", "a", "an", "the", "some", "any", "find", "looking", "look", "get", "please", "help", "is",
  "doctor", "doctors", "service", "services", "can", "you", "we", "do", "does", "so", "very", "bad",
]);

const tokensOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((t) => t.length > 1 && !stopWords.has(t));

const matches = (token: string, word: string): boolean => {
  if (token === word) return true;
  if (token.length >= 4 && word.startsWith(token)) return true;
  if (word.length >= 4 && token.startsWith(word)) return true;
  return false;
};

export const search = (query: string, scope: { doctors: boolean; services: boolean }): SearchItem[] => {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return [];

  return searchItems
    .filter((item) => (item.type === "doctor" ? scope.doctors : scope.services))
    .map((item) => {
      const nameWords = tokensOf(`${item.name} ${item.detail}`);
      let score = 0;
      for (const token of tokens) {
        if (item.keywords.some((k) => matches(token, k))) score += 2;
        else if (nameWords.some((w) => matches(token, w))) score += 1;
      }
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((r) => r.item);
};
