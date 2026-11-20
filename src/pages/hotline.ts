import { icons } from "../icons";
import { org } from "../config";

export const renderHotline = (): string => `
<div class="wrap hotline-page-wrap">
  <div class="hotline-hero">
    <div class="hotline-badge">
      <span class="hl-badge-pulse"></span>
      <span>24/7 Direct Patient Support</span>
    </div>
    <h1 class="hotline-title">Healthcare Hotline &amp; Support</h1>
    <p class="hotline-lead">Immediate assistance for consultation bookings, live token inquiries, hospital admissions, and technical help.</p>
  </div>

  <div class="hotline-grid">
    <!-- Primary Phone Hotline Card -->
    <div class="hotline-card hotline-card--primary">
      <div class="hc-icon-box">
        ${icons.phone}
      </div>
      <div class="hc-content">
        <span class="hc-tag">Direct Telephone Line</span>
        <h2>${org.phone}</h2>
        <p>Available 24 hours a day, 7 days a week for immediate patient triage and live serial queue assistance.</p>
        <a class="btn btn--solid hc-action-btn" href="tel:${org.phoneHref}">
          <span class="btn-inner">
            <span class="btn-text">Call ${org.phone}</span>
            <span class="btn-arrow">${icons.arrowRight}</span>
          </span>
        </a>
      </div>
    </div>

    <!-- Official Support Email Card -->
    <div class="hotline-card">
      <div class="hc-icon-box hc-icon-box--mail">
        ${icons.mail}
      </div>
      <div class="hc-content">
        <span class="hc-tag">Electronic Correspondence</span>
        <h2>${org.email}</h2>
        <p>Send patient inquiry logs, appointment verification receipts, or medical record assistance requests.</p>
        <a class="btn btn--ghost hc-action-btn" href="mailto:${org.email}">
          <span class="btn-inner">
            <span class="btn-text">Email Support Desk</span>
            <span class="btn-arrow">${icons.arrowRight}</span>
          </span>
        </a>
      </div>
    </div>
  </div>

  <!-- Bangladesh National Emergency Help Numbers -->
  <div class="emergency-directory-card">
    <div class="edc-header">
      <span class="edc-tag">National Emergency Directory</span>
      <h3>Bangladesh Emergency Services</h3>
      <p>For life-threatening acute emergencies, call national response operators immediately.</p>
    </div>
    <div class="edc-grid">
      <a class="edc-item" href="tel:999">
        <div class="edc-num">999</div>
        <div class="edc-info">
          <strong>National Emergency Services</strong>
          <span>Police, Ambulance &amp; Fire Service</span>
        </div>
      </a>
      <a class="edc-item" href="tel:16263">
        <div class="edc-num">16263</div>
        <div class="edc-info">
          <strong>Shastho Batayon</strong>
          <span>Government Health Call Center</span>
        </div>
      </a>
      <a class="edc-item" href="tel:106">
        <div class="edc-num">106</div>
        <div class="edc-info">
          <strong>Anti-Corruption Hotline</strong>
          <span>Medical Service Integrity Complaints</span>
        </div>
      </a>
    </div>
  </div>
</div>`;
