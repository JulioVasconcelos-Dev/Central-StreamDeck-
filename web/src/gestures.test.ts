/** Tests for Gesture Handler */

import { GestureHandler } from "./gestures";

function createTouchEvent(type: string, touches: { clientX: number; clientY: number }[]): TouchEvent {
  const touchList = {
    length: touches.length,
    item: (i: number) => touches[i],
    [Symbol.iterator]() {
      let i = 0;
      return {
        next: () => (i < touches.length ? { value: touches[i++], done: false } : { done: true }),
      };
    },
  } as unknown as TouchList;

  return new TouchEvent(type, {
    touches: touchList,
    targetTouches: touchList,
    changedTouches: touchList,
    bubbles: true,
    cancelable: true,
  }) as TouchEvent;
}

describe("GestureHandler", () => {
  let element: HTMLElement;
  let handler: GestureHandler;
  let callbacks: Record<string, jest.Mock>;

  beforeEach(() => {
    document.body.innerHTML = `<div id="test" style="width:400px;height:600px;"></div>`;
    element = document.getElementById("test")!;

    callbacks = {
      onSwipeLeft: jest.fn(),
      onSwipeRight: jest.fn(),
      onSwipeUp: jest.fn(),
      onSwipeDown: jest.fn(),
    };

    handler = new GestureHandler({
      threshold: 50,
      velocityThreshold: 0.3,
      ...callbacks,
    });
    handler.attach(element);
  });

  afterEach(() => {
    handler.detach();
  });

  it("detects swipe left", () => {
    const start = { clientX: 300, clientY: 300 };
    const end = { clientX: 200, clientY: 305 }; // 100px left, 5px down

    // Simulate fast swipe (~200ms)
    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 200);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchmove", [{ clientX: 250, clientY: 302 }]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeLeft).toHaveBeenCalledTimes(1);
    expect(callbacks.onSwipeRight).not.toHaveBeenCalled();
  });

  it("detects swipe right", () => {
    const start = { clientX: 100, clientY: 300 };
    const end = { clientX: 200, clientY: 302 };

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 150);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeRight).toHaveBeenCalledTimes(1);
  });

  it("detects swipe up", () => {
    const start = { clientX: 200, clientY: 400 };
    const end = { clientX: 202, clientY: 300 }; // 100px up

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 180);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeUp).toHaveBeenCalledTimes(1);
  });

  it("detects swipe down", () => {
    const start = { clientX: 200, clientY: 200 };
    const end = { clientX: 203, clientY: 300 }; // 100px down

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 160);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeDown).toHaveBeenCalledTimes(1);
  });

  it("ignores slow drag (below velocity threshold)", () => {
    const start = { clientX: 300, clientY: 300 };
    const end = { clientX: 200, clientY: 300 }; // 100px but slow

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 1000); // 1 second = too slow

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeLeft).not.toHaveBeenCalled();
  });

  it("ignores short drag (below distance threshold)", () => {
    const start = { clientX: 300, clientY: 300 };
    const end = { clientX: 280, clientY: 300 }; // Only 20px

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 100);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeLeft).not.toHaveBeenCalled();
  });

  it("ignores vertical drag when checking horizontal", () => {
    const start = { clientX: 200, clientY: 400 };
    const end = { clientX: 205, clientY: 200 }; // Mostly vertical

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 150);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeLeft).not.toHaveBeenCalled();
    expect(callbacks.onSwipeRight).not.toHaveBeenCalled();
    expect(callbacks.onSwipeUp).toHaveBeenCalledTimes(1);
  });

  it("prevents scroll on horizontal swipe", () => {
    const start = { clientX: 300, clientY: 300 };
    const move = { clientX: 250, clientY: 300 };
    const end = { clientX: 200, clientY: 300 };

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 200);

    const moveEvent = createTouchEvent("touchmove", [move]);
    const preventDefault = jest.spyOn(moveEvent, "preventDefault");

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(moveEvent);
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(preventDefault).toHaveBeenCalled();
  });

  it("handles touchcancel", () => {
    const start = { clientX: 300, clientY: 300 };
    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchcancel", [start]));
    // Should not throw
  });

  it("detaches cleanly", () => {
    handler.detach();
    const start = { clientX: 300, clientY: 300 };
    const end = { clientX: 200, clientY: 300 };

    const startTime = performance.now();
    jest.spyOn(performance, "now")
      .mockReturnValueOnce(startTime)
      .mockReturnValueOnce(startTime + 150);

    element.dispatchEvent(createTouchEvent("touchstart", [start]));
    element.dispatchEvent(createTouchEvent("touchend", [end]));

    expect(callbacks.onSwipeLeft).not.toHaveBeenCalled();
  });
});