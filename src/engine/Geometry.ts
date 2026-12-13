import type { CanvasObject, ConnectorObject } from '../types/canvas';

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function getObjectCenter(obj: CanvasObject): Point {
  if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
    return {
      x: obj.x + obj.dx / 2,
      y: obj.y + obj.dy / 2,
    };
  }
  return {
    x: obj.x + obj.width / 2,
    y: obj.y + obj.height / 2,
  };
}

export function rotatePoint(point: Point, center: Point, angleRad: number): Point {
  if (angleRad === 0) return point;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function getConnectorWorldEndpoints(obj: ConnectorObject): { start: Point; end: Point } {
  const start = { x: obj.x, y: obj.y };
  const end = { x: obj.x + obj.dx, y: obj.y + obj.dy };
  if (!obj.rotation) return { start, end };
  const center = { x: obj.x + obj.dx / 2, y: obj.y + obj.dy / 2 };
  return {
    start: rotatePoint(start, center, obj.rotation),
    end: rotatePoint(end, center, obj.rotation),
  };
}

export function getObjectAABB(obj: CanvasObject): Bounds {
  if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
    const { start, end } = getConnectorWorldEndpoints(obj);
    const pad = Math.max(8, obj.strokeWidth + obj.arrowSize);
    const minX = Math.min(start.x, end.x) - pad;
    const minY = Math.min(start.y, end.y) - pad;
    const maxX = Math.max(start.x, end.x) + pad;
    const maxY = Math.max(start.y, end.y) + pad;
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  const center = getObjectCenter(obj);
  if (!obj.rotation) {
    const minX = Math.min(obj.x, obj.x + obj.width);
    const minY = Math.min(obj.y, obj.y + obj.height);
    const maxX = Math.max(obj.x, obj.x + obj.width);
    const maxY = Math.max(obj.y, obj.y + obj.height);
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  const corners: Point[] = [
    { x: obj.x, y: obj.y },
    { x: obj.x + obj.width, y: obj.y },
    { x: obj.x + obj.width, y: obj.y + obj.height },
    { x: obj.x, y: obj.y + obj.height },
  ].map((p) => rotatePoint(p, center, obj.rotation));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function getCombinedBounds(objects: CanvasObject[]): Bounds | null {
  if (objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of objects) {
    const b = getObjectAABB(obj);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number) {
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);
  return { x, y, width, height };
}
