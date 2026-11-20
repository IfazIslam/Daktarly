import { icons } from "../icons";
import { org, socials } from "../config";

const yearRange = (): string => {
  const now = new Date().getFullYear();
  return now > org.foundedYear ? `${org.foundedYear} – ${now}` : `${org.foundedYear}`;
};

export const renderFooter = (): string => `
<footer class="site-footer">
  <div class="footer-main">
    <div class="footer-brand">
      <a class="footer-logo" href="#/home">Daktarly</a>
      <h2 class="footer-heading">Get in touch</h2>
      <ul class="social">
        ${socials
          .map(
            (s) =>
              `<li><a href="${s.href}" target="_blank" rel="noopener noreferrer" aria-label="${s.label}">${icons[s.icon]}</a></li>`,
          )
          .join("")}
      </ul>
    </div>

    <div class="footer-col">
      <h2 class="footer-heading">Services</h2>
      <ul>
        <li><a href="#/services/booking">Book an Appointment</a></li>
        <li><a href="#/services/live-queue">Live Wait Time</a></li>
        <li><a href="#/services/ratings">Ratings &amp; Reviews</a></li>
        <li><a href="#/services/doctors">Hospitals &amp; Doctors</a></li>
        <li><a href="#/services/chat">AI Chat</a></li>
      </ul>
    </div>

    <div class="footer-col">
      <h2 class="footer-heading">Resources</h2>
      <ul>
        <li><a href="#/doctors">Our Doctors</a></li>
        <li><a href="#/clinics">Hospitals &amp; Clinics</a></li>
        <li><a href="#/faq">FAQ</a></li>
        <li><a href="#/welcome">Welcome page</a></li>
        <li><a href="#/about">About Daktarly</a></li>
        <li><a href="#/community">Community</a></li>
        <li><a href="#/partners">For Hospitals &amp; Doctors</a></li>
        <li><button class="footer-link-btn" type="button" data-open-install>Install Web App</button></li>
      </ul>
    </div>
  </div>

  <div class="footer-bottom">
    <p>&copy; ${yearRange()} Daktarly. All rights reserved.</p>
    <ul>
      <li><a href="#/privacy">Privacy Notice</a></li>
      <li><a href="#/privacy">Terms of Use</a></li>
    </ul>
  </div>
</footer>`;
