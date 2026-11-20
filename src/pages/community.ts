import { icons } from "../icons";

export const renderCommunity = (): string => `
<div class="wrap community-page-wrap">
  <header class="doc-hero community-hero">
    <div class="community-hero-badge">
      <span class="chb-icon">${icons.chat}</span>
      <span>Daktarly Health Community · Early Preview</span>
    </div>
    <h1 class="community-hero-title">A Verified Space for Health & Care</h1>
    <p class="community-hero-lead">
      Connecting patients, registered doctors, and hospitals across Bangladesh to discuss health awareness, share patient journeys, and announce free screening camps.
    </p>
    <div class="community-hero-actions">
      <a class="btn btn--solid" href="#/chat">Ask AI Assistant Now ${icons.arrowRight}</a>
      <a class="btn btn--ghost" href="#/doctors">Meet Verified Doctors</a>
    </div>
  </header>

  <!-- Community Pillars Grid -->
  <section class="community-topics-section" aria-labelledby="comm-topics-title">
    <div class="section-head text-center">
      <span class="section-tag">${icons.spark} Discussion Pillars</span>
      <h2 class="section-title" id="comm-topics-title">What Happens in the Community</h2>
      <p class="section-subtitle">A respectful, moderated environment built on medical ethics.</p>
    </div>

    <div class="community-grid">
      <div class="comm-card">
        <div class="comm-icon">${icons.stethoscope}</div>
        <h3>Verified Doctor Q&A</h3>
        <p>Ask questions about symptoms, common tests, or finding specialists. BMDC-registered doctors reply with a verified badge so you know advice is credible.</p>
        <span class="comm-status-pill">Opening Soon</span>
      </div>

      <div class="comm-card">
        <div class="comm-icon">${icons.user}</div>
        <h3>Real Patient Experiences</h3>
        <p>Share what a clinic visit was truly like — from booking to live wait accuracy and treatment care — empowering the next patient with honest insight.</p>
        <span class="comm-status-pill">Opening Soon</span>
      </div>

      <div class="comm-card">
        <div class="comm-icon">${icons.shield}</div>
        <h3>Preventive Health Guides</h3>
        <p>Concise physician-authored tips on everyday health topics: dengue prevention, hypertension management, seasonal allergies, and pediatric nutrition.</p>
        <span class="comm-status-pill">Active Preview</span>
      </div>

      <div class="comm-card">
        <div class="comm-icon">${icons.hospital}</div>
        <h3>Free Camps & Hospital Events</h3>
        <p>Discover free diagnostic screening days, blood donation drives, and community wellness workshops organized by partner hospitals across Dhaka.</p>
        <span class="comm-status-pill">Active Directory</span>
      </div>
    </div>
  </section>

  <!-- Community Rules & Safety -->
  <section class="community-rules-section" aria-labelledby="comm-rules-title">
    <div class="comm-rules-box">
      <div class="crb-header">
        <span class="crb-tag">${icons.shield} Safe Community Standards</span>
        <h2 id="comm-rules-title">Our Community Principles</h2>
        <p>To protect patient well-being, our community operates under strict guidelines:</p>
      </div>

      <div class="crb-grid">
        <div class="crb-item">
          <span class="crb-check">${icons.check}</span>
          <div>
            <strong>General Guidance Only</strong>
            <span>Responses are informative and educational. They do not replace formal in-person clinical consultations.</span>
          </div>
        </div>

        <div class="crb-item">
          <span class="crb-check">${icons.check}</span>
          <div>
            <strong>Strict Patient Privacy</strong>
            <span>Never post phone numbers, personal home addresses, prescription images, or sensitive medical IDs publicly.</span>
          </div>
        </div>

        <div class="crb-item">
          <span class="crb-check">${icons.check}</span>
          <div>
            <strong>Zero Commercial Promotions</strong>
            <span>No unverified drug promotion, private commercial sales, or spam. Only verified healthcare listings.</span>
          </div>
        </div>

        <div class="crb-item">
          <span class="crb-check">${icons.check}</span>
          <div>
            <strong>Emergency Protocol</strong>
            <span>In severe or sudden emergencies, call 999 or proceed immediately to the nearest hospital emergency department.</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</div>`;
