import type { CanvasObject, ConnectorObject, PencilObject } from '../../types/canvas';
import {
  boundsIntersect,
  getCombinedBounds,
  getConnectorWorldEndpoints,
  getObjectAABB,
  getObjectCenter,
  normalizeRect,
  rotatePoint,
  type Bounds,
  type Point,
} from '../Geometry';
import { hitTestSelectionHandles, hitTestTopObject, type HandleType } from '../HitTesting';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

type SelectMode = 'idle' | 'marquee' | 'dragging' | 'resizing' | 'rotating' | 'line-endpoint';

export class SelectTool implements BaseTool {
  public readonly name = 'select' as const;

  private mode: SelectMode = 'idle';
  private startWorld: Point = { x: 0, y: 0 };
  private snapshots = new Map<string, CanvasObject>();
  private activeHandle: HandleType | null = null;
  private startBounds: Bounds | null = null;
  private startAngle = 0;
  private startObjRotation = 0;
  private hasMoved = false;

  public getCursor(): string {
    return 'default';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    const objects = ctx.getObjects();
    const worldPt = { x: e.worldX, y: e.worldY };
    this.startWorld = worldPt;
    this.hasMoved = false;
    this.snapshots.clear();

    // 1. Check handles of currently selected objects first
    if (!ctx.isReadOnly()) {
      const selectedObjects = ctx.selection.getSelectedObjects(objects);
      const anyUnlocked = selectedObjects.some((o) => !o.locked);
      if (selectedObjects.length > 0 && anyUnlocked) {
        const handleHit = hitTestSelectionHandles(selectedObjects, worldPt, ctx.camera.zoom);
        if (handleHit) {
          this.activeHandle = handleHit.handle;
          for (const obj of selectedObjects) {
            if (!obj.locked) {
              this.snapshots.set(obj.id, JSON.parse(JSON.stringify(obj)) as CanvasObject);
            }
          }

          if (handleHit.handle === 'rotate' && selectedObjects.length === 1) {
            const obj = selectedObjects[0];
            const center = getObjectCenter(obj);
            this.mode = 'rotating';
            this.startAngle = Math.atan2(worldPt.y - center.y, worldPt.x - center.x);
            this.startObjRotation = obj.rotation;
            ctx.setCursor('grabbing');
            return;
          }

          if (handleHit.handle === 'line-start' || handleHit.handle === 'line-end') {
            this.mode = 'line-endpoint';
            ctx.setCursor('grabbing');
            return;
          }

          this.mode = 'resizing';
          if (selectedObjects.length === 1) {
            const obj = selectedObjects[0];
            this.startBounds = {
              minX: obj.x,
              minY: obj.y,
              maxX: obj.x + obj.width,
              maxY: obj.y + obj.height,
              width: obj.width,
              height: obj.height,
            };
          } else {
            this.startBounds = getCombinedBounds(selectedObjects);
          }
          ctx.setCursor(handleHit.cursor);
          return;
        }
      }
    }

    // 2. Check object hit
    const hit = hitTestTopObject(objects, worldPt, ctx.spatialIndex, 8 / ctx.camera.zoom);
    if (hit) {
      if (e.shiftKey) {
        ctx.selection.toggle(hit.id, objects);
      } else if (!ctx.selection.has(hit.id)) {
        ctx.selection.set([hit.id], objects);
      }
      ctx.notifySelectionChanged();

      if (!ctx.isReadOnly()) {
        const selectedObjects = ctx.selection.getSelectedObjects(objects).filter((o) => !o.locked);
        if (selectedObjects.length > 0) {
          this.mode = 'dragging';
          for (const obj of selectedObjects) {
            this.snapshots.set(obj.id, JSON.parse(JSON.stringify(obj)) as CanvasObject);
          }
          ctx.setCursor('move');
        }
      }
      ctx.requestRender();
      return;
    }

    // 3. Empty space -> marquee select
    if (!e.shiftKey) {
      ctx.selection.clear();
      ctx.notifySelectionChanged();
    }
    this.mode = 'marquee';
    ctx.setMarqueeBounds({
      minX: worldPt.x,
      minY: worldPt.y,
      maxX: worldPt.x,
      maxY: worldPt.y,
      width: 0,
      height: 0,
    });
    ctx.requestRender();
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    const worldPt = { x: e.worldX, y: e.worldY };
    const objects = ctx.getObjects();

    if (this.mode === 'idle') {
      const selectedObjects = ctx.selection.getSelectedObjects(objects);
      if (selectedObjects.length > 0 && !ctx.isReadOnly()) {
        const handleHit = hitTestSelectionHandles(selectedObjects, worldPt, ctx.camera.zoom);
        if (handleHit) {
          ctx.setCursor(handleHit.cursor);
          ctx.setHoveredId(null);
          return;
        }
      }
      const hit = hitTestTopObject(objects, worldPt, ctx.spatialIndex, 8 / ctx.camera.zoom);
      ctx.setHoveredId(hit ? hit.id : null);
      ctx.setCursor(hit ? 'move' : 'default');
      return;
    }

    const dx = worldPt.x - this.startWorld.x;
    const dy = worldPt.y - this.startWorld.y;
    if (Math.hypot(dx, dy) > 1.5 / ctx.camera.zoom) {
      this.hasMoved = true;
    }

    if (this.mode === 'marquee') {
      const rect = normalizeRect(this.startWorld.x, this.startWorld.y, worldPt.x, worldPt.y);
      const bounds: Bounds = {
        minX: rect.x,
        minY: rect.y,
        maxX: rect.x + rect.width,
        maxY: rect.y + rect.height,
        width: rect.width,
        height: rect.height,
      };
      ctx.setMarqueeBounds(bounds);
      const hitIds: string[] = [];
      for (const obj of objects) {
        if (boundsIntersect(bounds, getObjectAABB(obj))) {
          hitIds.push(obj.id);
        }
      }
      ctx.selection.set(hitIds, objects);
      ctx.notifySelectionChanged();
      ctx.requestRender();
      return;
    }

    if (this.mode === 'dragging') {
      const updated: CanvasObject[] = [];
      for (const snap of this.snapshots.values()) {
        updated.push({
          ...snap,
          x: snap.x + dx,
          y: snap.y + dy,
          updatedAt: Date.now(),
        });
      }
      ctx.applyLiveUpdate(updated);
      return;
    }

    if (this.mode === 'rotating') {
      const snap = this.snapshots.values().next().value as CanvasObject | undefined;
      if (!snap) return;
      const center = getObjectCenter(snap);
      const currentAngle = Math.atan2(worldPt.y - center.y, worldPt.x - center.x);
      let nextRot = this.startObjRotation + (currentAngle - this.startAngle);
      if (e.shiftKey) {
        const snapStep = Math.PI / 12; // 15 deg
        nextRot = Math.round(nextRot / snapStep) * snapStep;
      }
      ctx.applyLiveUpdate([{ ...snap, rotation: nextRot, updatedAt: Date.now() }]);
      return;
    }

    if (this.mode === 'line-endpoint') {
      const snap = this.snapshots.values().next().value as ConnectorObject | undefined;
      if (!snap) return;
      const { start, end } = getConnectorWorldEndpoints(snap);
      let nextStart = start;
      let nextEnd = end;
      if (this.activeHandle === 'line-start') {
        nextStart = worldPt;
      } else {
        nextEnd = worldPt;
      }
      if (e.shiftKey) {
        const anchor = this.activeHandle === 'line-start' ? nextEnd : nextStart;
        const moving = this.activeHandle === 'line-start' ? nextStart : nextEnd;
        const angle = Math.atan2(moving.y - anchor.y, moving.x - anchor.x);
        const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(moving.x - anchor.x, moving.y - anchor.y);
        const snappedPt = {
          x: anchor.x + Math.cos(snappedAngle) * len,
          y: anchor.y + Math.sin(snappedAngle) * len,
        };
        if (this.activeHandle === 'line-start') nextStart = snappedPt;
        else nextEnd = snappedPt;
      }
      const nextDx = nextEnd.x - nextStart.x;
      const nextDy = nextEnd.y - nextStart.y;
      ctx.applyLiveUpdate([
        {
          ...snap,
          x: nextStart.x,
          y: nextStart.y,
          dx: nextDx,
          dy: nextDy,
          width: Math.abs(nextDx),
          height: Math.abs(nextDy),
          rotation: 0,
          updatedAt: Date.now(),
        },
      ]);
      return;
    }

    if (this.mode === 'resizing' && this.startBounds && this.activeHandle) {
      this.performResize(worldPt, e.shiftKey, ctx);
    }
  }

