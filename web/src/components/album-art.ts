/** Central PWA - Album Art Component */

import { createElement } from "../utils/dom";

export class AlbumArt {
  private img: HTMLImageElement;
  private placeholder: HTMLElement;
  private currentSrc = "";

  constructor() {
    this.img = createElement("img", {
      class: "album-art loading",
      alt: "Album art",
    }) as HTMLImageElement;

    this.placeholder = createElement("div", { class: "album-art loading" }, "🎵");

    // Handle load/error
    this.img.onload = () => {
      this.img.classList.remove("loading");
      this.placeholder.style.display = "none";
      this.img.style.display = "block";
    };

    this.img.onerror = () => {
      this.img.style.display = "none";
      this.placeholder.style.display = "flex";
    };
  }

  render(): HTMLElement {
    const wrapper = createElement("div", { style: "position:relative;width:200px;height:200px;" });
    wrapper.append(this.placeholder, this.img);
    return wrapper;
  }

  setSrc(src: string) {
    if (src === this.currentSrc) return;
    this.currentSrc = src;

    if (!src) {
      this.img.style.display = "none";
      this.placeholder.style.display = "flex";
      return;
    }

    this.img.classList.add("loading");
    this.placeholder.style.display = "flex";
    this.img.style.display = "none";
    this.img.src = src;
  }
}