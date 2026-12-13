import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class LaserTool implements BaseTool {
  public readonly name = 'laser' as const;
  private isActive = false;

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    this.isActive = true;
    ctx.addLaserPoint({ x: e.worldX, y: e.worldY, ts: Date.now() });
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isActive) return;
    ctx.addLaserPoint({ x: e.worldX, y: e.worldY, ts: Date.now() });
  }

  public onPointerUp(): void {
    this.isActive = false;
  }
}
