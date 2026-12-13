import type { CanvasObject } from '../../types/canvas';
import { hitTestTopObject } from '../HitTesting';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class EraserTool implements BaseTool {
  public readonly name = 'eraser' as const;
  private isErasing = false;
  private erasedObjects: CanvasObject[] = [];
  private erasedIds = new Set<string>();

  public getCursor(): string {
    return 'cell';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    this.isErasing = true;
    this.erasedObjects = [];
    this.erasedIds.clear();
    this.eraseAt(e.worldX, e.worldY, ctx);
  }

  public onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void {
    if (!this.isErasing) return;
    this.eraseAt(e.worldX, e.worldY, ctx);
  }

  private eraseAt(worldX: number, worldY: number, ctx: ToolContext): void {
    const hit = hitTestTopObject(
      ctx.getObjects(),
      { x: worldX, y: worldY },
      ctx.spatialIndex,
      10 / ctx.camera.zoom,
    );
    if (hit && !hit.locked && !this.erasedIds.has(hit.id)) {
      this.erasedIds.add(hit.id);
      this.erasedObjects.push(JSON.parse(JSON.stringify(hit)) as CanvasObject);
      // Temporarily remove live without pushing history until pointerUp
      ctx.commitTransaction({
        added: [],
        removed: [hit],
        updated: [],
      });
    }
  }

  public onPointerUp(_e: ToolPointerEvent, _ctx: ToolContext): void {
    this.isErasing = false;
    this.erasedObjects = [];
    this.erasedIds.clear();
  }
}
