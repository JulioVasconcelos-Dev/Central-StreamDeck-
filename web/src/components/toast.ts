/** Central PWA - Toast Notifications */

import { createElement } from "../utils/dom";

let container: HTMLElement | null = null;

function getContainer(): HTMLElement {
  if (!container) {
    container = createElement("div", { class: "toast-container" });
    document.body.appendChild(container);
  }
  return container;
}

export const Toast = {
  show(message: string, type: "info" | "error" = "info", duration = 3000) {
    const toast = createElement("div", { class: `toast ${type === "error" ? "error" : ""}` }, message);
    getContainer().appendChild(toast);

    // Auto remove
    setTimeout(() => {
      toast.style.animation = "slideUp 200ms reverse";
      setTimeout(() => toast.remove(), 200);
    }, duration);

    // Click to dismiss
    toast.addEventListener("click", () => {
      toast.style.animation = "slideUp 200ms reverse";
      setTimeout(() => toast.remove(), 200);
    });
  },

  info(message: string, duration?: number) {
    this.show(message, "info", duration);
  },

  error(message: string, duration?: number) {
    this.show(message, "error", duration);
  },
};