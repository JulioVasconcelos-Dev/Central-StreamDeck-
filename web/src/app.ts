/** Central PWA - Main Application */

import { WebSocketClient } from "./ws";
import { AuthScreen } from "./screens/auth";
import { HomeScreen } from "./screens/home";
import { SpotifyScreen } from "./screens/spotify";
import { GestureHandler } from "./gestures";
import { Toast } from "./components/toast";

export type ScreenId = "auth" | "home" | "spotify";

interface AppState {
  screen: ScreenId;
  connected: boolean;
  sessionId: string | null;
}

type StateListener = (state: AppState) => void;

export class App {
  private state: AppState = {
    screen: "auth",
    connected: false,
    sessionId: null,
  };
  private listeners: Set<StateListener> = new Set();
  private ws: WebSocketClient;
  private screens: Map<ScreenId, HTMLElement> = new Map();
  private gestureHandler: GestureHandler;
  private currentScreenEl: HTMLElement | null = null;

  constructor() {
    this.ws = new WebSocketClient({
      onOpen: () => this.setState({ connected: true }),
      onClose: () => this.setState({ connected: false, screen: "auth", sessionId: null }),
      onMessage: (msg) => this.handleMessage(msg),
      onError: (err) => Toast.show(err, "error"),
    });

    this.gestureHandler = new GestureHandler({
      onSwipeLeft: () => this.navigate("spotify"),
      onSwipeRight: () => this.navigate("home"),
    });
  }

  mount(root: HTMLElement) {
    // Create screens
    this.screens.set("auth", new AuthScreen(this).render());
    this.screens.set("home", new HomeScreen(this).render());
    this.screens.set("spotify", new SpotifyScreen(this).render());

    // Append all screens to root
    for (const [id, el] of this.screens) {
      el.classList.add("screen");
      el.id = `screen-${id}`;
      root.appendChild(el);
    }

    // Show initial screen
    this.showScreen(this.state.screen);

    // Attach gesture handler to document
    this.gestureHandler.attach(document.body);

    // Start connection
    this.connect();
  }

  private connect() {
    // In production, this would be the GitHub Pages URL
    // For dev, we use localhost
    const wsUrl = import.meta.env.DEV
      ? "wss://localhost:8765"
      : "wss://your-tailscale-ip:8765"; // Configure via settings later
    this.ws.connect(wsUrl);
  }

  private handleMessage(msg: any) {
    switch (msg.type) {
      case "auth:ok":
        this.setState({ sessionId: msg.sessionId, screen: "home" });
        Toast.show("Conectado!");
        break;
      case "auth:fail":
        Toast.show(msg.reason || "PIN inválido", "error");
        break;
      case "apps:list":
        this.getScreen("home")?.updateApps(msg.apps);
        break;
      case "spotify:state":
        this.getScreen("spotify")?.updateState(msg);
        break;
      case "spotify:track":
        this.getScreen("spotify")?.updateTrack(msg.track);
        break;
      case "monitor:data":
        this.getScreen("home")?.updateMonitor(msg);
        break;
      case "error":
        Toast.show(msg.message, "error");
        break;
    }
  }

  setState(partial: Partial<AppState>) {
    this.state = { ...this.state, ...partial };
    if (partial.screen) this.showScreen(partial.screen);
    this.listeners.forEach((l) => l(this.state));
  }

  getState(): Readonly<AppState> {
    return this.state;
  }

  subscribe(listener: StateListener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  navigate(screen: ScreenId) {
    if (screen !== this.state.screen) {
      this.setState({ screen });
    }
  }

  private showScreen(screen: ScreenId) {
    if (this.currentScreenEl) {
      this.currentScreenEl.classList.remove("active");
      this.currentScreenEl.classList.add("exiting");
      // Wait for exit animation
      setTimeout(() => {
        this.currentScreenEl!.classList.remove("exiting");
        this.currentScreenEl!.style.display = "none";
      }, 150);
    }

    const nextEl = this.screens.get(screen);
    if (nextEl) {
      nextEl.style.display = "flex";
      // Force reflow for animation
      nextEl.offsetHeight;
      nextEl.classList.add("active");
      this.currentScreenEl = nextEl;
    }
  }

  getScreen<T extends HTMLElement>(id: ScreenId): T | null {
    return this.screens.get(id) as T | null;
  }

  // WebSocket actions
  sendAuth(pin: string) {
    this.ws.send({ type: "auth", pin });
  }

  sendSpotifyPlay() {
    this.ws.send({ type: "spotify:play" });
  }

  sendSpotifyPause() {
    this.ws.send({ type: "spotify:pause" });
  }

  sendSpotifyNext() {
    this.ws.send({ type: "spotify:next" });
  }

  sendSpotifyPrev() {
    this.ws.send({ type: "spotify:prev" });
  }

  sendSpotifySeek(position: number) {
    this.ws.send({ type: "spotify:seek", position });
  }

  sendAppLaunch(appId: string) {
    this.ws.send({ type: "app:launch", id: appId });
  }

  sendMonitorSubscribe(intervalMs: number) {
    this.ws.send({ type: "monitor:subscribe", intervalMs });
  }

  destroy() {
    this.gestureHandler.detach();
    this.ws.disconnect();
    for (const el of this.screens.values()) {
      el.remove();
    }
  }
}

// Global types for debug
declare global {
  interface Window {
    __CENTRAL_APP__: App;
  }
}