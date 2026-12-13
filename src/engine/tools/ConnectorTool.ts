import type { ConnectorObject, ToolType } from '../../types/canvas';
import { ObjectFactory } from '../ObjectFactory';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class ConnectorTool implements BaseTool {
  public readonly name: ToolType;
  private readonly connectorType: ConnectorObject['type'];
  private isDrawing = false;
  private startX = 0;
  private startY = 0;
  private draft: ConnectorObject | null = null;

  constructor(connectorType: ConnectorObject['type']) {
    this.name = connectorType;
    this.connectorType = connectorType;
  }

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    this.isDrawing = true;
    this.startX = e.worldX;
    this.startY = e.worldY;
    this.draft = ObjectFactory.createConnector(
      this.connectorType,
      e.worldX,
      e.worldY,
      e.worldX + 1,
      e.worldY,
      ctx.getStyle(),
      ctx.getNextZIndex(),
    );
    ctx.setDraftObject(this.draft);
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing || !this.draft) return;
    let targetX = e.worldX;
    let targetY = e.worldY;
    if (e.shiftKey) {
      const angle = Math.atan2(targetY - this.startY, targetX - this.startX);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(targetX - this.startX, targetY - this.startY);
      targetX = this.startX + Math.cos(snapped) * len;
      targetY = this.startY + Math.sin(snapped) * len;
    }

    const dx = targetX - this.startX;
    const dy = targetY - this.startY;
    this.draft = {
      ...this.draft,
      dx,
      dy,
      width: Math.abs(dx),
      height: Math.abs(dy),
    };
    ctx.setDraftObject(this.draft);
  }

  public onPointerUp(_e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    ctx.setDraftObject(null);
    if (!this.draft) return;

    let finalConn = this.draft;
    if (Math.hypot(finalConn.dx, finalConn.dy) < 10) {
      finalConn = {
        ...finalConn,
        dx: 140,
        dy: 0,
        width: 140,
        height: 0,
      };
    }

    this.draft = null;
    ctx.commitTransaction({
      added: [finalConn],
      removed: [],
      updated: [],
    });
    ctx.selection.set([finalConn.id], [...ctx.getObjects(), finalConn]);
    ctx.notifySelectionChanged();
    ctx.setActiveTool('select');
  }
}
