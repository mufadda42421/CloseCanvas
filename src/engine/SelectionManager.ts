import { nanoid } from 'nanoid';
import type { CanvasObject } from '../types/canvas';

export class SelectionManager {
  private selectedIds = new Set<string>();
  private clipboard: CanvasObject[] = [];

  public getSelectedIds(): string[] {
    return Array.from(this.selectedIds);
  }

  public has(id: string): boolean {
    return this.selectedIds.has(id);
  }

  public size(): number {
    return this.selectedIds.size;
  }

  public clear(): void {
    this.selectedIds.clear();
  }

  public set(ids: string[], allObjects?: CanvasObject[]): void {
    this.selectedIds.clear();
    if (!allObjects) {
      for (const id of ids) this.selectedIds.add(id);
      return;
    }
    const groupIds = new Set<string>();
    for (const id of ids) {
      this.selectedIds.add(id);
      const obj = allObjects.find((o) => o.id === id);
      if (obj?.groupId) groupIds.add(obj.groupId);
    }
    if (groupIds.size > 0) {
      for (const obj of allObjects) {
        if (obj.groupId && groupIds.has(obj.groupId)) {
          this.selectedIds.add(obj.id);
        }
      }
    }
  }

  public toggle(id: string, allObjects: CanvasObject[]): void {
    const target = allObjects.find((o) => o.id === id);
    const groupMembers = target?.groupId
      ? allObjects.filter((o) => o.groupId === target.groupId).map((o) => o.id)
      : [id];

    const allSelected = groupMembers.every((mid) => this.selectedIds.has(mid));
    for (const mid of groupMembers) {
      if (allSelected) {
        this.selectedIds.delete(mid);
      } else {
        this.selectedIds.add(mid);
      }
    }
  }

  public getSelectedObjects(allObjects: CanvasObject[]): CanvasObject[] {
    return allObjects.filter((o) => this.selectedIds.has(o.id));
  }

  public copy(allObjects: CanvasObject[]): void {
    const selected = this.getSelectedObjects(allObjects);
    if (selected.length === 0) return;
    this.clipboard = selected.map((o) => JSON.parse(JSON.stringify(o)) as CanvasObject);
  }

  public getClipboard(): CanvasObject[] {
    return this.clipboard.map((o) => JSON.parse(JSON.stringify(o)) as CanvasObject);
  }

  public hasClipboard(): boolean {
    return this.clipboard.length > 0;
  }

  public createGroupUpdates(allObjects: CanvasObject[]): Array<{ before: CanvasObject; after: CanvasObject }> {
    const selected = this.getSelectedObjects(allObjects);
    if (selected.length < 2) return [];
    const groupId = nanoid(8);
    const now = Date.now();
    return selected.map((obj) => ({
      before: JSON.parse(JSON.stringify(obj)) as CanvasObject,
      after: { ...obj, groupId, updatedAt: now },
    }));
  }

  public createUngroupUpdates(allObjects: CanvasObject[]): Array<{ before: CanvasObject; after: CanvasObject }> {
    const selected = this.getSelectedObjects(allObjects);
    const now = Date.now();
    return selected
      .filter((obj) => Boolean(obj.groupId))
      .map((obj) => ({
        before: JSON.parse(JSON.stringify(obj)) as CanvasObject,
        after: { ...obj, groupId: null, updatedAt: now },
      }));
  }
}
