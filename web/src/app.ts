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

// Common screen interface
interface Screen {
  render(): HTMLElement;
}

interface HomeScreenType extends Screen {
  updateApps(apps: Array<{ id: string; name: string; icon: string }>): void;
  updateMonitor(data: any): void;
}

interface SpotifyScreenType extends Screen {
  updateState(msg: any): void;
  updateTrack(track: any): void;
}

export class App {
  private state: AppState = {
    screen: "auth",
    connected: false,
    sessionId: null,
  };
  private listeners: Set<StateListener> = new Set();
  private ws: WebSocketClient;
  private screens: Map<ScreenId, Screen> = new Map();
  private homeScreen: HomeScreenType | null = null;
  private spotifyScreen: SpotifyScreenType | null = null;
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
    const authScreen = new AuthScreen(this);
    this.homeScreen = new HomeScreen(this);
    this.spotifyScreen = new SpotifyScreen(this);

    this.screens.set("auth", authScreen);
    this.screens.set("home", this.homeScreen);
    this.screens.set("spotify", this.spotifyScreen);

    // Append all screens to root
    for (const [id, screen] of this.screens) {
      const el = screen.render();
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
    const wsUrl = import.meta.env.DEV
      ? "wss://localhost:8765"
      : "wss://your-tailscale-ip:8765";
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
        this.homeScreen?.updateApps(msg.apps);
        break;
      case "spotify:state":
        this.spotifyScreen?.updateState(msg);
        break;
      case "spotify:track":
        this.spotifyScreen?.updateTrack(msg.track);
        break;
      case "monitor:data":
        this.homeScreen?.updateMonitor(msg);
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
      setTimeout(() => {
        this.currentScreenEl!.classList.remove("exiting");
        this.currentScreenEl!.style.display = "none";
      }, 150);
    }

    const screenInstance = this.screens.get(screen);
    if (screenInstance) {
      const nextEl = (screenInstance as any).render?.() ?? (screenInstance as any).element;
      // Find the already rendered element
      const el = document.getElementById(`screen-${screen}`);
      if (el) {
        el.style.display = "flex";
        el.offsetHeight;
        el.classList.add("active");
        this.currentScreenEl = el;
      }
    }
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
    for (const screen of this.screens.values()) {
      const el = (screen as any).element;
      if (el) el.remove();
    }
  }
}

declare global {
  interface Window {
    __CENTRAL_APP__: App;
  }
}