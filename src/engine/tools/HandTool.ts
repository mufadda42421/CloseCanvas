import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class HandTool implements BaseTool {
  public readonly name = 'hand' as const;
  private isPanning = false;
  private lastScreenX = 0;
  private lastScreenY = 0;

  public getCursor(): string {
    return this.isPanning ? 'grabbing' : 'grab';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    this.isPanning = true;
    this.lastScreenX = e.screenX;
    this.lastScreenY = e.screenY;
    ctx.setCursor('grabbing');
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isPanning) return;
    const dx = e.screenX - this.lastScreenX;
    const dy = e.screenY - this.lastScreenY;
    this.lastScreenX = e.screenX;
    this.lastScreenY = e.screenY;
    ctx.camera.pan(dx, dy);
    ctx.requestRender();
  }

  public onPointerUp(_e: ToolPointerEvent, ctx: ToolContext): void {
    this.isPanning = false;
    ctx.setCursor('grab');
  }
}
