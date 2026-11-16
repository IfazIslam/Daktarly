export interface Faq {
  q: string;
  a: string;
}

export interface FaqGroup {
  title: string;
  items: Faq[];
}

export const faqGroups: FaqGroup[] = [
  {
    title: "About Daktarly",
    items: [
      {
        q: "What is Daktarly?",
        a: "Daktarly is a universal platform for booking doctor appointments and rating doctors and hospitals in Bangladesh. Hospitals and doctors register once, and patients can compare them, book a slot and follow their place in the queue online.",
      },
      {
        q: "Why are you building it?",
        a: "Booking an appointment in Bangladesh usually ends with a serial number and no idea when you will actually be seen. We want patients to know how long they will wait, and to choose doctors using honest feedback from other patients.",
      },
      {
        q: "Is Daktarly available now?",
        a: "Daktarly is a university project that is still in development. Some parts of the site, such as sign up, log in, doctor pages and chat, are still being built.",
      },
    ],
  },
  {
    title: "For patients",
    items: [
      {
        q: "How do I book an appointment?",
        a: "Find a doctor by name, specialty, hospital or symptom, pick an open slot on their calendar and confirm. You get a serial number straight away. You will need to be logged in to book.",
      },
      {
        q: "How does the live wait time work?",
        a: "Once you book, Daktarly counts the confirmed patients ahead of you and uses the doctor’s average visit length to estimate when your turn will come. The estimate updates as earlier appointments finish, and it tells you when to leave so you arrive close to your time. It is an estimate, so emergencies or a long consultation can still shift it.",
      },
      {
        q: "Can I cancel or reschedule?",
        a: "Yes. You will be able to change or cancel from your account. The slot goes back to the doctor’s calendar so another patient can take it.",
      },
      {
        q: "Does it cost anything to use?",
        a: "Pricing has not been decided yet. Doctors and hospitals set their own consultation fees, and Daktarly will show them clearly before you book.",
      },
    ],
  },
  {
    title: "Ratings and reviews",
    items: [
      {
        q: "Who can leave a review?",
        a: "Only patients who completed a visit booked through Daktarly. That keeps reviews tied to real appointments.",
      },
      {
        q: "Can a doctor or hospital delete a bad review?",
        a: "No. They can reply to a review, but they cannot remove it. Reviews can only be taken down if they break our rules, for example abusive language.",
      },
      {
        q: "What do the ratings cover?",
        a: "Doctors and hospitals are rated separately, and each rating also reflects how accurate the wait-time estimate was, so you can see who respects your time.",
      },
    ],
  },
  {
    title: "For hospitals and doctors",
    items: [
      {
        q: "How can a hospital or doctor register?",
        a: "Use the “For Hospitals & Doctors” link in the footer. It leads to a page that explains how registration works. From there you apply with your details and documents, our team verifies them, and once approved you can add your doctors, services and schedules.",
      },
      {
        q: "Can a doctor work with several hospitals?",
        a: "Yes. A doctor has one profile that can list several hospitals, each with its own chamber days and hours, so patients see every place they can book.",
      },
      {
        q: "What is needed to be verified?",
        a: "Doctors will need a valid medical registration, and hospitals will need their operating licence documents. The exact list will be shown on the registration page.",
      },
    ],
  },
  {
    title: "Chat assistant",
    items: [
      {
        q: "What can the chat assistant do?",
        a: "It helps you describe how you feel, suggests the kind of specialist to look for, and answers questions about using Daktarly. During development it runs on Google’s Gemini through Google AI Studio.",
      },
      {
        q: "Does it diagnose illnesses?",
        a: "No. It cannot replace a doctor. If you think you have an emergency, go to the nearest hospital or call 999.",
      },
    ],
  },
];

// A short selection shown on the About page.
export const aboutFaqs: Faq[] = [
  faqGroups[0].items[0],
  faqGroups[0].items[1],
  faqGroups[1].items[1],
  faqGroups[2].items[0],
  faqGroups[3].items[0],
];
