import { button } from "../components/button";

const topics: [string, string, string][] = [
  [
    "topics",
    "Questions and answers",
    "Ask about symptoms, tests or how to find the right specialist. Verified doctors answer with a clear badge, so you always know who is replying. Answers are general information, never a diagnosis.",
  ],
  [
    "",
    "Patient stories",
    "Share what a visit was really like, from booking to the wait to the care itself, so the next patient knows what to expect.",
  ],
  [
    "",
    "Health awareness",
    "Short articles and tips written by doctors on everyday topics, from seasonal fever and dengue prevention to living with diabetes or high blood pressure.",
  ],
  [
    "",
    "Events and health camps",
    "Free screening days, health camps and awareness sessions run by partner hospitals, listed together in one place.",
  ],
];

const row = (id: string, title: string, body: string): string => `
<section class="svc"${id ? ` data-section="${id}"` : ""}>
  <div class="wrap">
    <div class="svc-row">
      <div class="svc-head"><h2>${title}</h2></div>
      <div class="svc-body">${body}</div>
    </div>
  </div>
</section>`;

export const renderCommunity = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>Community</h1>
    <p class="lead">A respectful space where patients, doctors and hospitals share what they know. The Daktarly community opens soon.</p>
  </header>

  <div class="about-grid">
    <article class="article">
      <h2 data-section="why">Why a community</h2>
      <p>When people in Bangladesh have a health question, they often turn to social media groups or a friend of a friend. The answers come fast, but they are not always right, and it is hard to tell who is giving them.</p>
      <p>Daktarly’s community is meant to fix that. It sits next to the booking platform, so the people answering are verified doctors and the people asking are patients who can go on to book a visit, all in the same place.</p>

      <h2 data-section="rules">Ground rules</h2>
      <p>A community only works if people feel safe in it. These are the rules we are starting with.</p>
      <ul class="points">
        <li>Be respectful. Disagree with ideas, never with people.</li>
        <li>No diagnosis between members. Doctors give general information, and nobody replaces a consultation.</li>
        <li>Keep your privacy. Do not post phone numbers, addresses or medical records.</li>
        <li>No selling and no promotion of medicines, clinics or treatments.</li>
        <li>In an emergency, go to the nearest hospital or call 999. Do not wait for a reply.</li>
      </ul>
    </article>

    <aside class="aside-open" aria-label="Who the community is for">
      <h2>Who it is for</h2>
      <dl>
        <dt>Patients</dt>
        <dd>Ask questions, read honest stories and learn before you book.</dd>
        <dt>Doctors</dt>
        <dd>Answer questions and share health advice with a verified badge.</dd>
        <dt>Hospitals</dt>
        <dd>Announce health camps and screening days to the people nearby.</dd>
      </dl>
    </aside>
  </div>
</div>

${topics.map(([id, title, text]) => row(id, title, `<p>${text}</p>`)).join("")}

<section class="svc svc--last" data-section="join">
  <div class="wrap">
    <div class="svc-row">
      <div class="svc-head"><h2>Be part of it</h2></div>
      <div class="svc-body">
        <p>The community opens once sign up and log in are ready. Create an account when it does and ask your first question.</p>
        <div class="svc-actions">${button("Sign up", "#/signup", "link")}${button("Read the FAQ", "#/faq", "link-ink")}</div>
      </div>
    </div>
  </div>
</section>`;
