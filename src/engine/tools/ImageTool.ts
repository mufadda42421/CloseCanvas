import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class ImageTool implements BaseTool {
  public readonly name = 'image' as const;

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    ctx.triggerImagePicker(e.worldX, e.worldY);
    ctx.setActiveTool('select');
  }

  public onPointerMove(): void {}
  public onPointerUp(): void {}
}
