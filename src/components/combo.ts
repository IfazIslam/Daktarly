const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// Text input with a scrollable, filterable suggestion list. Free text is allowed.
export const initCombo = (root: HTMLElement, options: string[], opts: { readonly?: boolean } = {}): void => {
  const input = root.querySelector<HTMLInputElement>("input")!;
  const list = root.querySelector<HTMLUListElement>(".combo-list")!;
  let shown: string[] = [];
  let active = -1;
  let scrollTimer = 0;

  const render = (): void => {
    const q = opts.readonly ? "" : input.value.trim().toLowerCase();
    shown = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
    active = -1;
    list.innerHTML = shown.length
      ? shown.map((o, i) => `<li class="combo-opt" role="option" data-i="${i}">${esc(o)}</li>`).join("")
      : `<li class="combo-empty">No match. Your text will be used.</li>`;
  };

  const setActive = (i: number): void => {
    active = i;
    list.querySelectorAll(".combo-opt").forEach((el, idx) => el.classList.toggle("is-active", idx === i));
    list.querySelectorAll(".combo-opt")[i]?.scrollIntoView({ block: "nearest" });
  };

  const open = (): void => {
    render();
    root.classList.add("is-open");
    input.setAttribute("aria-expanded", "true");
    const selected = shown.indexOf(input.value);
    if (opts.readonly && selected >= 0) setActive(selected);
  };

  const close = (): void => {
    root.classList.remove("is-open");
    input.setAttribute("aria-expanded", "false");
  };

  const choose = (i: number): void => {
    if (shown[i] === undefined) return;
    input.value = shown[i];
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
  };

  input.addEventListener("focus", open);
  input.addEventListener("click", () => {
    if (!root.classList.contains("is-open")) open();
  });
  input.addEventListener("input", open);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!root.classList.contains("is-open")) open();
      setActive(Math.min(shown.length - 1, active + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(0, active - 1));
    } else if (e.key === "Enter" && root.classList.contains("is-open") && active >= 0) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      close();
    }
  });

  // mousedown (not click) so the input keeps focus while choosing
  list.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const li = (e.target as Element).closest<HTMLElement>(".combo-opt");
    if (li) choose(Number(li.dataset.i));
  });

  // Scrollbar only shows while the list is scrolling
  list.addEventListener(
    "scroll",
    () => {
      list.classList.add("is-scrolling");
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => list.classList.remove("is-scrolling"), 900);
    },
    { passive: true },
  );
};
