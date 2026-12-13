import * as Y from 'yjs';
import type { CanvasEngine } from '../engine/CanvasEngine';
import type { HistoryEntry } from '../engine/HistoryManager';
import type { CanvasObject } from '../types/canvas';

export class YjsCanvasBinding {
  private ydoc: Y.Doc;
  private yObjects: Y.Map<Y.Map<unknown>>;
  private engine: CanvasEngine;
  private destroyed = false;
  private observer: (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction) => void;

  constructor(ydoc: Y.Doc, engine: CanvasEngine) {
    this.ydoc = ydoc;
    this.yObjects = ydoc.getMap<Y.Map<unknown>>('objects');
    this.engine = engine;

    this.observer = (_events, transaction) => {
      if (this.destroyed || transaction.origin === 'local-canvas') return;
      this.syncYjsToEngine();
    };
    this.yObjects.observeDeep(this.observer);
  }

  public seedFromEngineIfEmpty(): void {
    if (this.yObjects.size === 0 && this.engine.getObjects().length > 0) {
      this.ydoc.transact(() => {
        for (const obj of this.engine.getObjects()) {
          this.writeObjectToYMap(obj);
        }
      }, 'local-canvas');
    } else if (this.yObjects.size > 0) {
      this.syncYjsToEngine();
    }
  }

  public applyEngineTransaction(objects: CanvasObject[], entry?: HistoryEntry): void {
    if (this.destroyed) return;
    this.ydoc.transact(() => {
      if (entry) {
        for (const removed of entry.removed) {
          this.yObjects.delete(removed.id);
        }
        for (const added of entry.added) {
          this.writeObjectToYMap(added);
        }
        for (const upd of entry.updated) {
          this.writeObjectToYMap(upd.after, upd.before);
        }
      } else {
        // Live drag/resize update: diff updated coordinates smoothly
        const currentIds = new Set(objects.map((o) => o.id));
        for (const key of Array.from(this.yObjects.keys())) {
          if (!currentIds.has(key)) this.yObjects.delete(key);
        }
        for (const obj of objects) {
          this.writeObjectToYMap(obj);
        }
      }
    }, 'local-canvas');
  }

  private writeObjectToYMap(obj: CanvasObject, prev?: CanvasObject): void {
    let yObj = this.yObjects.get(obj.id);
    if (!yObj) {
      yObj = new Y.Map<unknown>();
      this.yObjects.set(obj.id, yObj);
    }
    const record = obj as unknown as Record<string, unknown>;
    const prevRecord = prev as unknown as Record<string, unknown> | undefined;

    for (const [key, val] of Object.entries(record)) {
      const serialized = Array.isArray(val) || (val && typeof val === 'object') ? JSON.stringify(val) : val;
      if (prevRecord) {
        const prevVal = prevRecord[key];
        const prevSerialized =
          Array.isArray(prevVal) || (prevVal && typeof prevVal === 'object') ? JSON.stringify(prevVal) : prevVal;
        if (serialized === prevSerialized) continue;
      }
      if (yObj.get(key) !== serialized) {
        yObj.set(key, serialized);
      }
    }
  }

  private readObjectFromYMap(yObj: Y.Map<unknown>): CanvasObject | null {
    const raw: Record<string, unknown> = {};
    yObj.forEach((val, key) => {
      if (key === 'points' && typeof val === 'string') {
        try {
          raw[key] = JSON.parse(val);
        } catch {
          raw[key] = [];
        }
      } else {
        raw[key] = val;
      }
    });
    if (typeof raw.id !== 'string' || typeof raw.type !== 'string') return null;
    return raw as unknown as CanvasObject;
  }

  public syncYjsToEngine(): void {
    const list: CanvasObject[] = [];
    this.yObjects.forEach((yObj) => {
      if (yObj instanceof Y.Map) {
        const parsed = this.readObjectFromYMap(yObj);
        if (parsed) list.push(parsed);
      }
    });
    this.engine.applyRemoteObjects(list);
  }

  public destroy(): void {
    this.destroyed = true;
    this.yObjects.unobserveDeep(this.observer);
  }
}