  private performResize(worldPt: Point, keepAspect: boolean, ctx: ToolContext): void {
    if (!this.startBounds || !this.activeHandle) return;
    const sb = this.startBounds;

    // For single rotated object, transform pointer delta into local unrotated frame
    let targetPt = worldPt;
    if (this.snapshots.size === 1) {
      const snap = this.snapshots.values().next().value as CanvasObject;
      if (snap.rotation) {
        const center = getObjectCenter(snap);
        targetPt = rotatePoint(worldPt, center, -snap.rotation);
      }
    }

    let minX = sb.minX;
    let minY = sb.minY;
    let maxX = sb.maxX;
    let maxY = sb.maxY;

    const h = this.activeHandle;
    if (h.includes('w')) minX = Math.min(sb.maxX - 8, targetPt.x);
    if (h.includes('e')) maxX = Math.max(sb.minX + 8, targetPt.x);
    if (h.includes('n')) minY = Math.min(sb.maxY - 8, targetPt.y);
    if (h.includes('s')) maxY = Math.max(sb.minY + 8, targetPt.y);

    if (keepAspect && sb.width > 0 && sb.height > 0) {
      const aspect = sb.width / sb.height;
      const nextW = maxX - minX;
      const nextH = maxY - minY;
      if (h === 'n' || h === 's') {
        const w = nextH * aspect;
        const cx = (minX + maxX) / 2;
        minX = cx - w / 2;
        maxX = cx + w / 2;
      } else if (h === 'e' || h === 'w') {
        const hh = nextW / aspect;
        const cy = (minY + maxY) / 2;
        minY = cy - hh / 2;
        maxY = cy + hh / 2;
      } else {
        if (nextW / nextH > aspect) {
          const adjW = nextH * aspect;
          if (h.includes('w')) minX = maxX - adjW;
          else maxX = minX + adjW;
        } else {
          const adjH = nextW / aspect;
          if (h.includes('n')) minY = maxY - adjH;
          else maxY = minY + adjH;
        }
      }
    }

    const newW = Math.max(8, maxX - minX);
    const newH = Math.max(8, maxY - minY);
    const scaleX = sb.width > 0 ? newW / sb.width : 1;
    const scaleY = sb.height > 0 ? newH / sb.height : 1;

    const updated: CanvasObject[] = [];
    for (const snap of this.snapshots.values()) {
      const relX = snap.x - sb.minX;
      const relY = snap.y - sb.minY;
      const nextX = minX + relX * scaleX;
      const nextY = minY + relY * scaleY;
      const nextObjW = Math.max(4, snap.width * scaleX);
      const nextObjH = Math.max(4, snap.height * scaleY);

      if (snap.type === 'pencil') {
        const pencilSnap = snap as PencilObject;
        updated.push({
          ...pencilSnap,
          x: nextX,
          y: nextY,
          width: nextObjW,
          height: nextObjH,
          points: pencilSnap.points.map((pt) => ({
            x: pt.x * scaleX,
            y: pt.y * scaleY,
            pressure: pt.pressure,
          })),
          updatedAt: Date.now(),
        });
      } else if (snap.type === 'line' || snap.type === 'arrow' || snap.type === 'double-arrow') {
        const conn = snap as ConnectorObject;
        updated.push({
          ...conn,
          x: nextX,
          y: nextY,
          dx: conn.dx * scaleX,
          dy: conn.dy * scaleY,
          width: Math.abs(conn.dx * scaleX),
          height: Math.abs(conn.dy * scaleY),
          updatedAt: Date.now(),
        });
      } else {
        updated.push({
          ...snap,
          x: nextX,
          y: nextY,
          width: nextObjW,
          height: nextObjH,
          updatedAt: Date.now(),
        });
      }
    }

    ctx.applyLiveUpdate(updated);
  }

