import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class TextTool implements BaseTool {
  public readonly name = 'text' as const;

  public getCursor(): string {
    return 'text';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    ctx.createTextAt(e.worldX, e.worldY);
    ctx.setActiveTool('select');
  }

  public onPointerMove(): void {}
  public onPointerUp(): void {}
}
