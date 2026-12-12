/** Central PWA - Spotify Player Screen */

import { App } from "../app";
import { createElement } from "../utils/dom";
import { AlbumArt } from "../components/album-art";
import { createProgressBar, ProgressBar } from "../components/progress";

interface Track {
  id: string;
  name: string;
  artist: string;
  album: string;
  artUrl: string;
  durationMs: number;
}

interface SpotifyState {
  playing: boolean;
  track: Track | null;
  position: number; // 0-1
  duration: number; // ms
}

export class SpotifyScreen {
  private app: App;
  private albumArt: AlbumArt;
  private progressBar: ProgressBar;
  private titleEl!: HTMLElement;
  private artistEl!: HTMLElement;
  private playPauseBtn!: HTMLButtonElement;
  private state: SpotifyState = {
    playing: false,
    track: null,
    position: 0,
    duration: 0,
  };
  public element: HTMLElement | null = null;

  constructor(app: App) {
    this.app = app;
    this.albumArt = new AlbumArt();
    this.progressBar = createProgressBar();
  }

  render(): HTMLElement {
    const container = createElement("div", { class: "spotify-screen" });

    // Header
    const header = createElement("header", { class: "header" });
    header.appendChild(createElement("h1", { class: "header-title" }, "Spotify"));
    container.appendChild(header);

    // Album Art
    const artContainer = createElement("div");
    artContainer.appendChild(this.albumArt.render());
    container.appendChild(artContainer);

    // Track Info
    const info = createElement("div", { class: "track-info" });
    this.titleEl = createElement("div", { class: "track-title" }, "Nenhuma música");
    this.artistEl = createElement("div", { class: "track-artist" }, "Conecte ao PC");
    info.append(this.titleEl, this.artistEl);
    container.appendChild(info);

    // Progress Bar
    const progressContainer = createElement("div", { class: "progress-container" });
    const timeCurrent = createElement("span", { class: "time-current" }, "0:00");
    const timeTotal = createElement("span", { class: "time-total" }, "0:00");
    progressContainer.append(timeCurrent, this.progressBar.render(), timeTotal);
    container.appendChild(progressContainer);

    // Store time elements for updates
    this.progressBar.setTimeElements(timeCurrent, timeTotal);

    // Controls
    const controls = createElement("div", { class: "controls" });

    const prevBtn = createElement("button", { class: "control-btn", "aria-label": "Anterior" }, "⏮");
    prevBtn.addEventListener("click", () => this.app.sendSpotifyPrev());

    this.playPauseBtn = createElement("button", { class: "control-btn main", "aria-label": "Play/Pause" }, "▶");
    this.playPauseBtn.addEventListener("click", () => this.togglePlayPause());

    const nextBtn = createElement("button", { class: "control-btn", "aria-label": "Próxima" }, "⏭");
    nextBtn.addEventListener("click", () => this.app.sendSpotifyNext());

    controls.append(prevBtn, this.playPauseBtn, nextBtn);
    container.appendChild(controls);

    // Progress bar seek
    this.progressBar.onSeek = (pos) => this.app.sendSpotifySeek(pos);

    this.element = container;
    return container;
  }

  updateState(state: Partial<SpotifyState>) {
    this.state = { ...this.state, ...state };
    this.renderState();
  }

  updateTrack(track: Track) {
    this.state.track = track;
    this.renderState();
  }

  private renderState() {
    // Play/Pause button
    this.playPauseBtn.textContent = this.state.playing ? "⏸" : "▶";
    this.playPauseBtn.setAttribute("aria-label", this.state.playing ? "Pausar" : "Reproduzir");

    // Track info
    if (this.state.track) {
      this.titleEl.textContent = this.state.track.name;
      this.artistEl.textContent = `${this.state.track.artist} • ${this.state.track.album}`;
      this.albumArt.setSrc(this.state.track.artUrl);
    } else {
      this.titleEl.textContent = "Nenhuma música";
      this.artistEl.textContent = "Aguardando...";
      this.albumArt.setSrc("");
    }

    // Progress
    this.progressBar.setProgress(this.state.position, this.state.duration);
  }

  private togglePlayPause() {
    if (this.state.playing) {
      this.app.sendSpotifyPause();
    } else {
      this.app.sendSpotifyPlay();
    }
  }
}