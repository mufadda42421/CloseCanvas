export const SCHEMA_VERSION = 1;

export type ToolType =
  | 'select'
  | 'hand'
  | 'pencil'
  | 'rectangle'
  | 'rounded-rectangle'
  | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'text'
  | 'sticky-note'
  | 'image'
  | 'eraser'
  | 'laser';

export type ObjectType =
  | 'pencil'
  | 'rectangle'
  | 'rounded-rectangle'
  | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'text'
  | 'sticky-note'
  | 'image';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type TextAlign = 'left' | 'center' | 'right';
export type ArrowHeadStyle = 'none' | 'triangle' | 'open';

export interface StrokePoint {
  x: number; // Relative to object's (x, y)
  y: number; // Relative to object's (x, y)
  pressure?: number;
}

export interface CanvasObjectBase {
  id: string;
  type: ObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // radians
  strokeColor: string;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  fillColor: string;
  fillOpacity: number; // 0 to 1
  opacity: number; // 0 to 1
  cornerRadius: number;
  zIndex: number;
  locked: boolean;
  groupId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface PencilObject extends CanvasObjectBase {
  type: 'pencil';
  points: StrokePoint[];
}

export interface ShapeObject extends CanvasObjectBase {
  type: 'rectangle' | 'rounded-rectangle' | 'circle' | 'ellipse' | 'diamond';
  text?: string;
  textColor?: string;
  fontSize?: number;
}

export interface ConnectorObject extends CanvasObjectBase {
  type: 'line' | 'arrow' | 'double-arrow';
  // End point relative to (x, y); start point is (0, 0) relative to (x, y)
  dx: number;
  dy: number;
  arrowStart: ArrowHeadStyle;
  arrowEnd: ArrowHeadStyle;
  arrowSize: number;
}

export interface TextObject extends CanvasObjectBase {
  type: 'text';
  text: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  textDecoration: 'none' | 'underline';
  textAlign: TextAlign;
  textColor: string;
  autoSize: boolean;
}

export interface StickyNoteObject extends CanvasObjectBase {
  type: 'sticky-note';
  text: string;
  noteColor: string;
  fontSize: number;
  textAlign: TextAlign;
  textColor: string;
}

export interface ImageObject extends CanvasObjectBase {
  type: 'image';
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}

export type CanvasObject =
  | PencilObject
  | ShapeObject
  | ConnectorObject
  | TextObject
  | StickyNoteObject
  | ImageObject;

export interface ViewportState {
  x: number; // world coordinate at screen center or top-left
  y: number;
  zoom: number;
}

export interface OpenCanvasDocument {
  schemaVersion: number;
  id: string;
  title: string;
  folderId: string | null;
  objects: CanvasObject[];
  viewport: ViewportState;
  background: string | null; // null = theme default
  thumbnail?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CanvasFolder {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface ToolStyleDefaults {
  strokeColor: string;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  fillColor: string;
  fillOpacity: number;
  cornerRadius: number;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  textDecoration: 'none' | 'underline';
  textAlign: TextAlign;
  textColor: string;
  noteColor: string;
  arrowSize: number;
}

export interface LaserPoint {
  x: number;
  y: number;
  ts: number;
}

export interface RemoteCursor {
  peerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  selectedIds: string[];
  viewport?: ViewportState;
  lastActive: number;
}

const VALID_OBJECT_TYPES = new Set<string>([
  'pencil',
  'rectangle',
  'rounded-rectangle',
  'circle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
  'double-arrow',
  'text',
  'sticky-note',
  'image',
]);

export interface DocumentValidationResult {
  valid: boolean;
  error?: string;
  document?: OpenCanvasDocument;
}

export function validateDocumentSchema(input: unknown): DocumentValidationResult {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Document must be a JSON object.' };
  }
  const raw = input as Record<string, unknown>;
  const schemaVersion = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
  if (schemaVersion < 1 || schemaVersion > SCHEMA_VERSION) {
    return { valid: false, error: `Unsupported schema version: ${schemaVersion}.` };
  }
  if (!Array.isArray(raw.objects)) {
    return { valid: false, error: 'Document is missing a valid "objects" array.' };
  }

  const sanitizedObjects: CanvasObject[] = [];
  for (let i = 0; i < raw.objects.length; i++) {
    const obj = raw.objects[i] as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') {
      return { valid: false, error: `Invalid object at index ${i}.` };
    }
    if (typeof obj.id !== 'string' || !obj.id.trim()) {
      return { valid: false, error: `Object at index ${i} is missing an id.` };
    }
    if (typeof obj.type !== 'string' || !VALID_OBJECT_TYPES.has(obj.type)) {
      return { valid: false, error: `Object "${obj.id}" has unsupported type "${String(obj.type)}".` };
    }
    if (typeof obj.x !== 'number' || !Number.isFinite(obj.x) || typeof obj.y !== 'number' || !Number.isFinite(obj.y)) {
      return { valid: false, error: `Object "${obj.id}" has invalid coordinates.` };
    }
    if (
      typeof obj.width !== 'number' ||
      !Number.isFinite(obj.width) ||
      typeof obj.height !== 'number' ||
      !Number.isFinite(obj.height)
    ) {
      return { valid: false, error: `Object "${obj.id}" has invalid dimensions.` };
    }

    // Safe image src validation (disallow javascript: or non-image data URIs)
    if (obj.type === 'image') {
      if (typeof obj.src !== 'string') {
        return { valid: false, error: `Image object "${obj.id}" is missing src.` };
      }
      const trimmed = obj.src.trim();
      const isSafeDataImage = /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed);
      const isSafeHttp = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
      if (!isSafeDataImage && !isSafeHttp) {
        return { valid: false, error: `Image object "${obj.id}" has an unsupported or unsafe image URI.` };
      }
    }

