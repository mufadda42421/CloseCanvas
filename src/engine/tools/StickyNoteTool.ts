import { ObjectFactory } from '../ObjectFactory';
import type { BaseTool, ToolContext, ToolPointerEvent } from './BaseTool';

export class StickyNoteTool implements BaseTool {
  public readonly name = 'sticky-note' as const;

  public getCursor(): string {
    return 'crosshair';
  }

  public onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.isReadOnly()) return;
    const note = ObjectFactory.createStickyNote(
      e.worldX - 105,
      e.worldY - 90,
      ctx.getStyle(),
      ctx.getNextZIndex(),
      '',
    );
    ctx.commitTransaction({
      added: [note],
      removed: [],
      updated: [],
    });
    ctx.selection.set([note.id], [...ctx.getObjects(), note]);
    ctx.notifySelectionChanged();
    ctx.setActiveTool('select');
    ctx.startTextEditing(note.id);
  }

  public onPointerMove(): void {}
  public onPointerUp(): void {}
}
