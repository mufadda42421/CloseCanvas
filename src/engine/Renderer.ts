import type {
  CanvasObject,
  ConnectorObject,
  LaserPoint,
  PencilObject,
  RemoteCursor,
  ShapeObject,
  StickyNoteObject,
  TextObject,
} from '../types/canvas';
import type { Camera } from './Camera';
import {
  boundsIntersect,
  getCombinedBounds,
  getConnectorWorldEndpoints,
  getObjectAABB,
  getObjectCenter,
  type Bounds,
  type Point,
} from './Geometry';
import { getSelectionHandlePositions } from './HitTesting';

export interface RenderOptions {
  theme: 'dark' | 'light';
  background: string | null;
  selectedIds: Set<string>;
  hoveredId: string | null;
  marqueeBounds: Bounds | null;
  draftObject: CanvasObject | null;
  editingObjectId: string | null;
  laserPoints: LaserPoint[];
  remoteCursors: RemoteCursor[];
  showGrid?: boolean;
}

export class Renderer {
  private imageCache = new Map<string, HTMLImageElement>();
  private onImageLoaded?: () => void;

  constructor(onImageLoaded?: () => void) {
    this.onImageLoaded = onImageLoaded;
  }

  public clearImageCache(): void {
    this.imageCache.clear();
  }

