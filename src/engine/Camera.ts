import type { ViewportState } from '../types/canvas';
import type { Bounds, Point } from './Geometry';

export class Camera {
  public x: number;
  public y: number;
  public zoom: number;

  public readonly minZoom = 0.08;
  public readonly maxZoom = 8;

  constructor(initial?: ViewportState) {
    this.x = initial?.x ?? 0;
    this.y = initial?.y ?? 0;
    this.zoom = initial?.zoom ?? 1;
  }

  public getState(): ViewportState {
    return { x: this.x, y: this.y, zoom: this.zoom };
  }

  public setState(state: ViewportState): void {
    this.x = state.x;
    this.y = state.y;
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, state.zoom));
  }

  public screenToWorld(screenX: number, screenY: number): Point {
    return {
      x: (screenX - this.x) / this.zoom,
      y: (screenY - this.y) / this.zoom,
    };
  }

  public worldToScreen(worldX: number, worldY: number): Point {
    return {
      x: worldX * this.zoom + this.x,
      y: worldY * this.zoom + this.y,
    };
  }

  public pan(deltaScreenX: number, deltaScreenY: number): void {
    this.x += deltaScreenX;
    this.y += deltaScreenY;
  }

  public zoomAt(nextZoom: number, screenX: number, screenY: number): void {
    const clampedZoom = Math.max(this.minZoom, Math.min(this.maxZoom, nextZoom));
    const worldBefore = this.screenToWorld(screenX, screenY);
    this.zoom = clampedZoom;
    this.x = screenX - worldBefore.x * this.zoom;
    this.y = screenY - worldBefore.y * this.zoom;
  }

  public zoomByFactor(factor: number, screenX: number, screenY: number): void {
    this.zoomAt(this.zoom * factor, screenX, screenY);
  }

  public zoomToBounds(bounds: Bounds, viewportWidth: number, viewportHeight: number, padding = 72): void {
    const safeW = Math.max(100, viewportWidth - padding * 2);
    const safeH = Math.max(100, viewportHeight - padding * 2);
    const contentW = Math.max(1, bounds.width);
    const contentH = Math.max(1, bounds.height);

    const scale = Math.min(safeW / contentW, safeH / contentH, 2.0);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, scale));

    const centerX = bounds.minX + bounds.width / 2;
    const centerY = bounds.minY + bounds.height / 2;
    this.x = viewportWidth / 2 - centerX * this.zoom;
    this.y = viewportHeight / 2 - centerY * this.zoom;
  }

  public reset(viewportWidth: number, viewportHeight: number): void {
    this.zoom = 1;
    this.x = viewportWidth / 2;
    this.y = viewportHeight / 2;
  }
}
