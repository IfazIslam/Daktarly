import type { Faq } from "../content";
import { icons } from "../icons";

let counter = 0;

export const renderFaqList = (items: Faq[], sectionPrefix = ""): string =>
  `<div class="faq-list">${items
    .map((item, i) => {
      const id = `faq-${counter++}`;
      const section = sectionPrefix ? ` data-section="${sectionPrefix}-${i}"` : "";
      return `
      <div class="faq-item"${section}>
        <h3 class="faq-heading">
          <button class="faq-q" type="button" aria-expanded="false" aria-controls="${id}">
            <span class="faq-q-text">${item.q}</span><span class="faq-chevron" aria-hidden="true">${icons.chevron}</span>
          </button>
        </h3>
        <div class="faq-a" id="${id}"><div><p>${item.a}</p></div></div>
      </div>`;
    })
    .join("")}</div>`;

export const initFaq = (): (() => void) => {
  const onClick = (e: Event): void => {
    const btn = (e.target as Element).closest<HTMLButtonElement>(".faq-q");
    if (!btn) return;
    const item = btn.closest(".faq-item")!;
    const open = item.classList.toggle("is-open");
    btn.setAttribute("aria-expanded", String(open));
  };
  document.addEventListener("click", onClick);
  return () => document.removeEventListener("click", onClick);
};