  public onPointerUp(_e: ToolPointerEvent, ctx: ToolContext): void {
    if (this.mode === 'marquee') {
      ctx.setMarqueeBounds(null);
    } else if (
      (this.mode === 'dragging' ||
        this.mode === 'resizing' ||
        this.mode === 'rotating' ||
        this.mode === 'line-endpoint') &&
      this.hasMoved
    ) {
      const objects = ctx.getObjects();
      const updatedEntries: Array<{ before: CanvasObject; after: CanvasObject }> = [];
      for (const [id, before] of this.snapshots) {
        const after = objects.find((o) => o.id === id);
        if (after) {
          updatedEntries.push({
            before,
            after: JSON.parse(JSON.stringify(after)) as CanvasObject,
          });
        }
      }
      if (updatedEntries.length > 0) {
        ctx.commitTransaction({
          added: [],
          removed: [],
          updated: updatedEntries,
        });
      }
    }

    this.mode = 'idle';
    this.activeHandle = null;
    this.startBounds = null;
    this.snapshots.clear();
    this.hasMoved = false;
    ctx.setCursor('default');
    ctx.requestRender();
  }

  public onDoubleClick(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    const hit = hitTestTopObject(ctx.getObjects(), { x: e.worldX, y: e.worldY }, ctx.spatialIndex, 8 / ctx.camera.zoom);
    if (!hit) return;
    if (
      hit.type === 'text' ||
      hit.type === 'sticky-note' ||
      hit.type === 'rectangle' ||
      hit.type === 'rounded-rectangle' ||
      hit.type === 'circle' ||
      hit.type === 'ellipse' ||
      hit.type === 'diamond'
    ) {
      ctx.selection.set([hit.id], ctx.getObjects());
      ctx.notifySelectionChanged();
      ctx.startTextEditing(hit.id);
    }
  }
}
