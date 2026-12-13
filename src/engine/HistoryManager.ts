import type { CanvasObject } from '../types/canvas';

export interface HistoryEntry {
  added: CanvasObject[];
  removed: CanvasObject[];
  updated: Array<{ before: CanvasObject; after: CanvasObject }>;
}

export class HistoryManager {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private maxHistory: number;

  constructor(maxHistory = 100) {
    this.maxHistory = maxHistory;
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public push(entry: HistoryEntry): void {
    if (entry.added.length === 0 && entry.removed.length === 0 && entry.updated.length === 0) {
      return;
    }
    this.undoStack.push({
      added: entry.added.map((o) => structuredCloneSafe(o)),
      removed: entry.removed.map((o) => structuredCloneSafe(o)),
      updated: entry.updated.map((u) => ({
        before: structuredCloneSafe(u.before),
        after: structuredCloneSafe(u.after),
      })),
    });
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public undo(): HistoryEntry | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    // Return inverted entry to apply
    return {
      added: entry.removed.map((o) => structuredCloneSafe(o)),
      removed: entry.added.map((o) => structuredCloneSafe(o)),
      updated: entry.updated.map((u) => ({
        before: structuredCloneSafe(u.after),
        after: structuredCloneSafe(u.before),
      })),
    };
  }

  public redo(): HistoryEntry | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    return {
      added: entry.added.map((o) => structuredCloneSafe(o)),
      removed: entry.removed.map((o) => structuredCloneSafe(o)),
      updated: entry.updated.map((u) => ({
        before: structuredCloneSafe(u.before),
        after: structuredCloneSafe(u.after),
      })),
    };
  }
}

function structuredCloneSafe<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}
