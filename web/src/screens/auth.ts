/** Central PWA - Auth Screen */

import { App } from "../app";
import { createElement } from "../utils/dom";

export class AuthScreen {
  private app: App;
  private digits: HTMLInputElement[] = [];
  private currentIndex = 0;
  public element: HTMLElement | null = null;

  constructor(app: App) {
    this.app = app;
  }

  render(): HTMLElement {
    const container = createElement("div", { class: "auth-screen" });

    // Title
    const title = createElement("h1", { class: "auth-title" }, "Central");
    container.appendChild(title);

    // Description
    const desc = createElement("p", { class: "auth-desc" },
      "Digite o PIN de 6 dígitos exibido no console do agente no PC"
    );
    container.appendChild(desc);

    // PIN Input
    const pinInput = createElement("div", { class: "pin-input" });
    for (let i = 0; i < 6; i++) {
      const input = createElement("input", {
        class: "pin-digit",
        type: "text",
        inputMode: "numeric",
        maxLength: "1",
        autocomplete: "one-time-code",
        "aria-label": `Dígito ${i + 1}`,
      });
      input.dataset.index = String(i);
      input.addEventListener("input", (e) => this.onDigitInput(e, i));
      input.addEventListener("keydown", (e) => this.onKeyDown(e, i));
      input.addEventListener("paste", (e) => this.onPaste(e));
      pinInput.appendChild(input);
      this.digits.push(input);
    }
    container.appendChild(pinInput);

    // Auto-focus first digit
    setTimeout(() => this.digits[0]?.focus(), 100);

    // Status
    const status = createElement("div", { class: "header-status", style: "margin-top: 16px;" });
    const dot = createElement("span", { class: "status-dot" });
    const text = createElement("span", {}, "Desconectado");
    status.append(dot, text);
    container.appendChild(status);

    // Listen for connection state
    this.app.subscribe((state) => {
      dot.classList.toggle("connected", state.connected);
      text.textContent = state.connected ? "Conectado - Insira PIN" : "Desconectado";
    });

    this.element = container;
    return container;
  }

  private onDigitInput(e: Event, index: number) {
    const input = e.target as HTMLInputElement;
    const value = input.value.replace(/\D/g, "");
    input.value = value;

    if (value) {
      input.classList.add("filled");
      if (index < 5) {
        this.digits[index + 1].focus();
      } else {
        // All 6 digits filled - submit
        this.submitPin();
      }
    } else {
      input.classList.remove("filled");
    }
  }

  private onKeyDown(e: KeyboardEvent, index: number) {
    if (e.key === "Backspace" && !this.digits[index].value && index > 0) {
      this.digits[index - 1].focus();
    }
    if (e.key === "ArrowLeft" && index > 0) {
      this.digits[index - 1].focus();
    }
    if (e.key === "ArrowRight" && index < 5) {
      this.digits[index + 1].focus();
    }
  }

  private onPaste(e: ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData?.getData("text")?.replace(/\D/g, "") || "";
    if (text.length === 6) {
      this.digits.forEach((d, i) => {
        d.value = text[i];
        d.classList.add("filled");
      });
      this.submitPin();
    }
  }

  private submitPin() {
    const pin = this.digits.map((d) => d.value).join("");
    if (pin.length === 6) {
      this.app.sendAuth(pin);
    }
  }
}