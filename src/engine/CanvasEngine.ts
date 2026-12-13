import type {
  CanvasObject,
  LaserPoint,
  RemoteCursor,
  ToolStyleDefaults,
  ToolType,
  ViewportState,
} from '../types/canvas';
import { Camera } from './Camera';
import { getCombinedBounds, type Bounds } from './Geometry';
import { HistoryManager, type HistoryEntry } from './HistoryManager';
import { SpatialIndex } from './HitTesting';
import { DEFAULT_STYLE, ObjectFactory } from './ObjectFactory';
import { Renderer } from './Renderer';
import { SelectionManager } from './SelectionManager';
import { ArrowTool, DoubleArrowTool } from './tools/ArrowTool';
import type { BaseTool, ToolContext, ToolPointerEvent } from './tools/BaseTool';
import { DiamondTool } from './tools/DiamondTool';
import { CircleTool, EllipseTool } from './tools/EllipseTool';
import { EraserTool } from './tools/EraserTool';
import { HandTool } from './tools/HandTool';
import { ImageTool } from './tools/ImageTool';
import { LaserTool } from './tools/LaserTool';
import { LineTool } from './tools/LineTool';
import { PencilTool } from './tools/PencilTool';
import { RectangleTool, RoundedRectangleTool } from './tools/RectangleTool';
import { SelectTool } from './tools/SelectTool';
import { StickyNoteTool } from './tools/StickyNoteTool';
import { TextTool } from './tools/TextTool';

export interface EngineCallbacks {
  onObjectsChange?: (objects: CanvasObject[], entry?: HistoryEntry) => void;
  onRemoteObjectsChange?: (objects: CanvasObject[]) => void;
  onSelectionChange?: (selectedIds: string[], selectedObjects: CanvasObject[]) => void;
  onViewportChange?: (viewport: ViewportState) => void;
  onToolChange?: (tool: ToolType) => void;
  onHistoryChange?: (canUndo: boolean, canRedo: boolean) => void;
  onCursorMove?: (worldX: number, worldY: number) => void;
  onRequestTextEdit?: (objectId: string) => void;
  onRequestImagePicker?: (worldX: number, worldY: number) => void;
  onSaveShortcut?: () => void;
}

export class CanvasEngine {
  public readonly camera = new Camera({ x: 0, y: 0, zoom: 1 });
  public readonly selection = new SelectionManager();
  public readonly history = new HistoryManager(100);
  public readonly spatialIndex = new SpatialIndex(256);
  public readonly renderer: Renderer;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private objects: CanvasObject[] = [];
  private style: ToolStyleDefaults = { ...DEFAULT_STYLE };
  private theme: 'dark' | 'light' = 'dark';
  private background: string | null = null;
  private readOnly = false;
  private showGrid = true;

  private activeToolType: ToolType = 'select';
  private tools: Record<ToolType, BaseTool>;

  private draftObject: CanvasObject | null = null;
  private marqueeBounds: Bounds | null = null;
  private hoveredId: string | null = null;
  private editingObjectId: string | null = null;
  private laserPoints: LaserPoint[] = [];
  private remoteCursors: RemoteCursor[] = [];

  private width = 1200;
  private height = 800;
  private dpr = 1;

  private isDirty = true;
  private rafId: number | null = null;

  private isSpacePressed = false;
  private isMiddlePanning = false;
  private lastPanX = 0;
  private lastPanY = 0;

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.renderer = new Renderer(() => this.requestRender());

