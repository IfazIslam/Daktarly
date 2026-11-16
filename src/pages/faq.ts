import { faqGroups } from "../content";
import { renderFaqList } from "../components/faq";

export const renderFaqPage = (): string => `
<div class="wrap">
  <header class="doc-hero">
    <h1>FAQ</h1>
    <p class="lead">What Daktarly is, why we are building it and how it works for patients, doctors and hospitals.</p>
  </header>
  <div class="faq-page">
    ${faqGroups
      .map(
        (g) => `
      <section class="faq-group">
        <h2>${g.title}</h2>
        ${renderFaqList(g.items)}
      </section>`,
      )
      .join("")}
  </div>
</div>`;
