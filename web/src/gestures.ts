/** Central PWA - Touch Gesture Handler */

export interface GestureConfig {
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
  threshold?: number; // Minimum distance in px
  velocityThreshold?: number; // Minimum velocity in px/ms
}

export class GestureHandler {
  private config: Required<GestureConfig>;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private isTracking = false;
  private target: HTMLElement | null = null;
  private boundStart: (e: TouchEvent) => void;
  private boundMove: (e: TouchEvent) => void;
  private boundEnd: (e: TouchEvent) => void;

  constructor(config: GestureConfig) {
    this.config = {
      threshold: 50,
      velocityThreshold: 0.3,
      onSwipeUp: () => {},
      onSwipeDown: () => {},
      ...config,
    };

    this.boundStart = this.onTouchStart.bind(this);
    this.boundMove = this.onTouchMove.bind(this);
    this.boundEnd = this.onTouchEnd.bind(this);
  }

  attach(element: HTMLElement) {
    this.target = element;
    element.addEventListener("touchstart", this.boundStart, { passive: true });
    element.addEventListener("touchmove", this.boundMove, { passive: false });
    element.addEventListener("touchend", this.boundEnd, { passive: true });
    element.addEventListener("touchcancel", this.boundEnd, { passive: true });
  }

  detach() {
    if (this.target) {
      this.target.removeEventListener("touchstart", this.boundStart);
      this.target.removeEventListener("touchmove", this.boundMove);
      this.target.removeEventListener("touchend", this.boundEnd);
      this.target.removeEventListener("touchcancel", this.boundEnd);
      this.target = null;
    }
  }

  private onTouchStart(e: TouchEvent) {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    this.startX = touch.clientX;
    this.startY = touch.clientY;
    this.startTime = performance.now();
    this.isTracking = true;
  }

  private onTouchMove(e: TouchEvent) {
    if (!this.isTracking || e.touches.length !== 1) return;

    // Prevent scrolling while tracking swipe
    const touch = e.touches[0];
    const deltaX = touch.clientX - this.startX;
    const deltaY = touch.clientY - this.startY;

    // If horizontal movement is dominant, prevent scroll
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
      e.preventDefault();
    }
  }

  private onTouchEnd(e: TouchEvent) {
    if (!this.isTracking) return;
    this.isTracking = false;

    const endTime = performance.now();
    const duration = endTime - this.startTime;

    // Get final position from changedTouches
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - this.startX;
    const deltaY = touch.clientY - this.startY;
    const velocityX = Math.abs(deltaX) / duration;
    const velocityY = Math.abs(deltaY) / duration;

    // Check if it's a swipe (fast enough and far enough)
    const isHorizontal = Math.abs(deltaX) > Math.abs(deltaY);
    const isFast = isHorizontal ? velocityX > this.config.velocityThreshold : velocityY > this.config.velocityThreshold;
    const isFar = isHorizontal
      ? Math.abs(deltaX) > this.config.threshold
      : Math.abs(deltaY) > this.config.threshold;

    if (isFar && isFast) {
      if (isHorizontal) {
        if (deltaX > 0) {
          this.config.onSwipeRight();
        } else {
          this.config.onSwipeLeft();
        }
      } else {
        if (deltaY > 0) {
          this.config.onSwipeDown!();
        } else {
          this.config.onSwipeUp!();
        }
      }
    }
  }
}