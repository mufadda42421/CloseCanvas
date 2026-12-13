import type { CanvasObject, ConnectorObject } from '../types/canvas';
import {
  boundsIntersect,
  distanceToSegment,
  getCombinedBounds,
  getConnectorWorldEndpoints,
  getObjectAABB,
  getObjectCenter,
  rotatePoint,
  type Bounds,
  type Point,
} from './Geometry';

export type HandleType =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate'
  | 'line-start'
  | 'line-end';

export interface HandleHit {
  handle: HandleType;
  cursor: string;
}

export class SpatialIndex {
  private cellSize: number;
  private cells = new Map<string, Set<string>>();
  private objBounds = new Map<string, Bounds>();

  constructor(cellSize = 256) {
    this.cellSize = cellSize;
  }

  public rebuild(objects: CanvasObject[]): void {
    this.cells.clear();
    this.objBounds.clear();
    for (const obj of objects) {
      this.insert(obj);
    }
  }

  public insert(obj: CanvasObject): void {
    const bounds = getObjectAABB(obj);
    this.objBounds.set(obj.id, bounds);
    const minCX = Math.floor(bounds.minX / this.cellSize);
    const maxCX = Math.floor(bounds.maxX / this.cellSize);
    const minCY = Math.floor(bounds.minY / this.cellSize);
    const maxCY = Math.floor(bounds.maxY / this.cellSize);

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cy = minCY; cy <= maxCY; cy++) {
        const key = `${cx}:${cy}`;
        let set = this.cells.get(key);
        if (!set) {
          set = new Set();
          this.cells.set(key, set);
        }
        set.add(obj.id);
      }
    }
  }

  public queryPoint(point: Point, tolerance = 8): Set<string> {
    return this.queryBounds({
      minX: point.x - tolerance,
      minY: point.y - tolerance,
      maxX: point.x + tolerance,
      maxY: point.y + tolerance,
      width: tolerance * 2,
      height: tolerance * 2,
    });
  }

  public queryBounds(bounds: Bounds): Set<string> {
    const result = new Set<string>();
    const minCX = Math.floor(bounds.minX / this.cellSize);
    const maxCX = Math.floor(bounds.maxX / this.cellSize);
    const minCY = Math.floor(bounds.minY / this.cellSize);
    const maxCY = Math.floor(bounds.maxY / this.cellSize);

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cy = minCY; cy <= maxCY; cy++) {
        const set = this.cells.get(`${cx}:${cy}`);
        if (!set) continue;
        for (const id of set) {
          const objB = this.objBounds.get(id);
          if (objB && boundsIntersect(bounds, objB)) {
            result.add(id);
          }
        }
      }
    }
    return result;
  }
}

export function hitTestObject(obj: CanvasObject, worldPoint: Point, tolerance = 8): boolean {
  if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
    const { start, end } = getConnectorWorldEndpoints(obj);
    const threshold = Math.max(tolerance, obj.strokeWidth / 2 + 6);
    return distanceToSegment(worldPoint, start, end) <= threshold;
  }

  const center = getObjectCenter(obj);
  const local = obj.rotation ? rotatePoint(worldPoint, center, -obj.rotation) : worldPoint;
  const x = obj.x;
  const y = obj.y;
  const w = obj.width;
  const h = obj.height;

  if (obj.type === 'ellipse' || obj.type === 'circle') {
    const rx = Math.max(1, w / 2) + tolerance;
    const ry = Math.max(1, h / 2) + tolerance;
    const dx = local.x - (x + w / 2);
    const dy = local.y - (y + h / 2);
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
  }

  if (obj.type === 'diamond') {
    const rx = Math.max(1, w / 2) + tolerance;
    const ry = Math.max(1, h / 2) + tolerance;
    const dx = Math.abs(local.x - (x + w / 2));
    const dy = Math.abs(local.y - (y + h / 2));
    return dx / rx + dy / ry <= 1;
  }

  if (obj.type === 'pencil') {
    if (
      local.x < x - tolerance ||
      local.x > x + w + tolerance ||
      local.y < y - tolerance ||
      local.y > y + h + tolerance
    ) {
      return false;
    }
    const pts = obj.points;
    if (pts.length === 0) return false;
    const relPoint = { x: local.x - x, y: local.y - y };
    const threshold = Math.max(tolerance, obj.strokeWidth / 2 + 5);
    if (pts.length === 1) {
      return Math.hypot(relPoint.x - pts[0].x, relPoint.y - pts[0].y) <= threshold;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      if (distanceToSegment(relPoint, pts[i], pts[i + 1]) <= threshold) {
        return true;
      }
    }
    return false;
  }

  // rectangle, rounded-rectangle, text, sticky-note, image
  return (
    local.x >= x - tolerance &&
    local.x <= x + w + tolerance &&
    local.y >= y - tolerance &&
    local.y <= y + h + tolerance
  );
}

