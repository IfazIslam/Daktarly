import { aboutFaqs } from "../content";
import { renderFaqList } from "../components/faq";
import { button } from "../components/button";

export const renderAbout = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>About Daktarly</h1>
    <p class="lead">A universal appointment and doctor-rating platform, built for the way people in Bangladesh actually see a doctor.</p>
  </header>

  <div class="about-grid">
    <article class="article">
      <h2 data-section="why-we-started">Why we started</h2>
      <p>Booking a doctor in Bangladesh often means a phone call, a serial number and a guess. You may be told to come at a certain time, then wait for hours without knowing how many people are ahead of you. If you book the night before, you cannot see when your turn will really come.</p>
      <p>Choosing is just as hard. It is difficult to compare doctors or hospitals, and honest feedback from other patients is scattered across social media posts and word of mouth.</p>

      <h2 data-section="what-we-build">What we are building</h2>
      <p>Daktarly is a single platform where hospitals and doctors register, and where patients book, wait and review. A hospital adds its doctors and services. A doctor who works at several hospitals appears once, with every place they practise. Patients can compare them, book a slot and follow a live countdown to their turn.</p>
      <p>That countdown is the heart of the project. It is based on the confirmed appointments ahead of you and how long the doctor usually takes, and it keeps updating through the day so you can arrive close to your time instead of sitting in a waiting room.</p>

      <h2 data-section="trust">How we keep it trustworthy</h2>
      <p>Every hospital and doctor is verified before they go live. Reviews can only come from patients who completed a booked visit, and the people being reviewed can reply but not delete. Ratings also reflect how accurate the wait estimate was, so respecting patients’ time becomes part of a good reputation.</p>

      <h2 data-section="today">Where we are today</h2>
      <p>Daktarly is a university project, still in development. We are designing the booking flow, the live wait estimate and the registration process for hospitals and doctors. A chat assistant, powered by Google’s Gemini through Google AI Studio, is planned to help people describe how they feel and find the right specialist. It will not diagnose, and it is not for emergencies.</p>
    </article>

    <aside class="aside-open" aria-label="At a glance">
      <h2>At a glance</h2>
      <dl>
        <dt>For patients</dt>
        <dd>Compare, book and see your live wait time.</dd>
        <dt>For doctors</dt>
        <dd>One profile across every hospital you work at.</dd>
        <dt>For hospitals</dt>
        <dd>Register, add your doctors and services, and gather patient reviews.</dd>
      </dl>
      <div class="svc-actions">${button("See our services", "#/services", "link")}</div>
    </aside>
  </div>
</div>

<section class="faq-section" data-section="questions">
  <div class="wrap">
    <h2 class="section-title">Common questions</h2>
    ${renderFaqList(aboutFaqs, "faq")}
    <div class="svc-actions">${button("See all questions", "#/faq", "link-ink")}</div>
  </div>
</section>`;
