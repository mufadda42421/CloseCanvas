import type { ShapeObject, ToolType } from '../../types/canvas';
import { normalizeRect } from '../Geometry';
import { ObjectFactory } from '../ObjectFactory';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class ShapeTool implements BaseTool {
  public readonly name: ToolType;
  private readonly shapeType: ShapeObject['type'];
  private isDrawing = false;
  private startX = 0;
  private startY = 0;
  private draft: ShapeObject | null = null;

  constructor(shapeType: ShapeObject['type']) {
    this.name = shapeType;
    this.shapeType = shapeType;
  }

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    this.isDrawing = true;
    this.startX = e.worldX;
    this.startY = e.worldY;
    this.draft = ObjectFactory.createShape(
      this.shapeType,
      e.worldX,
      e.worldY,
      1,
      1,
      ctx.getStyle(),
      ctx.getNextZIndex(),
    );
    ctx.setDraftObject(this.draft);
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing || !this.draft) return;
    let targetX = e.worldX;
    let targetY = e.worldY;

    if (this.shapeType === 'circle' || e.shiftKey) {
      const dx = targetX - this.startX;
      const dy = targetY - this.startY;
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      targetX = this.startX + (dx >= 0 ? side : -side);
      targetY = this.startY + (dy >= 0 ? side : -side);
    }

    const rect = normalizeRect(this.startX, this.startY, targetX, targetY);
    this.draft = {
      ...this.draft,
      x: rect.x,
      y: rect.y,
      width: Math.max(4, rect.width),
      height: Math.max(4, rect.height),
    };
    ctx.setDraftObject(this.draft);
  }

  public onPointerUp(_e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    ctx.setDraftObject(null);
    if (!this.draft) return;

    let finalShape = this.draft;
    // If single click, create a standard size shape centered at click
    if (finalShape.width < 10 && finalShape.height < 10) {
      const defaultW = this.shapeType === 'circle' || this.shapeType === 'diamond' ? 120 : 160;
      const defaultH = this.shapeType === 'circle' || this.shapeType === 'diamond' ? 120 : 100;
      finalShape = {
        ...finalShape,
        x: this.startX - defaultW / 2,
        y: this.startY - defaultH / 2,
        width: defaultW,
        height: defaultH,
      };
    }

    this.draft = null;
    ctx.commitTransaction({
      added: [finalShape],
      removed: [],
      updated: [],
    });
    ctx.selection.set([finalShape.id], [...ctx.getObjects(), finalShape]);
    ctx.notifySelectionChanged();
    ctx.setActiveTool('select');
  }
}
