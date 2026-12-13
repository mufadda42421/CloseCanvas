import { nanoid } from 'nanoid';
import type {
  CanvasObject,
  ConnectorObject,
  ImageObject,
  PencilObject,
  ShapeObject,
  StickyNoteObject,
  StrokePoint,
  TextObject,
  ToolStyleDefaults,
} from '../types/canvas';

export const DEFAULT_STYLE: ToolStyleDefaults = {
  strokeColor: '#E5E7EB',
  strokeWidth: 2.5,
  strokeStyle: 'solid',
  fillColor: '#8B7CFF',
  fillOpacity: 0.14,
  cornerRadius: 12,
  fontSize: 18,
  fontWeight: 'normal',
  fontStyle: 'normal',
  textDecoration: 'none',
  textAlign: 'left',
  textColor: '#F5F6FA',
  noteColor: '#FDE68A',
  arrowSize: 12,
};

export const STICKY_NOTE_COLORS = [
  { name: 'Amber', bg: '#FDE68A', text: '#1F2937' },
  { name: 'Mint', bg: '#A7F3D0', text: '#064E3B' },
  { name: 'Sky', bg: '#BAE6FD', text: '#0C4A6E' },
  { name: 'Lavender', bg: '#DDD6FE', text: '#3B0764' },
  { name: 'Coral', bg: '#FECDD3', text: '#881337' },
];

export class ObjectFactory {
  public static createShape(
    type: ShapeObject['type'],
    x: number,
    y: number,
    width: number,
    height: number,
    style: ToolStyleDefaults,
    zIndex: number,
  ): ShapeObject {
    const now = Date.now();
    return {
      id: nanoid(10),
      type,
      x,
      y,
      width,
      height,
      rotation: 0,
      strokeColor: style.strokeColor,
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      fillColor: style.fillColor,
      fillOpacity: style.fillOpacity,
      opacity: 1,
      cornerRadius: type === 'rounded-rectangle' ? Math.max(8, style.cornerRadius) : 0,
      zIndex,
      locked: false,
      groupId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static createPencil(
    pointsWorld: StrokePoint[],
    style: ToolStyleDefaults,
    zIndex: number,
  ): PencilObject {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pointsWorld) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = 1;
      maxY = 1;
    }
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const normalizedPoints: StrokePoint[] = pointsWorld.map((p) => ({
      x: p.x - minX,
      y: p.y - minY,
      pressure: p.pressure,
    }));

    const now = Date.now();
    return {
      id: nanoid(10),
      type: 'pencil',
      x: minX,
      y: minY,
      width,
      height,
      rotation: 0,
      strokeColor: style.strokeColor,
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      fillColor: 'transparent',
      fillOpacity: 0,
      opacity: 1,
      cornerRadius: 0,
      zIndex,
      locked: false,
      groupId: null,
      points: normalizedPoints,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static createConnector(
    type: ConnectorObject['type'],
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    style: ToolStyleDefaults,
    zIndex: number,
  ): ConnectorObject {
    const now = Date.now();
    const dx = x2 - x1;
    const dy = y2 - y1;
    return {
      id: nanoid(10),
      type,
      x: x1,
      y: y1,
      width: Math.abs(dx),
      height: Math.abs(dy),
      dx,
      dy,
      rotation: 0,
      strokeColor: style.strokeColor,
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      fillColor: 'transparent',
      fillOpacity: 0,
      opacity: 1,
      cornerRadius: 0,
      arrowStart: type === 'double-arrow' ? 'triangle' : 'none',
      arrowEnd: type === 'arrow' || type === 'double-arrow' ? 'triangle' : 'none',
      arrowSize: style.arrowSize,
      zIndex,
      locked: false,
      groupId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static createText(
    x: number,
    y: number,
    text: string,
    style: ToolStyleDefaults,
    zIndex: number,
  ): TextObject {
    const now = Date.now();
    const lines = text.split('\n');
    const maxLen = Math.max(6, ...lines.map((l) => l.length));
    const estWidth = Math.max(120, maxLen * style.fontSize * 0.62);
    const estHeight = Math.max(style.fontSize * 1.4, lines.length * style.fontSize * 1.35);

    return {
      id: nanoid(10),
      type: 'text',
      x,
      y,
      width: estWidth,
      height: estHeight,
      rotation: 0,
      strokeColor: 'transparent',
      strokeWidth: 0,
      strokeStyle: 'solid',
      fillColor: 'transparent',
      fillOpacity: 0,
      opacity: 1,
      cornerRadius: 0,
      text,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontStyle: style.fontStyle,
      textDecoration: style.textDecoration,
      textAlign: style.textAlign,
      textColor: style.textColor,
      autoSize: true,
      zIndex,
      locked: false,
      groupId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static createStickyNote(
    x: number,
    y: number,
    style: ToolStyleDefaults,
    zIndex: number,
    text = 'Double-click to edit',
  ): StickyNoteObject {
    const now = Date.now();
    const palette = STICKY_NOTE_COLORS.find((c) => c.bg === style.noteColor) ?? STICKY_NOTE_COLORS[0];
    return {
      id: nanoid(10),
      type: 'sticky-note',
      x,
      y,
      width: 210,
      height: 180,
      rotation: 0,
      strokeColor: 'rgba(0,0,0,0.12)',
      strokeWidth: 1,
      strokeStyle: 'solid',
      fillColor: palette.bg,
      fillOpacity: 1,
      opacity: 1,
      cornerRadius: 10,
      text,
      noteColor: palette.bg,
      fontSize: 16,
      textAlign: 'left',
      textColor: palette.text,
      zIndex,
      locked: false,
      groupId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static createImage(
    x: number,
    y: number,
    width: number,
    height: number,
    src: string,
    naturalWidth: number,
    naturalHeight: number,
    zIndex: number,
  ): ImageObject {
    const now = Date.now();
    return {
      id: nanoid(10),
      type: 'image',
      x,
      y,
      width,
      height,
      rotation: 0,
      strokeColor: 'transparent',
      strokeWidth: 0,
      strokeStyle: 'solid',
      fillColor: 'transparent',
      fillOpacity: 0,
      opacity: 1,
      cornerRadius: 6,
      src,
      naturalWidth,
      naturalHeight,
      zIndex,
      locked: false,
      groupId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public static cloneWithNewIds(objects: CanvasObject[], offset = 24, startZ = 0): CanvasObject[] {
    const groupMap = new Map<string, string>();
    const now = Date.now();
    return objects.map((obj, idx) => {
      let nextGroupId = obj.groupId ?? null;
      if (nextGroupId) {
        if (!groupMap.has(nextGroupId)) {
          groupMap.set(nextGroupId, nanoid(8));
        }
        nextGroupId = groupMap.get(nextGroupId)!;
      }
      return {
        ...JSON.parse(JSON.stringify(obj)),
        id: nanoid(10),
        x: obj.x + offset,
        y: obj.y + offset,
        groupId: nextGroupId,
        zIndex: startZ + idx,
        createdAt: now,
        updatedAt: now,
      };
    });
  }
}
