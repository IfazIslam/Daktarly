import { faqGroups } from "../content";
import { renderFaqList } from "../components/faq";

export const renderFaqPage = (): string => `
<div class="wrap faq-page-wrap">
  <header class="doc-hero faq-hero">
    <div class="faq-hero-badge">
      <span>Knowledge Base &amp; Help Center</span>
    </div>
    <h1 class="faq-hero-title">Frequently Asked Questions</h1>
    <p class="faq-hero-lead">Find clear answers about appointment scheduling, live queue tracking, doctor verification, and hospital network operations.</p>
  </header>
  <div class="faq-page">
    ${faqGroups
      .map(
        (g) => `
      <section class="faq-group">
        <h2 class="faq-group-title">${g.title}</h2>
        ${renderFaqList(g.items)}
      </section>`,
      )
      .join("")}
  </div>
</div>`;