export function hitTestTopObject(
  objects: CanvasObject[],
  worldPoint: Point,
  spatialIndex?: SpatialIndex,
  tolerance = 8,
): CanvasObject | null {
  const candidates = spatialIndex
    ? objects.filter((o) => spatialIndex.queryPoint(worldPoint, tolerance).has(o.id))
    : objects;

  const sorted = [...candidates].sort((a, b) => b.zIndex - a.zIndex);
  for (const obj of sorted) {
    if (hitTestObject(obj, worldPoint, tolerance)) {
      return obj;
    }
  }
  return null;
}

export function getSelectionHandlePositions(
  selectedObjects: CanvasObject[],
  zoom: number,
): Array<{ handle: HandleType; x: number; y: number; cursor: string }> {
  if (selectedObjects.length === 0) return [];

  if (selectedObjects.length === 1) {
    const obj = selectedObjects[0];
    if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
      const { start, end } = getConnectorWorldEndpoints(obj as ConnectorObject);
      return [
        { handle: 'line-start', x: start.x, y: start.y, cursor: 'grab' },
        { handle: 'line-end', x: end.x, y: end.y, cursor: 'grab' },
      ];
    }

    const center = getObjectCenter(obj);
    const rotOffset = 28 / zoom;
    const rawHandles: Array<{ handle: HandleType; x: number; y: number; cursor: string }> = [
      { handle: 'nw', x: obj.x, y: obj.y, cursor: 'nwse-resize' },
      { handle: 'n', x: obj.x + obj.width / 2, y: obj.y, cursor: 'ns-resize' },
      { handle: 'ne', x: obj.x + obj.width, y: obj.y, cursor: 'nesw-resize' },
      { handle: 'e', x: obj.x + obj.width, y: obj.y + obj.height / 2, cursor: 'ew-resize' },
      { handle: 'se', x: obj.x + obj.width, y: obj.y + obj.height, cursor: 'nwse-resize' },
      { handle: 's', x: obj.x + obj.width / 2, y: obj.y + obj.height, cursor: 'ns-resize' },
      { handle: 'sw', x: obj.x, y: obj.y + obj.height, cursor: 'nesw-resize' },
      { handle: 'w', x: obj.x, y: obj.y + obj.height / 2, cursor: 'ew-resize' },
      { handle: 'rotate', x: obj.x + obj.width / 2, y: obj.y - rotOffset, cursor: 'grab' },
    ];

    if (!obj.rotation) return rawHandles;
    return rawHandles.map((h) => {
      const p = rotatePoint({ x: h.x, y: h.y }, center, obj.rotation);
      return { ...h, x: p.x, y: p.y };
    });
  }

  const bounds = getCombinedBounds(selectedObjects);
  if (!bounds) return [];
  return [
    { handle: 'nw', x: bounds.minX, y: bounds.minY, cursor: 'nwse-resize' },
    { handle: 'n', x: bounds.minX + bounds.width / 2, y: bounds.minY, cursor: 'ns-resize' },
    { handle: 'ne', x: bounds.maxX, y: bounds.minY, cursor: 'nesw-resize' },
    { handle: 'e', x: bounds.maxX, y: bounds.minY + bounds.height / 2, cursor: 'ew-resize' },
    { handle: 'se', x: bounds.maxX, y: bounds.maxY, cursor: 'nwse-resize' },
    { handle: 's', x: bounds.minX + bounds.width / 2, y: bounds.maxY, cursor: 'ns-resize' },
    { handle: 'sw', x: bounds.minX, y: bounds.maxY, cursor: 'nesw-resize' },
    { handle: 'w', x: bounds.minX, y: bounds.minY + bounds.height / 2, cursor: 'ew-resize' },
  ];
}

export function hitTestSelectionHandles(
  selectedObjects: CanvasObject[],
  worldPoint: Point,
  zoom: number,
): HandleHit | null {
  const handles = getSelectionHandlePositions(selectedObjects, zoom);
  const hitRadius = 9 / zoom;
  for (const h of handles) {
    if (Math.hypot(worldPoint.x - h.x, worldPoint.y - h.y) <= hitRadius) {
      return { handle: h.handle, cursor: h.cursor };
    }
  }
  return null;
}