    sanitizedObjects.push({
      ...(obj as unknown as CanvasObject),
      rotation: typeof obj.rotation === 'number' && Number.isFinite(obj.rotation) ? obj.rotation : 0,
      strokeColor: typeof obj.strokeColor === 'string' ? obj.strokeColor : '#F5F6FA',
      strokeWidth: typeof obj.strokeWidth === 'number' ? Math.max(0, Math.min(40, obj.strokeWidth)) : 2,
      strokeStyle:
        obj.strokeStyle === 'dashed' || obj.strokeStyle === 'dotted' ? obj.strokeStyle : 'solid',
      fillColor: typeof obj.fillColor === 'string' ? obj.fillColor : 'transparent',
      fillOpacity: typeof obj.fillOpacity === 'number' ? Math.max(0, Math.min(1, obj.fillOpacity)) : 1,
      opacity: typeof obj.opacity === 'number' ? Math.max(0, Math.min(1, obj.opacity)) : 1,
      cornerRadius: typeof obj.cornerRadius === 'number' ? Math.max(0, obj.cornerRadius) : 0,
      zIndex: typeof obj.zIndex === 'number' ? obj.zIndex : i,
      locked: Boolean(obj.locked),
      groupId: typeof obj.groupId === 'string' ? obj.groupId : null,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    });
  }

  const vp = (raw.viewport as Record<string, unknown>) || {};
  const viewport: ViewportState = {
    x: typeof vp.x === 'number' && Number.isFinite(vp.x) ? vp.x : 0,
    y: typeof vp.y === 'number' && Number.isFinite(vp.y) ? vp.y : 0,
    zoom: typeof vp.zoom === 'number' && Number.isFinite(vp.zoom) ? Math.max(0.05, Math.min(10, vp.zoom)) : 1,
  };

  const doc: OpenCanvasDocument = {
    schemaVersion: SCHEMA_VERSION,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `doc_${Date.now()}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 120) : 'Untitled Canvas',
    folderId: typeof raw.folderId === 'string' ? raw.folderId : null,
    objects: sanitizedObjects,
    viewport,
    background: typeof raw.background === 'string' ? raw.background : null,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };

  return { valid: true, document: doc };
}
