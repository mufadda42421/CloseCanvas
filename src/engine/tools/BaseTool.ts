import type { CanvasObject, LaserPoint, ToolStyleDefaults, ToolType } from '../../types/canvas';
import type { Camera } from '../Camera';
import type { Bounds, Point } from '../Geometry';
import type { HistoryEntry } from '../HistoryManager';
import type { SpatialIndex } from '../HitTesting';
import type { SelectionManager } from '../SelectionManager';

export interface ToolPointerEvent {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  button: number;
  buttons: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  pressure: number;
  pointerType: string;
}

export interface ToolContext {
  camera: Camera;
  selection: SelectionManager;
  spatialIndex: SpatialIndex;
  getObjects: () => CanvasObject[];
  getStyle: () => ToolStyleDefaults;
  getNextZIndex: () => number;
  setDraftObject: (obj: CanvasObject | null) => void;
  setMarqueeBounds: (bounds: Bounds | null) => void;
  setHoveredId: (id: string | null) => void;
  setCursor: (cursor: string) => void;
  applyLiveUpdate: (objects: CanvasObject[]) => void;
  commitTransaction: (entry: HistoryEntry) => void;
  startTextEditing: (objectId: string) => void;
  createTextAt: (worldX: number, worldY: number) => void;
  triggerImagePicker: (worldX: number, worldY: number) => void;
  addLaserPoint: (point: LaserPoint) => void;
  notifySelectionChanged: () => void;
  requestRender: () => void;
  setActiveTool: (tool: ToolType) => void;
  isReadOnly: () => boolean;
}

export interface BaseTool {
  readonly name: ToolType;
  onPointerDown(e: ToolPointerEvent, ctx: ToolContext): void;
  onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void;
  onPointerUp(e: ToolPointerEvent, ctx: ToolContext): void;
  onDoubleClick?(e: ToolPointerEvent, ctx: ToolContext): void;
  getCursor(): string;
}
