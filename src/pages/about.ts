import { aboutFaqs } from "../content";
import { renderFaqList } from "../components/faq";
import { icons } from "../icons";

export const renderAbout = (): string => `
<div class="wrap about-page-wrap">
  <header class="doc-hero about-hero">
    <div class="about-hero-badge">
      <span>Mission &amp; Platform Vision · Dhaka, Bangladesh</span>
    </div>
    <h1 class="about-hero-title">Healthcare Designed Around Patient Time</h1>
    <p class="about-hero-lead">
      Daktarly connects patients with registered doctors and trusted hospitals, eliminating waiting room uncertainty through real-time queue tracking and verified reviews.
    </p>
  </header>

  <!-- Core Pillars Grid -->
  <section class="about-pillars" aria-label="Core Pillars">
    <div class="pillars-grid">
      <div class="pillar-card">
        <h3>Zero Wait Guesswork</h3>
        <p>Live countdown tokens allow you to arrive right when the doctor is ready, saving hours of unnecessary clinic waiting.</p>
      </div>

      <div class="pillar-card">
        <h3>100% Verified Providers</h3>
        <p>Every listed doctor is verified with BMDC registration credentials, hospital affiliations, and transparent fees.</p>
      </div>

      <div class="pillar-card">
        <h3>Authentic Patient Reviews</h3>
        <p>Ratings can only be submitted by patients with verified, completed appointments. No fake reviews, ever.</p>
      </div>

      <div class="pillar-card">
        <h3>24/7 AI Health Companion</h3>
        <p>Intelligent triage powered by Google Gemini to help you describe symptoms and find the right specialist.</p>
      </div>
    </div>
  </section>

  <!-- Detailed Mission & Story -->
  <div class="about-layout-grid">
    <article class="about-main-article">
      <section class="about-story-card" data-section="why-we-started">
        <div class="asc-tag">The Challenge</div>
        <h2>Why we started Daktarly</h2>
        <p>
          Booking a doctor in Bangladesh has traditionally meant making multiple phone calls, receiving an uncertain serial number, and waiting for hours in crowded clinics without knowing how many patients are ahead.
        </p>
        <p>
          Comparing specialists has been equally challenging, with reliable patient feedback scattered across social media or word of mouth. We founded Daktarly to bring dignity, transparency, and clarity to everyday healthcare visits.
        </p>
      </section>

      <section class="about-story-card" data-section="what-we-build">
        <div class="asc-tag">The Solution</div>
        <h2>What we are building</h2>
        <p>
          Daktarly is a unified platform where hospitals and doctors register, and where patients discover care, reserve verified slots, and track their appointments live on their phones.
        </p>
        <p>
          The live token queue is the heart of Daktarly: calculated from confirmed appointments and the doctor’s real-time consultation pace, it updates continuously so you can leave home at the optimal moment.
        </p>
      </section>

      <section class="about-story-card" data-section="trust">
        <div class="asc-tag">Integrity</div>
        <h2>How we keep the platform trustworthy</h2>
        <p>
          Trust is non-negotiable in healthcare. Every hospital partner and practicing physician undergoes credential verification before going live.
        </p>
        <p>
          Reviews are strictly tied to completed visits. Providers can publicly reply to patient feedback but cannot edit or delete reviews. Our ratings also evaluate queue punctuality, encouraging timely patient care.
        </p>
      </section>

      <section class="about-story-card" data-section="today">
        <div class="asc-tag">Development</div>
        <h2>Where we stand today</h2>
        <p>
          Daktarly is an active development initiative. We are continually refining the live wait estimator, expanding diagnostic partner networks, and enhancing our AI assistant.
        </p>
        <p>
          Our assistant helps patients formulate questions and identify the right specialty. It does not provide medical diagnoses or replace clinical examinations.
        </p>
      </section>
    </article>

    <aside class="about-sidebar" aria-label="At a glance summary">
      <div class="about-glance-card">
        <span class="agc-tag">Ecosystem</span>
        <h2>At a glance</h2>
        <div class="agc-items">
          <div class="agc-item">
            <span class="agc-role">For Patients</span>
            <p>Search doctors, reserve confirmed tokens, track real-time queue status, and store medical records safely.</p>
          </div>
          <div class="agc-item">
            <span class="agc-role">For Doctors</span>
            <p>One unified profile managing chamber schedules across multiple hospital affiliations with automated queues.</p>
          </div>
          <div class="agc-item">
            <span class="agc-role">For Hospitals</span>
            <p>Digital department listings, staff management, streamlined patient intake, and verified institutional reviews.</p>
          </div>
        </div>
        <div class="agc-actions">
          <a class="btn btn--solid agc-btn" href="#/services">Explore All Services ${icons.arrowRight}</a>
          <a class="btn btn--ghost agc-btn-ghost" href="#/doctors">Browse Doctors</a>
        </div>
      </div>
    </aside>
  </div>
</div>

<!-- Common Questions Section with Generous Padding -->
<section class="about-faq-section" data-section="questions" aria-labelledby="about-faq-title">
  <div class="wrap">
    <div class="section-head text-center">
      <span class="section-tag">Knowledge Base</span>
      <h2 class="section-title" id="about-faq-title">Frequently Asked Questions</h2>
      <p class="section-subtitle">Common questions about appointments, live tokens, doctors, and hospital partnerships.</p>
    </div>

    <div class="faq-container">
      ${renderFaqList(aboutFaqs, "faq")}
    </div>

    <div class="faq-footer-action">
      <a class="btn btn--ghost" href="#/faq">
        <span class="btn-inner">
          <span class="btn-text">View Complete FAQ Directory</span>
          <span class="btn-arrow">${icons.arrowRight}</span>
        </span>
      </a>
    </div>
  </div>
</section>`;
