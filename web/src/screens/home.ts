/** Central PWA - Home Screen (App Launcher) */

import { App } from "../app";
import { createElement } from "../utils/dom";
import { Toast } from "../components/toast";

interface AppDef {
  id: string;
  name: string;
  icon: string;
}

export class HomeScreen {
  private app: App;
  private gridEl: HTMLElement;
  private monitorEl: HTMLElement | null = null;
  private apps: AppDef[] = [];

  constructor(app: App) {
    this.app = app;
    this.gridEl = createElement("div", { class: "grid" });
  }

  render(): HTMLElement {
    const container = createElement("div", { class: "screen" });

    // Header
    const header = createElement("header", { class: "header" });
    header.appendChild(createElement("h1", { class: "header-title" }, "Central"));

    const status = createElement("div", { class: "header-status" });
    const dot = createElement("span", { class: "status-dot" });
    const text = createElement("span", {}, "Conectando...");
    status.append(dot, text);
    header.appendChild(status);
    container.appendChild(header);

    // Monitor bar (collapsible)
    this.monitorEl = createElement("div", { class: "monitor-bar", style: "display:none;padding:8px 16px;border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--fg-muted);" });
    container.appendChild(this.monitorEl);

    // Grid
    container.appendChild(this.gridEl);

    // Connection state
    this.app.subscribe((state) => {
      dot.classList.toggle("connected", state.connected);
      text.textContent = state.connected ? "Conectado" : "Desconectado";
    });

    // Request apps list on connect
    this.app.subscribe((state) => {
      if (state.connected && this.apps.length === 0) {
        // Apps list comes via WS message
      }
    });

    // Start monitor subscription
    if (this.app.getState().connected) {
      this.app.sendMonitorSubscribe(5000);
    }

    return container;
  }

  updateApps(apps: AppDef[]) {
    this.apps = apps;
    this.gridEl.innerHTML = "";

    for (const appDef of apps) {
      const btn = createElement("button", {
        class: "btn",
        "data-app-id": appDef.id,
      });
      btn.innerHTML = `
        <span class="btn-icon">${appDef.icon}</span>
        <span class="btn-label">${appDef.name}</span>
      `;
      btn.addEventListener("click", () => this.launchApp(appDef.id));
      this.gridEl.appendChild(btn);
    }
  }

  private launchApp(appId: string) {
    this.app.sendAppLaunch(appId);
    Toast.show(`Iniciando ${this.apps.find(a => a.id === appId)?.name || appId}...`);
  }

  updateMonitor(data: any) {
    if (!this.monitorEl) return;
    this.monitorEl.style.display = "flex";
    this.monitorEl.style.justifyContent = "space-around";
    this.monitorEl.innerHTML = `
      <span>CPU: ${data.cpu}%</span>
      <span>RAM: ${data.ram}% (${data.ramUsedGb}/${data.ramTotalGb} GB)</span>
      ${data.gpu !== null ? `<span>GPU: ${data.gpu}% ${data.gpuName || ""}</span>` : ""}
    `;
  }
}