    this.tools = {
      select: new SelectTool(),
      hand: new HandTool(),
      pencil: new PencilTool(),
      rectangle: new RectangleTool(),
      'rounded-rectangle': new RoundedRectangleTool(),
      circle: new CircleTool(),
      ellipse: new EllipseTool(),
      diamond: new DiamondTool(),
      line: new LineTool(),
      arrow: new ArrowTool(),
      'double-arrow': new DoubleArrowTool(),
      text: new TextTool(),
      'sticky-note': new StickyNoteTool(),
      image: new ImageTool(),
      eraser: new EraserTool(),
      laser: new LaserTool(),
    };
  }

  public attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.updateCanvasSize();

    this.resizeObserver = new ResizeObserver(() => {
      this.updateCanvasSize();
    });
    if (canvas.parentElement) {
      this.resizeObserver.observe(canvas.parentElement);
    }

    const onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    const onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    const onPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
    const onDoubleClick = (e: MouseEvent) => this.handleDoubleClick(e);
    const onWheel = (e: WheelEvent) => this.handleWheel(e);
    const onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
    const onContextMenu = (e: MouseEvent) => {
      if (this.isMiddlePanning) e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('dblclick', onDoubleClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    this.startLoop();

    return () => {
      this.stopLoop();
      this.resizeObserver?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('dblclick', onDoubleClick);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      this.canvas = null;
      this.ctx = null;
    };
  }

  private updateCanvasSize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.parentElement?.getBoundingClientRect() ?? this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.requestRender();
  }

  public getDimensions() {
    return { width: this.width, height: this.height };
  }

  private startLoop(): void {
    const tick = () => {
      const now = Date.now();
      if (this.laserPoints.length > 0) {
        this.laserPoints = this.laserPoints.filter((p) => now - p.ts < 1100);
        this.isDirty = true;
      }

      if (this.isDirty && this.ctx) {
        this.isDirty = false;
        this.renderer.render(this.ctx, this.width, this.height, this.dpr, this.camera, this.objects, {
          theme: this.theme,
          background: this.background,
          selectedIds: new Set(this.selection.getSelectedIds()),
          hoveredId: this.hoveredId,
          marqueeBounds: this.marqueeBounds,
          draftObject: this.draftObject,
          editingObjectId: this.editingObjectId,
          laserPoints: this.laserPoints,
          remoteCursors: this.remoteCursors,
          showGrid: this.showGrid,
        });
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public requestRender(): void {
    this.isDirty = true;
  }

  public setTheme(theme: 'dark' | 'light'): void {
    this.theme = theme;
    // Update default stroke/text colors if user hasn't picked custom accent
    if (theme === 'light' && this.style.strokeColor === '#E5E7EB') {
      this.style.strokeColor = '#1E293B';
      this.style.textColor = '#111827';
    } else if (theme === 'dark' && this.style.strokeColor === '#1E293B') {
      this.style.strokeColor = '#E5E7EB';
      this.style.textColor = '#F5F6FA';
    }
    this.requestRender();
  }

  public setBackground(bg: string | null): void {
    this.background = bg;
    this.requestRender();
  }

  public setShowGrid(show: boolean): void {
    this.showGrid = show;
    this.requestRender();
  }

  public setReadOnly(readOnly: boolean): void {
    this.readOnly = readOnly;
    if (readOnly && this.activeToolType !== 'hand' && this.activeToolType !== 'select' && this.activeToolType !== 'laser') {
      this.setActiveTool('select');
    }
    this.requestRender();
  }

  public isReadOnly(): boolean {
    return this.readOnly;
  }

  public setEditingObjectId(id: string | null): void {
    this.editingObjectId = id;
    this.requestRender();
  }

  public setRemoteCursors(cursors: RemoteCursor[]): void {
    this.remoteCursors = cursors;
    this.requestRender();
  }

  public getStyle(): ToolStyleDefaults {
    return { ...this.style };
  }

  public setStyle(patch: Partial<ToolStyleDefaults>): void {
    this.style = { ...this.style, ...patch };
  }

  public updateSelectedObjectsStyle(patch: Record<string, unknown>): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects).filter((o) => !o.locked);
    if (selected.length === 0) return;

    const updated = selected.map((before) => ({
      before: JSON.parse(JSON.stringify(before)) as CanvasObject,
      after: {
        ...before,
        ...patch,
        updatedAt: Date.now(),
      } as CanvasObject,
    }));

    this.commitTransaction({ added: [], removed: [], updated });
  }

  public getActiveTool(): ToolType {
    return this.activeToolType;
  }

  public setActiveTool(tool: ToolType): void {
    if (this.readOnly && tool !== 'select' && tool !== 'hand' && tool !== 'laser') {
      return;
    }
    this.activeToolType = tool;
    if (this.canvas) {
      this.canvas.style.cursor = this.tools[tool].getCursor();
    }
    this.callbacks.onToolChange?.(tool);
    this.requestRender();
  }

  public getObjects(): CanvasObject[] {
    return this.objects;
  }

  public loadDocumentObjects(objects: CanvasObject[], viewport?: ViewportState): void {
    this.objects = objects.map((o) => JSON.parse(JSON.stringify(o)) as CanvasObject);
    this.spatialIndex.rebuild(this.objects);
    this.selection.clear();
    this.history.clear();
    if (viewport) {
      this.camera.setState(viewport);
      this.callbacks.onViewportChange?.(this.camera.getState());
    }
    this.callbacks.onSelectionChange?.([], []);
    this.callbacks.onHistoryChange?.(false, false);
    this.requestRender();
  }

  public applyRemoteObjects(objects: CanvasObject[]): void {
    this.objects = objects.map((o) => JSON.parse(JSON.stringify(o)) as CanvasObject);
    this.spatialIndex.rebuild(this.objects);
    // Keep valid selection IDs
    const idSet = new Set(this.objects.map((o) => o.id));
    const kept = this.selection.getSelectedIds().filter((id) => idSet.has(id));
    this.selection.set(kept, this.objects);
    this.callbacks.onSelectionChange?.(kept, this.selection.getSelectedObjects(this.objects));
    this.callbacks.onRemoteObjectsChange?.(this.objects);
    this.requestRender();
  }

  public getNextZIndex(): number {
    if (this.objects.length === 0) return 1;
    let maxZ = 0;
    for (const o of this.objects) {
      if (o.zIndex > maxZ) maxZ = o.zIndex;
    }
    return maxZ + 1;
  }

  public commitTransaction(entry: HistoryEntry, recordHistory = true): void {
    this.applyHistoryEntry(entry);
    if (recordHistory) {
      this.history.push(entry);
      this.callbacks.onHistoryChange?.(this.history.canUndo(), this.history.canRedo());
    }
    this.callbacks.onObjectsChange?.(this.objects, entry);
  }

  private applyHistoryEntry(entry: HistoryEntry): void {
    const removeIds = new Set(entry.removed.map((o) => o.id));
    let next = this.objects.filter((o) => !removeIds.has(o.id));

    const updateMap = new Map(entry.updated.map((u) => [u.after.id, u.after]));
    next = next.map((o) => updateMap.get(o.id) ?? o);

    const existingIds = new Set(next.map((o) => o.id));
    for (const added of entry.added) {
      if (!existingIds.has(added.id)) {
        next.push(added);
      }
    }

    this.objects = next;
    this.spatialIndex.rebuild(this.objects);
    this.requestRender();
    this.notifySelectionChanged();
  }

  public undo(): void {
    if (this.readOnly) return;
    const entry = this.history.undo();
    if (!entry) return;
    this.applyHistoryEntry(entry);
    this.callbacks.onHistoryChange?.(this.history.canUndo(), this.history.canRedo());
    this.callbacks.onObjectsChange?.(this.objects, entry);
  }

  public redo(): void {
    if (this.readOnly) return;
    const entry = this.history.redo();
    if (!entry) return;
    this.applyHistoryEntry(entry);
    this.callbacks.onHistoryChange?.(this.history.canUndo(), this.history.canRedo());
    this.callbacks.onObjectsChange?.(this.objects, entry);
  }

  public deleteSelected(): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects).filter((o) => !o.locked);
    if (selected.length === 0) return;
    this.selection.clear();
    this.commitTransaction({ added: [], removed: selected, updated: [] });
  }

  public duplicateSelected(): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects);
    if (selected.length === 0) return;
    const clones = ObjectFactory.cloneWithNewIds(selected, 28, this.getNextZIndex());
    this.commitTransaction({ added: clones, removed: [], updated: [] });
    this.selection.set(
      clones.map((c) => c.id),
      this.objects,
    );
    this.notifySelectionChanged();
  }

  public copySelected(): void {
    this.selection.copy(this.objects);
  }

  public cutSelected(): void {
    if (this.readOnly) return;
    this.copySelected();
    this.deleteSelected();
  }

  public paste(): void {
    if (this.readOnly) return;
    const clip = this.selection.getClipboard();
    if (clip.length === 0) return;
    const clones = ObjectFactory.cloneWithNewIds(clip, 32, this.getNextZIndex());
    this.commitTransaction({ added: clones, removed: [], updated: [] });
    this.selection.set(
      clones.map((c) => c.id),
      this.objects,
    );
    this.notifySelectionChanged();
  }

  public selectAll(): void {
    this.selection.set(
      this.objects.map((o) => o.id),
      this.objects,
    );
    this.notifySelectionChanged();
    this.requestRender();
  }

  public groupSelected(): void {
    if (this.readOnly) return;
    const updated = this.selection.createGroupUpdates(this.objects);
    if (updated.length > 0) {
      this.commitTransaction({ added: [], removed: [], updated });
    }
  }

  public ungroupSelected(): void {
    if (this.readOnly) return;
    const updated = this.selection.createUngroupUpdates(this.objects);
    if (updated.length > 0) {
      this.commitTransaction({ added: [], removed: [], updated });
    }
  }

  public toggleLockSelected(): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects);
    if (selected.length === 0) return;
    const allLocked = selected.every((o) => o.locked);
    const updated = selected.map((before) => ({
      before: JSON.parse(JSON.stringify(before)) as CanvasObject,
      after: { ...before, locked: !allLocked, updatedAt: Date.now() },
    }));
    this.commitTransaction({ added: [], removed: [], updated });
  }

  public bringForward(): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects);
    if (selected.length === 0) return;
    const maxZ = this.getNextZIndex();
    const updated = selected.map((before, idx) => ({
      before: JSON.parse(JSON.stringify(before)) as CanvasObject,
      after: { ...before, zIndex: maxZ + idx, updatedAt: Date.now() },
    }));
    this.commitTransaction({ added: [], removed: [], updated });
  }

  public sendBackward(): void {
    if (this.readOnly) return;
    const selected = this.selection.getSelectedObjects(this.objects);
    if (selected.length === 0) return;
    const minZ = Math.min(0, ...this.objects.map((o) => o.zIndex)) - selected.length;
    const updated = selected.map((before, idx) => ({
      before: JSON.parse(JSON.stringify(before)) as CanvasObject,
      after: { ...before, zIndex: minZ + idx, updatedAt: Date.now() },
    }));
    this.commitTransaction({ added: [], removed: [], updated });
  }

  public zoomIn(): void {
    this.camera.zoomByFactor(1.2, this.width / 2, this.height / 2);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public zoomOut(): void {
    this.camera.zoomByFactor(1 / 1.2, this.width / 2, this.height / 2);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public zoomToFit(): void {
    const bounds = getCombinedBounds(this.objects);
    if (!bounds) {
      this.resetViewport();
      return;
    }
    this.camera.zoomToBounds(bounds, this.width, this.height);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public zoomToSelection(): void {
    const selected = this.selection.getSelectedObjects(this.objects);
    const bounds = getCombinedBounds(selected);
    if (!bounds) return;
    this.camera.zoomToBounds(bounds, this.width, this.height);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public resetViewport(): void {
    this.camera.reset(this.width, this.height);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public setViewport(vp: ViewportState): void {
    this.camera.setState(vp);
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  public insertImageFromDataUrl(src: string, naturalWidth: number, naturalHeight: number, worldX?: number, worldY?: number): void {
    if (this.readOnly) return;
    const maxDim = 420;
    let w = naturalWidth || 320;
    let h = naturalHeight || 240;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const centerWorld = this.camera.screenToWorld(this.width / 2, this.height / 2);
    const x = (worldX ?? centerWorld.x) - w / 2;
    const y = (worldY ?? centerWorld.y) - h / 2;

    const imgObj = ObjectFactory.createImage(x, y, w, h, src, naturalWidth, naturalHeight, this.getNextZIndex());
    this.commitTransaction({ added: [imgObj], removed: [], updated: [] });
    this.selection.set([imgObj.id], this.objects);
    this.notifySelectionChanged();
  }

  public updateObjectText(id: string, text: string): void {
    if (this.readOnly) return;
    const target = this.objects.find((o) => o.id === id);
    if (!target) return;

    const before = JSON.parse(JSON.stringify(target)) as CanvasObject;
    let after: CanvasObject = { ...target, updatedAt: Date.now() };

    if (target.type === 'text') {
      const lines = text.split('\n');
      const maxLen = Math.max(4, ...lines.map((l) => l.length));
      const estW = target.autoSize ? Math.max(100, maxLen * target.fontSize * 0.62) : target.width;
      const estH = target.autoSize ? Math.max(target.fontSize * 1.4, lines.length * target.fontSize * 1.35) : target.height;
      after = {
        ...target,
        text,
        width: estW,
        height: estH,
        updatedAt: Date.now(),
      };
    } else if (target.type === 'sticky-note' || 'text' in target) {
      after = {
        ...target,
        text,
        updatedAt: Date.now(),
      } as CanvasObject;
    }

    this.commitTransaction({ added: [], removed: [], updated: [{ before, after }] });
  }

  private notifySelectionChanged(): void {
    this.callbacks.onSelectionChange?.(
      this.selection.getSelectedIds(),
      this.selection.getSelectedObjects(this.objects),
    );
  }

  private createToolContext(): ToolContext {
    return {
      camera: this.camera,
      selection: this.selection,
      spatialIndex: this.spatialIndex,
      getObjects: () => this.objects,
      getStyle: () => this.style,
      getNextZIndex: () => this.getNextZIndex(),
      setDraftObject: (obj) => {
        this.draftObject = obj;
        this.requestRender();
      },
      setMarqueeBounds: (bounds) => {
        this.marqueeBounds = bounds;
        this.requestRender();
      },
      setHoveredId: (id) => {
        if (this.hoveredId !== id) {
          this.hoveredId = id;
          this.requestRender();
        }
      },
      setCursor: (cursor) => {
        if (this.canvas) this.canvas.style.cursor = cursor;
      },
      applyLiveUpdate: (updatedObjs) => {
        const map = new Map(updatedObjs.map((o) => [o.id, o]));
        this.objects = this.objects.map((o) => map.get(o.id) ?? o);
        this.spatialIndex.rebuild(this.objects);
        this.requestRender();
        this.callbacks.onObjectsChange?.(this.objects);
      },
      commitTransaction: (entry) => this.commitTransaction(entry, true),
      startTextEditing: (id) => this.callbacks.onRequestTextEdit?.(id),
      createTextAt: (worldX, worldY) => {
        const textObj = ObjectFactory.createText(worldX, worldY, '', this.style, this.getNextZIndex());
        this.commitTransaction({ added: [textObj], removed: [], updated: [] });
        this.selection.set([textObj.id], this.objects);
        this.notifySelectionChanged();
        this.callbacks.onRequestTextEdit?.(textObj.id);
      },
      triggerImagePicker: (worldX, worldY) => {
        this.callbacks.onRequestImagePicker?.(worldX, worldY);
      },
      addLaserPoint: (pt) => {
        this.laserPoints.push(pt);
        this.requestRender();
      },
      notifySelectionChanged: () => this.notifySelectionChanged(),
      requestRender: () => this.requestRender(),
      setActiveTool: (tool) => this.setActiveTool(tool),
      isReadOnly: () => this.readOnly,
    };
  }

  private toToolEvent(e: PointerEvent | MouseEvent): ToolPointerEvent {
    const rect = this.canvas?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const world = this.camera.screenToWorld(screenX, screenY);
    const pe = e as PointerEvent;
    return {
      screenX,
      screenY,
      worldX: world.x,
      worldY: world.y,
      button: e.button,
      buttons: e.buttons,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      pressure: typeof pe.pressure === 'number' ? pe.pressure : 0.5,
      pointerType: pe.pointerType || 'mouse',
    };
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.canvas) return;
    if (e.button === 1 || this.isSpacePressed) {
      this.isMiddlePanning = true;
      this.lastPanX = e.clientX;
      this.lastPanY = e.clientY;
      this.canvas.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;
    const te = this.toToolEvent(e);
    this.tools[this.activeToolType].onPointerDown(te, this.createToolContext());
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const world = this.camera.screenToWorld(screenX, screenY);
    this.callbacks.onCursorMove?.(world.x, world.y);

    if (this.isMiddlePanning) {
      const dx = e.clientX - this.lastPanX;
      const dy = e.clientY - this.lastPanY;
      this.lastPanX = e.clientX;
      this.lastPanY = e.clientY;
      this.camera.pan(dx, dy);
      this.callbacks.onViewportChange?.(this.camera.getState());
      this.requestRender();
      return;
    }

    const te = this.toToolEvent(e);
    const tool = this.isSpacePressed ? this.tools.hand : this.tools[this.activeToolType];
    tool.onPointerMove(te, this.createToolContext());
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.isMiddlePanning) {
      this.isMiddlePanning = false;
      if (this.canvas) {
        this.canvas.style.cursor = this.isSpacePressed ? 'grab' : this.tools[this.activeToolType].getCursor();
      }
      return;
    }
    const te = this.toToolEvent(e);
    this.tools[this.activeToolType].onPointerUp(te, this.createToolContext());
  }

  private handleDoubleClick(e: MouseEvent): void {
    const te = this.toToolEvent(e);
    this.tools[this.activeToolType].onDoubleClick?.(te, this.createToolContext());
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    const rect = this.canvas?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;

    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) === 0) {
      const zoomFactor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      this.camera.zoomByFactor(zoomFactor, screenX, screenY);
    } else {
      this.camera.pan(-e.deltaX, -e.deltaY);
    }
    this.callbacks.onViewportChange?.(this.camera.getState());
    this.requestRender();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.isSpacePressed = true;
      if (this.canvas) this.canvas.style.cursor = 'grab';
      return;
    }

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (mod && key === 'c') {
      e.preventDefault();
      this.copySelected();
      return;
    }
    if (mod && key === 'x') {
      e.preventDefault();
      this.cutSelected();
      return;
    }
    if (mod && key === 'v') {
      e.preventDefault();
      this.paste();
      return;
    }
    if (mod && key === 'd') {
      e.preventDefault();
      this.duplicateSelected();
      return;
    }
    if (mod && key === 'a') {
      e.preventDefault();
      this.selectAll();
      return;
    }
    if (mod && key === 's') {
      e.preventDefault();
      this.callbacks.onSaveShortcut?.();
      return;
    }
    if (mod && key === 'g') {
      e.preventDefault();
      if (e.shiftKey) this.ungroupSelected();
      else this.groupSelected();
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.deleteSelected();
      return;
    }

    if (e.key === 'Escape') {
      this.selection.clear();
      this.draftObject = null;
      this.marqueeBounds = null;
      this.notifySelectionChanged();
      this.setActiveTool('select');
      this.requestRender();
      return;
    }

    if (mod || e.altKey) return;

    const toolShortcuts: Record<string, ToolType> = {
      v: 'select',
      h: 'hand',
      p: 'pencil',
      r: 'rectangle',
      u: 'rounded-rectangle',
      c: 'circle',
      o: 'ellipse',
      d: 'diamond',
      l: 'line',
      a: 'arrow',
      t: 'text',
      n: 'sticky-note',
      e: 'eraser',
    };

    if (toolShortcuts[key]) {
      this.setActiveTool(toolShortcuts[key]);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      this.isSpacePressed = false;
      if (this.canvas && !this.isMiddlePanning) {
        this.canvas.style.cursor = this.tools[this.activeToolType].getCursor();
      }
    }
  }
}
