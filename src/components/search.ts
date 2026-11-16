import { icons } from "../icons";
import { search } from "../data";

export const renderSearch = (): string => `
<div class="search-layer" id="search-layer" inert>
  <div class="search-backdrop" data-close></div>
  <section class="search-panel" role="dialog" aria-modal="true" aria-labelledby="search-title">
    <button class="search-close" type="button" aria-label="Close search" data-close>${icons.close}</button>
    <div class="search-inner">
      <h2 class="search-title" id="search-title">How can we help you?</h2>
      <form class="search-form" id="search-form" autocomplete="off">
        <input class="search-input" type="search" name="q" placeholder="Try “fever treatment” or “skin rash”" aria-label="What can we search for you?" />
        <fieldset class="search-scope">
          <legend>Search in</legend>
          <label class="check"><input type="checkbox" name="doctors" checked /><span>Doctors</span></label>
          <label class="check"><input type="checkbox" name="services" checked /><span>Services</span></label>
        </fieldset>
      </form>
      <ul class="search-results" id="search-results" aria-live="polite"></ul>
    </div>
  </section>
</div>`;

export const initSearch = (): void => {
  const layer = document.querySelector<HTMLElement>("#search-layer")!;
  const openBtn = document.querySelector<HTMLButtonElement>("#search-open")!;
  const form = document.querySelector<HTMLFormElement>("#search-form")!;
  const input = form.querySelector<HTMLInputElement>(".search-input")!;
  const results = document.querySelector<HTMLUListElement>("#search-results")!;

  const open = (): void => {
    layer.inert = false;
    layer.classList.add("is-open");
    input.focus({ preventScroll: true });
  };

  const close = (): void => {
    layer.classList.remove("is-open");
    layer.inert = true;
    openBtn.focus({ preventScroll: true });
  };

  const message = (text: string): void => {
    results.innerHTML = "";
    const li = document.createElement("li");
    li.className = "search-note";
    li.textContent = text;
    results.append(li);
  };

  const run = (): void => {
    const data = new FormData(form);
    const scope = { doctors: data.has("doctors"), services: data.has("services") };
    const query = String(data.get("q") ?? "").trim();

    if (!scope.doctors && !scope.services) return message("Choose doctors, services or both to search.");
    if (!query) {
      results.innerHTML = "";
      return;
    }

    const found = search(query, scope);
    if (found.length === 0) return message("No match yet. Try a symptom, a specialty or a service name.");

    results.innerHTML = found
      .map(
        (item) => `
        <li>
          <a class="result" href="${item.href}" data-close>
            <span class="result-main"><span class="result-name">${item.name}</span><span class="result-detail">${item.detail}</span></span>
            <span class="result-tag">${item.type === "doctor" ? "Doctor" : "Service"}</span>
          </a>
        </li>`,
      )
      .join("");
  };

  openBtn.addEventListener("click", open);
  layer.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-close]")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && layer.classList.contains("is-open")) close();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    run();
  });
  form.addEventListener("input", run);
};
