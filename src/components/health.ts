import { NONE_KEY, questions } from "../health";
import type { Health } from "../health";

// The health questions as tap-to-choose options. Used on the sign up panel and on My profile.

export interface HealthForm {
  get: () => Health;
  set: (h: Health | null) => void;
  firstUnanswered: () => string | null;
  reset: () => void;
}

export const renderHealthQuestions = (prefix: string): string =>
  `<div class="hq-list">${questions
    .map(
      (q, i) => `
  <fieldset class="hq${q.multi ? " hq--multi" : ""}" data-q="${q.id}">
    <legend><span class="hq-num">${i + 1}</span>${q.label}${q.multi ? "<em>Choose all that apply</em>" : ""}</legend>
    <div class="opts">
      ${q.options
        .map(
          (o) => `<label class="opt"><input type="${q.multi ? "checkbox" : "radio"}" name="${prefix}-${q.id}" value="${o.key}" /><span>${o.label}</span></label>`,
        )
        .join("")}
    </div>
  </fieldset>`,
    )
    .join("")}</div>`;

export const initHealthQuestions = (root: HTMLElement): HealthForm => {
  const boxes = (id: string): HTMLInputElement[] => [
    ...root.querySelectorAll<HTMLInputElement>(`[data-q="${id}"] input`),
  ];
  const chosen = (id: string): string[] => boxes(id).filter((b) => b.checked).map((b) => b.value);

  // "None of these" and the other choices of a multiple choice question exclude each other.
  root.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.type !== "checkbox" || !input.checked) return;
    const group = boxes(input.closest<HTMLElement>("[data-q]")!.dataset.q!);
    for (const b of group) {
      if (b === input) continue;
      if (input.value === NONE_KEY || b.value === NONE_KEY) b.checked = false;
    }
  });

  const get = (): Health => ({
    frequency: chosen("frequency")[0] ?? "",
    problems: chosen("problems"),
    conditions: chosen("conditions"),
    duration: chosen("duration")[0] ?? "",
    impact: chosen("impact")[0] ?? "",
    medicines: chosen("medicines")[0] ?? "",
    allergies: chosen("allergies"),
    tobacco: chosen("tobacco")[0] ?? "",
  });

  const set = (h: Health | null): void => {
    for (const q of questions) {
      const value = h ? h[q.id] : q.multi ? [] : "";
      const picked = Array.isArray(value) ? value : [value];
      for (const b of boxes(q.id)) b.checked = picked.includes(b.value);
    }
  };

  return {
    get,
    set,
    reset: () => set(null),
    firstUnanswered: () => {
      const answers = get();
      const q = questions.find((x) => {
        const a = answers[x.id];
        return Array.isArray(a) ? a.length === 0 : a === "";
      });
      return q ? q.label : null;
    },
  };
};
