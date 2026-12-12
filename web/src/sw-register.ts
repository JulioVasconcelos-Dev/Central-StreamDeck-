/** Central PWA - Service Worker Registration */

export async function registerSW() {
  if (!("serviceWorker" in navigator)) return;

  try {
    const registration = await navigator.serviceWorker.register("/central/sw.js", {
      scope: "/central/",
    });

    registration.addEventListener("updatefound", () => {
      const newWorker = registration.installing;
      if (!newWorker) return;

      newWorker.addEventListener("statechange", () => {
        if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
          // New version available
          showUpdatePrompt(registration);
        }
      });
    });

    // Check for updates periodically
    setInterval(() => registration.update(), 60 * 60 * 1000); // 1 hour

    console.log("[SW] Registered:", registration.scope);
  } catch (err) {
    console.error("[SW] Registration failed:", err);
  }
}

function showUpdatePrompt(registration: ServiceWorkerRegistration) {
  const prompt = document.createElement("div");
  prompt.style.cssText = `
    position:fixed;bottom:24px;left:50%;transform:translateX(-50%);
    background:var(--bg-elevated);border:1px solid var(--accent);
    border-radius:12px;padding:16px 24px;z-index:1000;
    display:flex;gap:12px;align-items:center;box-shadow:var(--shadow);
    font-family:system-ui;font-size:0.9rem;
  `;
  prompt.innerHTML = `
    <span>Nova versão disponível!</span>
    <button id="sw-update" style="
      background:var(--accent);color:var(--bg);border:none;
      padding:8px 16px;border-radius:8px;font-weight:600;cursor:pointer;
    ">Atualizar</button>
    <button id="sw-dismiss" style="
      background:transparent;color:var(--fg-muted);border:none;cursor:pointer;
    ">Depois</button>
  `;

  document.body.appendChild(prompt);

  prompt.querySelector("#sw-update")?.addEventListener("click", () => {
    if (registration.waiting) {
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  });

  prompt.querySelector("#sw-dismiss")?.addEventListener("click", () => {
    prompt.remove();
  });
}

// Listen for controller change (update applied)
let refreshing = false;
navigator.serviceWorker.addEventListener("controllerchange", () => {
  if (refreshing) return;
  refreshing = true;
  window.location.reload();
});