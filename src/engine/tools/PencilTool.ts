import type { StrokePoint } from '../../types/canvas';
import { ObjectFactory } from '../ObjectFactory';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class PencilTool implements BaseTool {
  public readonly name = 'pencil' as const;
  private isDrawing = false;
  private points: StrokePoint[] = [];

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    this.isDrawing = true;
    this.points = [{ x: e.worldX, y: e.worldY, pressure: e.pressure || 0.5 }];
    const draft = ObjectFactory.createPencil(this.points, ctx.getStyle(), ctx.getNextZIndex());
    ctx.setDraftObject(draft);
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing) return;
    const last = this.points[this.points.length - 1];
    const dist = Math.hypot(e.worldX - last.x, e.worldY - last.y);
    if (dist < 1.5 / ctx.camera.zoom) return;

    this.points.push({ x: e.worldX, y: e.worldY, pressure: e.pressure || 0.5 });
    const draft = ObjectFactory.createPencil(this.points, ctx.getStyle(), ctx.getNextZIndex());
    ctx.setDraftObject(draft);
  }

  public onPointerUp(_e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    ctx.setDraftObject(null);
    if (this.points.length === 0) return;

    const finalObj = ObjectFactory.createPencil(this.points, ctx.getStyle(), ctx.getNextZIndex());
    this.points = [];
    ctx.commitTransaction({
      added: [finalObj],
      removed: [],
      updated: [],
    });
  }
}
