import { icons } from "../icons";

export const serviceSections: [string, string][] = [
  ["how-it-works", "How It Works"],
  ["booking", "Appointment Booking"],
  ["live-queue", "Live Wait Time"],
  ["doctors", "Hospitals & Doctors"],
  ["ratings", "Ratings & Reviews"],
  ["chat", "AI Chatbot"],
  ["partners", "For Hospitals"],
];

export const renderServices = (): string => `
<div class="wrap services-page-wrap">
  <header class="doc-hero services-hero">
    <div class="services-hero-badge">
      <span>Comprehensive Digital Healthcare</span>
    </div>
    <h1 class="services-hero-title">Patient-First Healthcare Solutions</h1>
    <p class="services-hero-lead">
      From online doctor discovery to real-time token queues and digital report delivery, Daktarly makes every step of your health journey effortless.
    </p>

    <nav class="services-chips" aria-label="Services Navigation">
      ${serviceSections.map(([id, label]) => `<a class="services-chip" href="#/services/${id}">${label}</a>`).join("")}
    </nav>
  </header>

  <!-- How It Works Section -->
  <section class="services-block" data-section="how-it-works" aria-labelledby="hiw-title">
    <div class="section-head text-center">
      <span class="section-tag">4 Simple Steps</span>
      <h2 class="section-title" id="hiw-title">How Daktarly Works</h2>
      <p class="section-subtitle">A seamless journey from initial symptom check to doctor consultation.</p>
    </div>

    <div class="services-step-grid">
      <div class="svc-step-card">
        <span class="svc-step-num">01</span>
        <h3>Find</h3>
        <p>Search verified specialists by hospital, department, symptom, or chamber availability. Compare transparent consultation fees.</p>
      </div>

      <div class="svc-step-card">
        <span class="svc-step-num">02</span>
        <h3>Book</h3>
        <p>Pick an available slot on the physician's real calendar. Your verified serial token is generated immediately online.</p>
      </div>

      <div class="svc-step-card">
        <span class="svc-step-num">03</span>
        <h3>Track</h3>
        <p>Watch a live countdown of patients ahead of you. Arrive at the clinic right when your turn approaches.</p>
      </div>

      <div class="svc-step-card">
        <span class="svc-step-num">04</span>
        <h3>Consult &amp; Review</h3>
        <p>Complete your medical consultation, receive digital summaries, and leave an authentic review to help other patients.</p>
      </div>
    </div>
  </section>

  <!-- Detailed Feature Showcase Cards -->
  <div class="services-feature-cards">

    <!-- Card 1: Booking -->
    <section class="svc-showcase-card" data-section="booking">
      <div class="ssc-copy">
        <span class="ssc-tag">Direct Scheduling</span>
        <h2>Book from your phone, skip the phone queue</h2>
        <p>
          No more busy telephone lines or early-morning clinic queues. On Daktarly, real-time appointments are confirmed directly with doctor chamber staff.
        </p>
        <ul class="ssc-points">
          <li>Live slot availability updated by each doctor</li>
          <li>Instant confirmed digital serial token</li>
          <li>Reschedule or cancel directly from your profile</li>
          <li>Single unified account across all Dhaka hospitals</li>
        </ul>
        <div class="ssc-actions">
          <a class="btn btn--solid" href="#/doctors">Book an Appointment ${icons.arrowRight}</a>
        </div>
      </div>
      <div class="ssc-visual">
        <div class="ssc-preview-box ssc-preview-box--token">
          <div class="spb-token-badge">
            <span class="spb-lbl">Digital Appointment Token</span>
            <span class="spb-num">#12</span>
            <span class="spb-doc">Prof. Dr. M. Rahman · Medicine</span>
          </div>
          <div class="spb-status-pill">
            <span class="topbar-pulse"></span> Confirmed Online
          </div>
        </div>
      </div>
    </section>

    <!-- Card 2: Live Queue -->
    <section class="svc-showcase-card svc-showcase-card--flip" data-section="live-queue">
      <div class="ssc-copy">
        <span class="ssc-tag">Real-Time Queue</span>
        <h2>Know exactly when to leave home</h2>
        <p>
          Track the live countdown to your appointment. See exactly how many patients are ahead and view your estimated arrival time calculated from the doctor's consultation pace.
        </p>
        <ul class="ssc-points">
          <li>Dynamic countdown to your consultation turn</li>
          <li>Smart arrival estimation based on active clinic pace</li>
          <li>Instant mobile alerts when you are 2 patients away</li>
          <li>No more crowded, stressful waiting rooms</li>
        </ul>
        <div class="ssc-actions">
          <a class="btn btn--solid" href="#/doctors">Find a Doctor &amp; Token ${icons.arrowRight}</a>
        </div>
      </div>
      <div class="ssc-visual">
        <div class="ssc-preview-box ssc-preview-box--queue">
          <div class="queue-demo-card">
            <span class="qdc-tag">Live Queue Tracker</span>
            <div class="qdc-stat-row">
              <div>
                <strong>3</strong>
                <span>Patients Ahead</span>
              </div>
              <div class="qdc-divider"></div>
              <div>
                <strong>~20 min</strong>
                <span>Estimated Wait</span>
              </div>
            </div>
            <div class="qdc-time-bar">
              <span class="qdc-fill" style="width: 70%"></span>
            </div>
            <p class="qdc-tip">Optimal departure: Leave home in 10 minutes</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Card 3: Hospitals & Doctors -->
    <section class="svc-showcase-card" data-section="doctors">
      <div class="ssc-copy">
        <span class="ssc-tag">Unified Network</span>
        <h2>One platform, all major Dhaka hospitals</h2>
        <p>
          Discover reputable hospitals and diagnostic centers across Dhaka. Compare specialist departments, emergency facilities, chamber hours, and consultation fees.
        </p>
        <ul class="ssc-points">
          <li>Comprehensive profiles with degrees and chamber hours</li>
          <li>Department directories and specialized diagnostic services</li>
          <li>Single view of doctors practicing across multiple chambers</li>
        </ul>
        <div class="ssc-actions">
          <a class="btn btn--solid" href="#/clinics">Explore Hospitals ${icons.arrowRight}</a>
        </div>
      </div>
      <div class="ssc-visual">
        <div class="ssc-preview-box ssc-preview-box--hospital">
          <div class="hosp-demo-badge">
            <div>
              <strong>Dhaka Specialized Hospital</strong>
              <span>Shyamoli · 24/7 Emergency &amp; ICU</span>
            </div>
          </div>
          <div class="hosp-dept-pills">
            <span>Cardiology</span>
            <span>Neurology</span>
            <span>Orthopedics</span>
            <span>Diagnostics</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Card 4: AI Health Assistant -->
    <section class="svc-showcase-card svc-showcase-card--flip" data-section="chat">
      <div class="ssc-copy">
        <span class="ssc-tag">AI Healthcare</span>
        <h2>24/7 Intelligent Symptom Triage</h2>
        <p>
          Unsure which specialist you should consult? Describe your symptoms to Daktarly's AI assistant. Get guidance on specialties, urgent red flags, and appointment prep questions.
        </p>
        <ul class="ssc-points">
          <li>Instant symptom triage powered by Google Gemini</li>
          <li>Specialist matching tailored to your specific issues</li>
          <li>Generates prepared questions for your clinic visit</li>
        </ul>
        <div class="ssc-actions">
          <a class="btn btn--solid" href="#/chat">Open AI Chat Assistant ${icons.arrowRight}</a>
        </div>
      </div>
      <div class="ssc-visual">
        <div class="ssc-preview-box ssc-preview-box--ai">
          <div class="ai-demo-bubble">
            <p>Based on recurring back stiffness and posture fatigue, consulting an <strong>Orthopedic Specialist</strong> or <strong>Physiotherapist</strong> is recommended.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Card 5: For Hospitals -->
    <section class="svc-showcase-card" data-section="partners">
      <div class="ssc-copy">
        <span class="ssc-tag">Provider Network</span>
        <h2>For Hospital Administrators &amp; Doctors</h2>
        <p>
          Modernize your patient intake. Join the Daktarly healthcare network to automate queue management, reduce reception telephone burden, and enhance your digital presence.
        </p>
        <ul class="ssc-points">
          <li>Automated token queue software for reception staff</li>
          <li>Hospital admin portal for managing doctors and schedules</li>
          <li>Verified patient reviews that build institutional trust</li>
        </ul>
        <div class="ssc-actions">
          <a class="btn btn--solid" href="#/partners">Partner With Us ${icons.arrowRight}</a>
          <a class="btn btn--ghost" href="#/stafflogin">Staff Portal Log In</a>
        </div>
      </div>
      <div class="ssc-visual">
        <div class="ssc-preview-box ssc-preview-box--partner">
          <strong>Verified Provider Network</strong>
          <span>Empowering Dhaka's Leading Hospitals</span>
        </div>
      </div>
    </section>

  </div>
</div>`;
