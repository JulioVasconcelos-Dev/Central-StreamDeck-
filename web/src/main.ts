/** Central PWA - Entry point */

import "./styles.css";
import { App } from "./app";
import { registerSW } from "./sw-register";

// Initialize app when DOM ready
document.addEventListener("DOMContentLoaded", () => {
  const app = new App();
  app.mount(document.getElementById("app")!);
  (window as any).__CENTRAL_APP__ = app; // Debug access
});

// Register service worker
if ("serviceWorker" in navigator) {
  registerSW();
}

// Prevent pull-to-refresh on mobile
document.body.addEventListener("touchmove", (e) => {
  if (e.touches.length > 1) return; // Allow pinch zoom
  if (window.scrollY === 0) e.preventDefault();
}, { passive: false });

// Prevent context menu on long press
document.addEventListener("contextmenu", (e) => e.preventDefault());

// Handle install prompt
let deferredPrompt: BeforeInstallPromptEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e as BeforeInstallPromptEvent;
  // Could show custom install button here
});

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}