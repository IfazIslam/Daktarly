import { icons } from "../icons";

export type ButtonVariant = "solid" | "ghost" | "light" | "link" | "link-ink";

export const button = (label: string, href: string, variant: ButtonVariant = "solid"): string => {
  // Underline buttons: plain text with an underline that grows from the center on hover.
  if (variant === "link" || variant === "link-ink") {
    return `<a class="ulink${variant === "link-ink" ? " ulink--ink" : ""}" href="${href}"><span>${label}</span>${icons.arrowRight}</a>`;
  }
  return `<a class="btn btn--${variant}" href="${href}"><span class="btn-inner"><span class="btn-text">${label}</span>${icons.arrow}</span></a>`;
};
