/** Central PWA - Progress Bar Component */

import { createElement } from "../utils/dom";

export interface ProgressBar {
  render(): HTMLElement;
  setProgress(position: number, duration: number): void;
  setTimeElements(currentEl: HTMLElement, totalEl: HTMLElement): void;
  onSeek: (position: number) => void;
}

export function createProgressBar(): ProgressBar {
  let currentEl: HTMLElement | null = null;
  let totalEl: HTMLElement | null = null;
  let onSeekCallback: (position: number) => void = () => {};

  const fill = createElement("div", { class: "progress-fill" });
  const bar = createElement("div", { class: "progress-bar" });
  bar.appendChild(fill);

  // Click/drag to seek
  let isDragging = false;

  const updateFill = (position: number) => {
    const clamped = Math.max(0, Math.min(1, position));
    fill.style.width = `${clamped * 100}%`;
  };

  const handlePointerDown = (e: PointerEvent) => {
    isDragging = true;
    bar.setPointerCapture(e.pointerId);
    seekFromEvent(e);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    seekFromEvent(e);
  };

  const handlePointerUp = () => {
    isDragging = false;
  };

  const seekFromEvent = (e: PointerEvent) => {
    const rect = bar.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    updateFill(pos);
    onSeekCallback(pos);
  };

  bar.addEventListener("pointerdown", handlePointerDown);
  bar.addEventListener("pointermove", handlePointerMove);
  bar.addEventListener("pointerup", handlePointerUp);
  bar.addEventListener("pointerleave", handlePointerUp);
  bar.addEventListener("pointercancel", handlePointerUp);

  const formatTime = (ms: number): string => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return {
    render: () => bar,

    setProgress(position: number, duration: number) {
      updateFill(position);
      if (currentEl && totalEl && duration > 0) {
        currentEl.textContent = formatTime(position * duration);
        totalEl.textContent = formatTime(duration);
      }
    },

    setTimeElements(current: HTMLElement, total: HTMLElement) {
      currentEl = current;
      totalEl = total;
    },

    get onSeek() {
      return onSeekCallback;
    },
    set onSeek(cb: (position: number) => void) {
      onSeekCallback = cb;
    },
  };
}