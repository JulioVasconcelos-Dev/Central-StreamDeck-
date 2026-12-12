/** Tests for Progress Bar Component */

import { createProgressBar } from "./progress";

describe("ProgressBar", () => {
  let bar: ReturnType<typeof createProgressBar>;
  let currentEl: HTMLElement;
  let totalEl: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = "";
    bar = createProgressBar();
    currentEl = document.createElement("span");
    totalEl = document.createElement("span");
    bar.setTimeElements(currentEl, totalEl);
    document.body.appendChild(bar.render());
  });

  it("renders progress bar element", () => {
    const el = bar.render();
    expect(el.classList.contains("progress-bar")).toBe(true);
    expect(el.querySelector(".progress-fill")).not.toBeNull();
  });

  it("sets progress and updates fill width", () => {
    bar.setProgress(0.5, 100000);
    const fill = document.querySelector(".progress-fill") as HTMLElement;
    expect(fill.style.width).toBe("50%");
  });

  it("clamps progress to 0-1", () => {
    bar.setProgress(-0.5, 100000);
    expect((document.querySelector(".progress-fill") as HTMLElement).style.width).toBe("0%");

    bar.setProgress(1.5, 100000);
    expect((document.querySelector(".progress-fill") as HTMLElement).style.width).toBe("100%");
  });

  it("formats time correctly", () => {
    bar.setProgress(0.5, 125000); // 2:05 total, 1:02.5 current
    expect(currentEl.textContent).toBe("1:02");
    expect(totalEl.textContent).toBe("2:05");
  });

  it("handles zero duration", () => {
    bar.setProgress(0.5, 0);
    expect(currentEl.textContent).toBe("0:00");
    expect(totalEl.textContent).toBe("0:00");
  });

  it("calls onSeek callback on click", () => {
    const onSeek = jest.fn();
    bar.onSeek = onSeek;

    const barEl = bar.render() as HTMLElement;
    const rect = { left: 0, width: 200 };
    jest.spyOn(barEl, "getBoundingClientRect").mockReturnValue(rect as DOMRect);

    // Simulate click at 25%
    const event = new PointerEvent("pointerdown", { clientX: 50 });
    barEl.dispatchEvent(event);

    expect(onSeek).toHaveBeenCalledWith(0.25);
  });

  it("calls onSeek on drag", () => {
    const onSeek = jest.fn();
    bar.onSeek = onSeek;

    const barEl = bar.render() as HTMLElement;
    const rect = { left: 100, width: 200 };
    jest.spyOn(barEl, "getBoundingClientRect").mockReturnValue(rect as DOMRect);

    // pointerdown
    barEl.dispatchEvent(new PointerEvent("pointerdown", { clientX: 150, pointerId: 1 }));
    // pointermove
    barEl.dispatchEvent(new PointerEvent("pointermove", { clientX: 250, pointerId: 1 }));

    expect(onSeek).toHaveBeenCalledWith(0.75);
  });

  it("stops seeking on pointerup", () => {
    const onSeek = jest.fn();
    bar.onSeek = onSeek;

    const barEl = bar.render() as HTMLElement;
    const rect = { left: 0, width: 200 };
    jest.spyOn(barEl, "getBoundingClientRect").mockReturnValue(rect as DOMRect);

    barEl.dispatchEvent(new PointerEvent("pointerdown", { clientX: 50, pointerId: 1 }));
    barEl.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    barEl.dispatchEvent(new PointerEvent("pointermove", { clientX: 150, pointerId: 1 }));

    // Should not call onSeek after pointerup
    expect(onSeek).toHaveBeenCalledTimes(1);
  });
});