  private getOrLoadImage(src: string): HTMLImageElement | null {
    const existing = this.imageCache.get(src);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.onImageLoaded?.();
    };
    img.src = src;
    this.imageCache.set(src, img);
    return null;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dpr: number,
    camera: Camera,
    objects: CanvasObject[],
    options: RenderOptions,
  ): void {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Background
    const bgColor =
      options.background ?? (options.theme === 'dark' ? '#0B0D12' : '#F7F8FB');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);

    // 2. Adaptive infinite dot grid
    if (options.showGrid !== false) {
      this.drawGrid(ctx, width, height, camera, options.theme);
    }

    // 3. World Transform
    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    const topLeft = camera.screenToWorld(0, 0);
    const bottomRight = camera.screenToWorld(width, height);
    const viewBounds: Bounds = {
      minX: topLeft.x - 100,
      minY: topLeft.y - 100,
      maxX: bottomRight.x + 100,
      maxY: bottomRight.y + 100,
      width: bottomRight.x - topLeft.x + 200,
      height: bottomRight.y - topLeft.y + 200,
    };

    const sorted = [...objects].sort((a, b) => a.zIndex - b.zIndex);
    for (const obj of sorted) {
      if (obj.id === options.editingObjectId) continue;
      const aabb = getObjectAABB(obj);
      if (!boundsIntersect(aabb, viewBounds)) continue;
      this.drawObject(ctx, obj, options.theme);
    }

    if (options.draftObject) {
      this.drawObject(ctx, options.draftObject, options.theme);
    }

    // 4. Remote participant selection outlines
    for (const cursor of options.remoteCursors) {
      if (!cursor.selectedIds.length) continue;
      for (const id of cursor.selectedIds) {
        const obj = objects.find((o) => o.id === id);
        if (!obj) continue;
        const aabb = getObjectAABB(obj);
        ctx.save();
        ctx.strokeStyle = cursor.color;
        ctx.lineWidth = 1.5 / camera.zoom;
        ctx.setLineDash([4 / camera.zoom, 4 / camera.zoom]);
        ctx.strokeRect(aabb.minX - 4, aabb.minY - 4, aabb.width + 8, aabb.height + 8);
        ctx.restore();
      }
    }

    // 5. Hovered outline
    if (options.hoveredId && !options.selectedIds.has(options.hoveredId)) {
      const hoveredObj = objects.find((o) => o.id === options.hoveredId);
      if (hoveredObj) {
        const aabb = getObjectAABB(hoveredObj);
        ctx.save();
        ctx.strokeStyle = options.theme === 'dark' ? 'rgba(139, 124, 255, 0.55)' : 'rgba(109, 92, 255, 0.55)';
        ctx.lineWidth = 1.5 / camera.zoom;
        ctx.strokeRect(aabb.minX - 3, aabb.minY - 3, aabb.width + 6, aabb.height + 6);
        ctx.restore();
      }
    }

    // 6. Selection outline & handles
    const selectedObjects = sorted.filter((o) => options.selectedIds.has(o.id));
    if (selectedObjects.length > 0) {
      this.drawSelectionOverlay(ctx, selectedObjects, camera.zoom, options.theme);
    }

    // 7. Marquee selection box
    if (options.marqueeBounds) {
      const mb = options.marqueeBounds;
      ctx.save();
      ctx.fillStyle = 'rgba(139, 124, 255, 0.12)';
      ctx.strokeStyle = '#8B7CFF';
      ctx.lineWidth = 1.5 / camera.zoom;
      ctx.fillRect(mb.minX, mb.minY, mb.width, mb.height);
      ctx.strokeRect(mb.minX, mb.minY, mb.width, mb.height);
      ctx.restore();
    }

    // 8. Laser pointer trail
    if (options.laserPoints.length > 1) {
      this.drawLaserTrail(ctx, options.laserPoints, camera.zoom);
    }

    // 9. Remote cursors
    for (const cursor of options.remoteCursors) {
      this.drawRemoteCursor(ctx, cursor, camera.zoom);
    }

    ctx.restore();
    ctx.restore();
  }

  private drawGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camera: Camera,
    theme: 'dark' | 'light',
  ): void {
    let step = 32;
    while (step * camera.zoom < 18) step *= 2;
    while (step * camera.zoom > 80) step /= 2;

    const topLeft = camera.screenToWorld(0, 0);
    const bottomRight = camera.screenToWorld(width, height);
    const startX = Math.floor(topLeft.x / step) * step;
    const startY = Math.floor(topLeft.y / step) * step;

    ctx.fillStyle =
      theme === 'dark' ? 'rgba(146, 153, 170, 0.22)' : 'rgba(91, 100, 118, 0.22)';
    const dotRadius = Math.max(0.85, Math.min(1.6, 1.15 * Math.sqrt(camera.zoom)));

    for (let wx = startX; wx <= bottomRight.x; wx += step) {
      const sx = wx * camera.zoom + camera.x;
      for (let wy = startY; wy <= bottomRight.y; wy += step) {
        const sy = wy * camera.zoom + camera.y;
        ctx.fillRect(sx - dotRadius / 2, sy - dotRadius / 2, dotRadius, dotRadius);
      }
    }
  }

  public drawObject(ctx: CanvasRenderingContext2D, obj: CanvasObject, theme: 'dark' | 'light'): void {
    ctx.save();
    ctx.globalAlpha = obj.opacity ?? 1;

    if (obj.type !== 'line' && obj.type !== 'arrow' && obj.type !== 'double-arrow' && obj.rotation) {
      const center = getObjectCenter(obj);
      ctx.translate(center.x, center.y);
      ctx.rotate(obj.rotation);
      ctx.translate(-center.x, -center.y);
    }

    switch (obj.type) {
      case 'rectangle':
      case 'rounded-rectangle':
      case 'circle':
      case 'ellipse':
      case 'diamond':
        this.drawShape(ctx, obj, theme);
        break;
      case 'pencil':
        this.drawPencil(ctx, obj);
        break;
      case 'line':
      case 'arrow':
      case 'double-arrow':
        this.drawConnector(ctx, obj);
        break;
      case 'text':
        this.drawText(ctx, obj);
        break;
      case 'sticky-note':
        this.drawStickyNote(ctx, obj);
        break;
      case 'image':
        this.drawImage(ctx, obj, theme);
        break;
    }

    ctx.restore();
  }

  private applyStrokeDash(ctx: CanvasRenderingContext2D, obj: CanvasObject): void {
    const sw = Math.max(1, obj.strokeWidth);
    if (obj.strokeStyle === 'dashed') {
      ctx.setLineDash([sw * 3.5, sw * 2.5]);
    } else if (obj.strokeStyle === 'dotted') {
      ctx.setLineDash([sw * 0.8, sw * 2.2]);
    } else {
      ctx.setLineDash([]);
    }
  }

  private fillAndStrokePath(ctx: CanvasRenderingContext2D, obj: CanvasObject): void {
    if (obj.fillColor && obj.fillColor !== 'transparent' && obj.fillOpacity > 0) {
      ctx.save();
      ctx.globalAlpha *= obj.fillOpacity;
      ctx.fillStyle = obj.fillColor;
      ctx.fill();
      ctx.restore();
    }
    if (obj.strokeWidth > 0 && obj.strokeColor !== 'transparent') {
      ctx.save();
      ctx.strokeStyle = obj.strokeColor;
      ctx.lineWidth = obj.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.applyStrokeDash(ctx, obj);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShape(ctx: CanvasRenderingContext2D, obj: ShapeObject, _theme: 'dark' | 'light'): void {
    const { x, y, width, height } = obj;
    ctx.beginPath();

    if (obj.type === 'rectangle') {
      ctx.rect(x, y, width, height);
    } else if (obj.type === 'rounded-rectangle') {
      const r = Math.min(obj.cornerRadius || 12, Math.abs(width) / 2, Math.abs(height) / 2);
      ctx.roundRect(x, y, width, height, r);
    } else if (obj.type === 'circle' || obj.type === 'ellipse') {
      ctx.ellipse(x + width / 2, y + height / 2, Math.max(1, Math.abs(width) / 2), Math.max(1, Math.abs(height) / 2), 0, 0, Math.PI * 2);
    } else if (obj.type === 'diamond') {
      const cx = x + width / 2;
      const cy = y + height / 2;
      ctx.moveTo(cx, y);
      ctx.lineTo(x + width, cy);
      ctx.lineTo(cx, y + height);
      ctx.lineTo(x, cy);
      ctx.closePath();
    }

    this.fillAndStrokePath(ctx, obj);

    if (obj.text && obj.text.trim()) {
      ctx.save();
      ctx.fillStyle = obj.textColor || obj.strokeColor || '#F5F6FA';
      const fontSize = obj.fontSize || 15;
      ctx.font = `500 ${fontSize}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapTextLines(ctx, obj.text, Math.max(24, width - 20));
      const lineHeight = fontSize * 1.3;
      const totalH = lines.length * lineHeight;
      const startY = y + height / 2 - totalH / 2 + lineHeight / 2;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x + width / 2, startY + i * lineHeight);
      }
      ctx.restore();
    }
  }

  private drawPencil(ctx: CanvasRenderingContext2D, obj: PencilObject): void {
    const pts = obj.points;
    if (pts.length === 0) return;

    ctx.save();
    ctx.strokeStyle = obj.strokeColor;
    ctx.fillStyle = obj.strokeColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.applyStrokeDash(ctx, obj);

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(obj.x + pts[0].x, obj.y + pts[0].y, Math.max(1, obj.strokeWidth / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const hasPressure = pts.some((p) => typeof p.pressure === 'number' && p.pressure > 0 && p.pressure !== 0.5);
    if (!hasPressure || obj.strokeStyle !== 'solid') {
      ctx.lineWidth = obj.strokeWidth;
      ctx.beginPath();
      ctx.moveTo(obj.x + pts[0].x, obj.y + pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(obj.x + pts[i].x, obj.y + pts[i].y, obj.x + midX, obj.y + midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(obj.x + last.x, obj.y + last.y);
      ctx.stroke();
    } else {
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const pressure = ((p0.pressure ?? 0.5) + (p1.pressure ?? 0.5)) / 2;
        ctx.lineWidth = Math.max(1, obj.strokeWidth * (0.55 + pressure * 0.95));
        ctx.beginPath();
        ctx.moveTo(obj.x + p0.x, obj.y + p0.y);
        ctx.lineTo(obj.x + p1.x, obj.y + p1.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawConnector(ctx: CanvasRenderingContext2D, obj: ConnectorObject): void {
    const { start, end } = getConnectorWorldEndpoints(obj);
    ctx.save();
    ctx.strokeStyle = obj.strokeColor;
    ctx.fillStyle = obj.strokeColor;
    ctx.lineWidth = Math.max(1, obj.strokeWidth);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.applyStrokeDash(ctx, obj);

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    ctx.setLineDash([]);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const size = obj.arrowSize || 12;

    if (obj.arrowEnd !== 'none') {
      this.drawArrowHead(ctx, end, angle, size, obj.arrowEnd === 'open');
    }
    if (obj.arrowStart !== 'none') {
      this.drawArrowHead(ctx, start, angle + Math.PI, size, obj.arrowStart === 'open');
    }
    ctx.restore();
  }

  private drawArrowHead(
    ctx: CanvasRenderingContext2D,
    tip: Point,
    angle: number,
    size: number,
    open: boolean,
  ): void {
    const spread = Math.PI / 6.5;
    const x1 = tip.x - size * Math.cos(angle - spread);
    const y1 = tip.y - size * Math.sin(angle - spread);
    const x2 = tip.x - size * Math.cos(angle + spread);
    const y2 = tip.y - size * Math.sin(angle + spread);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(x2, y2);
    if (open) {
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
    const lines = obj.text.split('\n');
    const lineHeight = obj.fontSize * 1.35;
    ctx.save();
    ctx.fillStyle = obj.textColor;
    ctx.font = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px "DM Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = obj.textAlign;

    const anchorX =
      obj.textAlign === 'center'
        ? obj.x + obj.width / 2
        : obj.textAlign === 'right'
          ? obj.x + obj.width
          : obj.x;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const ly = obj.y + i * lineHeight;
      ctx.fillText(line, anchorX, ly);
      if (obj.textDecoration === 'underline' && line.length > 0) {
        const metrics = ctx.measureText(line);
        const uw = metrics.width;
        const ux =
          obj.textAlign === 'center'
            ? anchorX - uw / 2
            : obj.textAlign === 'right'
              ? anchorX - uw
              : anchorX;
        ctx.fillRect(ux, ly + obj.fontSize + 2, uw, Math.max(1, obj.fontSize * 0.07));
      }
    }
    ctx.restore();
  }

  private drawStickyNote(ctx: CanvasRenderingContext2D, obj: StickyNoteObject): void {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;

    ctx.beginPath();
    ctx.roundRect(obj.x, obj.y, obj.width, obj.height, obj.cornerRadius || 10);
    ctx.fillStyle = obj.noteColor || obj.fillColor || '#FDE68A';
    ctx.fill();
    ctx.restore();

    // Subtle edge fold/border
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(obj.x, obj.y, obj.width, obj.height, obj.cornerRadius || 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Wrapped text
    const pad = 16;
    const maxW = Math.max(20, obj.width - pad * 2);
    ctx.fillStyle = obj.textColor || '#1F2937';
    ctx.font = `500 ${obj.fontSize || 16}px "DM Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = obj.textAlign || 'left';

    const lines = wrapTextLines(ctx, obj.text, maxW);
    const lineHeight = (obj.fontSize || 16) * 1.38;
    const anchorX =
      obj.textAlign === 'center'
        ? obj.x + obj.width / 2
        : obj.textAlign === 'right'
          ? obj.x + obj.width - pad
          : obj.x + pad;

    for (let i = 0; i < lines.length; i++) {
      const ly = obj.y + pad + i * lineHeight;
      if (ly + lineHeight > obj.y + obj.height - pad / 2) break;
      ctx.fillText(lines[i], anchorX, ly);
    }
    ctx.restore();
  }

  private drawImage(ctx: CanvasRenderingContext2D, obj: CanvasObject & { type: 'image' }, theme: 'dark' | 'light'): void {
    const img = this.getOrLoadImage(obj.src);
    ctx.save();
    if (obj.cornerRadius > 0) {
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, obj.cornerRadius);
      ctx.clip();
    }
    if (img) {
      ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
    } else {
      ctx.fillStyle = theme === 'dark' ? '#181D27' : '#E5E7EB';
      ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
      ctx.strokeStyle = '#8B7CFF';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
    }
    ctx.restore();
  }

  private drawSelectionOverlay(
    ctx: CanvasRenderingContext2D,
    selectedObjects: CanvasObject[],
    zoom: number,
    theme: 'dark' | 'light',
  ): void {
    ctx.save();
    const accent = theme === 'dark' ? '#8B7CFF' : '#6D5CFF';

    if (selectedObjects.length === 1) {
      const obj = selectedObjects[0];
      if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
        const { start, end } = getConnectorWorldEndpoints(obj);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5 / zoom;
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const center = getObjectCenter(obj);
        ctx.save();
        if (obj.rotation) {
          ctx.translate(center.x, center.y);
          ctx.rotate(obj.rotation);
          ctx.translate(-center.x, -center.y);
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5 / zoom;
        ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);

        // Line to rotation handle
        if (!obj.locked) {
          ctx.beginPath();
          ctx.moveTo(obj.x + obj.width / 2, obj.y);
          ctx.lineTo(obj.x + obj.width / 2, obj.y - 28 / zoom);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      const bounds = getCombinedBounds(selectedObjects);
      if (bounds) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5 / zoom;
        ctx.strokeRect(bounds.minX, bounds.minY, bounds.width, bounds.height);
      }
    }

    // Draw handles if not all locked
    const anyUnlocked = selectedObjects.some((o) => !o.locked);
    if (anyUnlocked) {
      const handles = getSelectionHandlePositions(selectedObjects, zoom);
      const size = 8 / zoom;
      for (const h of handles) {
        ctx.fillStyle = theme === 'dark' ? '#181D27' : '#FFFFFF';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5 / zoom;
        if (h.handle === 'rotate' || h.handle === 'line-start' || h.handle === 'line-end') {
          ctx.beginPath();
          ctx.arc(h.x, h.y, size * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(h.x - size / 2, h.y - size / 2, size, size);
          ctx.strokeRect(h.x - size / 2, h.y - size / 2, size, size);
        }
      }
    }
    ctx.restore();
  }

  private drawLaserTrail(ctx: CanvasRenderingContext2D, points: LaserPoint[], zoom: number): void {
    const now = Date.now();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const age = (now - p1.ts) / 1100;
      const alpha = Math.max(0, 1 - age);
      if (alpha <= 0) continue;
      ctx.strokeStyle = `rgba(244, 63, 94, ${alpha})`;
      ctx.lineWidth = (5 * alpha) / zoom;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    const head = points[points.length - 1];
    const headAlpha = Math.max(0, 1 - (now - head.ts) / 1100);
    if (headAlpha > 0) {
      ctx.fillStyle = `rgba(244, 63, 94, ${headAlpha})`;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 4.5 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRemoteCursor(ctx: CanvasRenderingContext2D, cursor: RemoteCursor, zoom: number): void {
    ctx.save();
    ctx.translate(cursor.x, cursor.y);
    ctx.scale(1 / zoom, 1 / zoom);

    // Pointer arrow
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(4.5, 12.5);
    ctx.lineTo(10, 13);
    ctx.closePath();
    ctx.fillStyle = cursor.color;
    ctx.fill();
    ctx.strokeStyle = '#0B0D12';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Name tag
    ctx.font = '600 11px "DM Sans", sans-serif';
    const label = cursor.name || 'Guest';
    const textW = ctx.measureText(label).width;
    const tagX = 10;
    const tagY = 14;
    ctx.fillStyle = cursor.color;
    ctx.beginPath();
    ctx.roundRect(tagX, tagY, textW + 14, 20, 6);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tagX + 7, tagY + 10);
    ctx.restore();
  }
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}
