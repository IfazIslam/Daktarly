import { parseISO, toISO } from "../auth";

// Custom calendar (not the browser's). Day, month and year views; click the title to zoom out.
// Built for choosing a date of birth: it opens on the year view until a date has been chosen.

export interface DatePicker {
  get: () => string;
  set: (iso: string) => void;
}

interface Options {
  value?: string;
  min?: string;
  max?: string;
  startAt?: "day" | "year"; // view to open on when no date is chosen yet (default: year)
  format?: "full" | "short";
  isDisabled?: (d: Date) => boolean; // days that cannot be chosen (for example days a doctor does not sit)
  onChange?: (iso: string) => void;
}

type Mode = "day" | "month" | "year";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export const formatDate = (iso: string): string => {
  const d = parseISO(iso);
  return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
};

export const formatDateShort = (iso: string): string => {
  const d = parseISO(iso);
  if (!d) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export const renderDateField = (id: string, label: string, name: string, placeholder: string, cls = ""): string => `
  <div class="field datepick ${cls}" data-datepick="${id}">
    <label class="field-label" for="auth-${id}">${label}</label>
    <input id="auth-${id}" name="${name}" type="text" readonly placeholder="${placeholder}" autocomplete="off" role="combobox" aria-haspopup="dialog" aria-expanded="false" aria-controls="cal-${id}" />
    <div class="cal" id="cal-${id}" role="dialog" aria-label="Choose a date"></div>
  </div>`;

const chevron = (dir: "left" | "right"): string =>
  `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true"><path d="${dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;

export const initDatePicker = (root: HTMLElement, opts: Options = {}): DatePicker => {
  const input = root.querySelector<HTMLInputElement>("input")!;
  const cal = root.querySelector<HTMLElement>(".cal")!;

  const today = new Date();
  const maxD = (opts.max ? parseISO(opts.max) : null) ?? today;
  const minD = (opts.min ? parseISO(opts.min) : null) ?? new Date(1900, 0, 1);
  const stripTime = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const inRange = (d: Date): boolean => stripTime(d) >= stripTime(minD) && stripTime(d) <= stripTime(maxD);
  const canPick = (d: Date): boolean => inRange(d) && !opts.isDisabled?.(d);

  let value = "";
  let mode: Mode = "day";
  let viewY = today.getFullYear();
  let viewM = today.getMonth();
  let yearStart = viewY - 5;
  let cursor = new Date(today); // the day the keyboard is on

  const set = (iso: string): void => {
    value = parseISO(iso) ? iso : "";
    input.value = value ? (opts.format === "short" ? formatDateShort(value) : formatDate(value)) : "";
    input.dataset.iso = value;
  };

  const select = (d: Date): void => {
    set(toISO(d));
    opts.onChange?.(value);
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
  };

  const open = (): void => {
    const chosen = parseISO(value);
    if (chosen) {
      mode = "day";
      viewY = chosen.getFullYear();
      viewM = chosen.getMonth();
      cursor = chosen;
    } else if (opts.startAt === "day") {
      mode = "day";
      viewY = today.getFullYear();
      viewM = today.getMonth();
      cursor = new Date(Math.max(stripTime(today), stripTime(minD)));
      if (cursor.getFullYear() !== viewY || cursor.getMonth() !== viewM) {
        viewY = cursor.getFullYear();
        viewM = cursor.getMonth();
      }
    } else {
      // No date yet: start at the year, because a date of birth is usually many years back.
      mode = "year";
      yearStart = maxD.getFullYear() - 24 - 5;
      viewY = maxD.getFullYear();
      viewM = maxD.getMonth();
      cursor = new Date(Math.min(stripTime(today), stripTime(maxD)));
    }
    draw(true);
    root.classList.add("is-open");
    root.closest(".auth-panel, .auth-modal-grid, .auth-inner, .auth-step, [data-step], .field-pair, .field, form")?.classList.add("has-open-picker");
    root.closest(".auth-panel")?.classList.add("has-open-picker");
    input.setAttribute("aria-expanded", "true");
  };

  function close(): void {
    root.classList.remove("is-open");
    root.closest(".auth-panel, .auth-modal-grid, .auth-inner, .auth-step, [data-step], .field-pair, .field, form")?.classList.remove("has-open-picker");
    root.closest(".auth-panel")?.classList.remove("has-open-picker");
    input.setAttribute("aria-expanded", "false");
  }

  const title = (): string => {
    if (mode === "day") return `${MONTHS[viewM]} ${viewY}`;
    if (mode === "month") return String(viewY);
    return `${yearStart} – ${yearStart + 11}`;
  };

  const canPrev = (): boolean => {
    if (mode === "day") return new Date(viewY, viewM, 0).getTime() >= stripTime(minD);
    if (mode === "month") return viewY - 1 >= minD.getFullYear();
    return yearStart > minD.getFullYear();
  };

  const canNext = (): boolean => {
    if (mode === "day") return new Date(viewY, viewM + 1, 1).getTime() <= stripTime(maxD);
    if (mode === "month") return viewY + 1 <= maxD.getFullYear();
    return yearStart + 12 <= maxD.getFullYear();
  };

  const body = (): string => {
    if (mode === "year") {
      return `<div class="cal-grid cal-grid--pick">${Array.from({ length: 12 }, (_, i) => {
        const y = yearStart + i;
        const off = y < minD.getFullYear() || y > maxD.getFullYear();
        const sel = parseISO(value)?.getFullYear() === y;
        return `<button type="button" class="cal-cell${sel ? " is-selected" : ""}${y === today.getFullYear() ? " is-today" : ""}" data-year="${y}"${off ? " disabled" : ""}>${y}</button>`;
      }).join("")}</div>`;
    }

    if (mode === "month") {
      const chosen = parseISO(value);
      return `<div class="cal-grid cal-grid--pick">${MONTHS.map((m, i) => {
        const first = new Date(viewY, i, 1);
        const last = new Date(viewY, i + 1, 0);
        const off = stripTime(last) < stripTime(minD) || stripTime(first) > stripTime(maxD);
        const sel = chosen?.getFullYear() === viewY && chosen.getMonth() === i;
        const now = today.getFullYear() === viewY && today.getMonth() === i;
        return `<button type="button" class="cal-cell${sel ? " is-selected" : ""}${now ? " is-today" : ""}" data-month="${i}"${off ? " disabled" : ""}>${m.slice(0, 3)}</button>`;
      }).join("")}</div>`;
    }

    const first = new Date(viewY, viewM, 1).getDay();
    const days = new Date(viewY, viewM + 1, 0).getDate();
    const cells: string[] = Array.from({ length: first }, () => `<span class="cal-blank"></span>`);
    for (let d = 1; d <= days; d++) {
      const date = new Date(viewY, viewM, d);
      const iso = toISO(date);
      const cls = [
        "cal-cell",
        iso === value ? "is-selected" : "",
        iso === toISO(today) ? "is-today" : "",
        iso === toISO(cursor) ? "is-cursor" : "",
      ]
        .filter(Boolean)
        .join(" ");
      cells.push(`<button type="button" class="${cls}" data-day="${d}"${canPick(date) ? "" : " disabled"}>${d}</button>`);
    }
    return `<div class="cal-week">${WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div><div class="cal-grid">${cells.join("")}</div>`;
  };

  function draw(animate: boolean): void {
    cal.innerHTML = `
      <div class="cal-head">
        <button type="button" class="cal-nav" data-nav="-1" aria-label="Previous"${canPrev() ? "" : " disabled"}>${chevron("left")}</button>
        <button type="button" class="cal-title" data-zoom${mode === "year" ? " disabled" : ""}>${title()}</button>
        <button type="button" class="cal-nav" data-nav="1" aria-label="Next"${canNext() ? "" : " disabled"}>${chevron("right")}</button>
      </div>
      <div class="cal-body${animate ? " is-anim" : ""}">${body()}</div>`;
  }

  // Keep focus in the input while clicking inside the calendar.
  cal.addEventListener("mousedown", (e) => e.preventDefault());

  cal.addEventListener("click", (e) => {
    const t = e.target as Element;

    const nav = t.closest<HTMLElement>("[data-nav]");
    if (nav) {
      const step = Number(nav.dataset.nav);
      if (mode === "day") {
        const d = new Date(viewY, viewM + step, 1);
        viewY = d.getFullYear();
        viewM = d.getMonth();
      } else if (mode === "month") viewY += step;
      else yearStart += step * 12;
      return draw(true);
    }

    if (t.closest("[data-zoom]")) {
      if (mode === "day") mode = "month";
      else if (mode === "month") {
        mode = "year";
        yearStart = viewY - 5;
      }
      return draw(true);
    }

    const year = t.closest<HTMLElement>("[data-year]");
    if (year) {
      viewY = Number(year.dataset.year);
      mode = "month";
      return draw(true);
    }

    const month = t.closest<HTMLElement>("[data-month]");
    if (month) {
      viewM = Number(month.dataset.month);
      mode = "day";
      return draw(true);
    }

    const day = t.closest<HTMLElement>("[data-day]");
    if (day) select(new Date(viewY, viewM, Number(day.dataset.day)));
  });

  input.addEventListener("focus", open);
  input.addEventListener("click", () => {
    if (!root.classList.contains("is-open")) open();
  });
  input.addEventListener("blur", close);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close();
    if (!root.classList.contains("is-open")) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        e.preventDefault();
        open();
      }
      return;
    }
    if (mode !== "day") return;

    const move: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in move) {
      e.preventDefault();
      const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + move[e.key]);
      if (!inRange(next)) return;
      cursor = next;
      const monthChanged = next.getMonth() !== viewM || next.getFullYear() !== viewY;
      viewY = next.getFullYear();
      viewM = next.getMonth();
      draw(monthChanged);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (canPick(cursor)) select(cursor);
    }
  });

  set(opts.value ?? "");
  return { get: () => value, set };
};
