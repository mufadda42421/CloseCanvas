import { jsPDF } from 'jspdf';
import { Camera } from '../engine/Camera';
import { getCombinedBounds, getConnectorWorldEndpoints, getObjectCenter } from '../engine/Geometry';
import { Renderer, wrapTextLines } from '../engine/Renderer';
import {
  SCHEMA_VERSION,
  validateDocumentSchema,
  type CanvasObject,
  type OpenCanvasDocument,
} from '../types/canvas';

export interface ExportOptions {
  selectedOnly: boolean;
  transparent: boolean;
  backgroundColor: string;
  scale: number;
  theme: 'dark' | 'light';
  padding?: number;
}

function getTargetObjects(allObjects: CanvasObject[], selectedIds: Set<string>, selectedOnly: boolean): CanvasObject[] {
  const list = selectedOnly && selectedIds.size > 0
    ? allObjects.filter((o) => selectedIds.has(o.id))
    : allObjects;
  return [...list].sort((a, b) => a.zIndex - b.zIndex);
}

export function exportToPNGDataUrl(
  allObjects: CanvasObject[],
  selectedIds: Set<string>,
  options: ExportOptions,
): string {
  const objects = getTargetObjects(allObjects, selectedIds, options.selectedOnly);
  const padding = options.padding ?? 48;
  const bounds = getCombinedBounds(objects) ?? {
    minX: 0,
    minY: 0,
    maxX: 800,
    maxY: 600,
    width: 800,
    height: 600,
  };

  const width = Math.max(200, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(200, Math.ceil(bounds.height + padding * 2));
  const scale = Math.max(1, Math.min(4, options.scale || 2));

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas.');

  const camera = new Camera({
    x: -bounds.minX + padding,
    y: -bounds.minY + padding,
    zoom: 1,
  });

  if (options.transparent) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.translate(camera.x, camera.y);
    const renderer = new Renderer();
    for (const obj of objects) {
      renderer.drawObject(ctx, obj, options.theme);
    }
    ctx.restore();
  } else {
    const renderer = new Renderer();
    renderer.render(ctx, width, height, scale, camera, objects, {
      theme: options.theme,
      background: options.backgroundColor,
      selectedIds: new Set(),
      hoveredId: null,
      marqueeBounds: null,
      draftObject: null,
      editingObjectId: null,
      laserPoints: [],
      remoteCursors: [],
      showGrid: false,
    });
  }

  return canvas.toDataURL('image/png');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getDashAttr(strokeStyle: string, strokeWidth: number): string {
  const sw = Math.max(1, strokeWidth);
  if (strokeStyle === 'dashed') return ` stroke-dasharray="${sw * 3.5} ${sw * 2.5}"`;
  if (strokeStyle === 'dotted') return ` stroke-dasharray="${sw * 0.8} ${sw * 2.2}"`;
  return '';
}

export function exportToSVGString(
  allObjects: CanvasObject[],
  selectedIds: Set<string>,
  options: ExportOptions,
): string {
  const objects = getTargetObjects(allObjects, selectedIds, options.selectedOnly);
  const padding = options.padding ?? 48;
  const bounds = getCombinedBounds(objects) ?? {
    minX: 0,
    minY: 0,
    maxX: 800,
    maxY: 600,
    width: 800,
    height: 600,
  };

  const width = Math.max(200, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(200, Math.ceil(bounds.height + padding * 2));
  const offsetX = -bounds.minX + padding;
  const offsetY = -bounds.minY + padding;

  const elements: string[] = [];

  if (!options.transparent) {
    elements.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(options.backgroundColor)}" />`);
  }

  const measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const measureCtx = measureCanvas?.getContext('2d') ?? null;

  for (const obj of objects) {
    const center = getObjectCenter(obj);
    const rotDeg = (obj.rotation * 180) / Math.PI;
    const transform =
      obj.rotation && obj.type !== 'line' && obj.type !== 'arrow' && obj.type !== 'double-arrow'
        ? ` transform="rotate(${rotDeg.toFixed(2)} ${(center.x + offsetX).toFixed(2)} ${(center.y + offsetY).toFixed(2)})"`
        : '';

    const ox = obj.x + offsetX;
    const oy = obj.y + offsetY;
    const fill = obj.fillColor && obj.fillColor !== 'transparent' ? obj.fillColor : 'none';
    const fillOpacity = fill === 'none' ? 0 : obj.fillOpacity;
    const stroke = obj.strokeWidth > 0 && obj.strokeColor !== 'transparent' ? obj.strokeColor : 'none';
    const dash = getDashAttr(obj.strokeStyle, obj.strokeWidth);
    const opacityAttr = obj.opacity < 1 ? ` opacity="${obj.opacity}"` : '';

    if (obj.type === 'rectangle' || obj.type === 'rounded-rectangle') {
      const rx = obj.type === 'rounded-rectangle' ? Math.min(obj.cornerRadius || 12, obj.width / 2, obj.height / 2) : 0;
      elements.push(
        `<g${transform}${opacityAttr}><rect x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${obj.width.toFixed(2)}" height="${obj.height.toFixed(2)}" rx="${rx.toFixed(2)}" fill="${escapeXml(fill)}" fill-opacity="${fillOpacity}" stroke="${escapeXml(stroke)}" stroke-width="${obj.strokeWidth}"${dash} />${renderShapeSvgText(obj, ox, oy, measureCtx)}</g>`,
      );
    } else if (obj.type === 'circle' || obj.type === 'ellipse') {
      const cx = ox + obj.width / 2;
      const cy = oy + obj.height / 2;
      elements.push(
        `<g${transform}${opacityAttr}><ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${Math.max(1, obj.width / 2).toFixed(2)}" ry="${Math.max(1, obj.height / 2).toFixed(2)}" fill="${escapeXml(fill)}" fill-opacity="${fillOpacity}" stroke="${escapeXml(stroke)}" stroke-width="${obj.strokeWidth}"${dash} />${renderShapeSvgText(obj, ox, oy, measureCtx)}</g>`,
      );
    } else if (obj.type === 'diamond') {
      const cx = ox + obj.width / 2;
      const cy = oy + obj.height / 2;
      const pts = `${cx.toFixed(2)},${oy.toFixed(2)} ${(ox + obj.width).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(oy + obj.height).toFixed(2)} ${ox.toFixed(2)},${cy.toFixed(2)}`;
      elements.push(
        `<g${transform}${opacityAttr}><polygon points="${pts}" fill="${escapeXml(fill)}" fill-opacity="${fillOpacity}" stroke="${escapeXml(stroke)}" stroke-width="${obj.strokeWidth}"${dash} />${renderShapeSvgText(obj, ox, oy, measureCtx)}</g>`,
      );
    } else if (obj.type === 'pencil') {
      if (obj.points.length > 0) {
        const d = obj.points
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(ox + p.x).toFixed(2)} ${(oy + p.y).toFixed(2)}`)
          .join(' ');
        elements.push(
          `<path${transform}${opacityAttr} d="${d}" fill="none" stroke="${escapeXml(obj.strokeColor)}" stroke-width="${obj.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dash} />`,
        );
      }
    } else if (obj.type === 'line' || obj.type === 'arrow' || obj.type === 'double-arrow') {
      const { start, end } = getConnectorWorldEndpoints(obj);
      const sx = start.x + offsetX;
      const sy = start.y + offsetY;
      const ex = end.x + offsetX;
      const ey = end.y + offsetY;
      const angle = Math.atan2(ey - sy, ex - sx);
      const size = obj.arrowSize || 12;
      const spread = Math.PI / 6.5;

      let arrows = '';
      const buildArrowPoly = (tipX: number, tipY: number, ang: number) => {
        const x1 = tipX - size * Math.cos(ang - spread);
        const y1 = tipY - size * Math.sin(ang - spread);
        const x2 = tipX - size * Math.cos(ang + spread);
        const y2 = tipY - size * Math.sin(ang + spread);
        return `<polygon points="${x1.toFixed(2)},${y1.toFixed(2)} ${tipX.toFixed(2)},${tipY.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}" fill="${escapeXml(obj.strokeColor)}" />`;
      };
      if (obj.arrowEnd !== 'none') arrows += buildArrowPoly(ex, ey, angle);
      if (obj.arrowStart !== 'none') arrows += buildArrowPoly(sx, sy, angle + Math.PI);

      elements.push(
        `<g${opacityAttr}><line x1="${sx.toFixed(2)}" y1="${sy.toFixed(2)}" x2="${ex.toFixed(2)}" y2="${ey.toFixed(2)}" stroke="${escapeXml(obj.strokeColor)}" stroke-width="${obj.strokeWidth}" stroke-linecap="round"${dash} />${arrows}</g>`,
      );
    } else if (obj.type === 'text') {
      const lines = obj.text.split('\n');
      const lineH = obj.fontSize * 1.35;
      const anchor = obj.textAlign === 'center' ? 'middle' : obj.textAlign === 'right' ? 'end' : 'start';
      const anchorX =
        obj.textAlign === 'center' ? ox + obj.width / 2 : obj.textAlign === 'right' ? ox + obj.width : ox;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${anchorX.toFixed(2)}" y="${(oy + obj.fontSize + idx * lineH).toFixed(2)}">${escapeXml(line || ' ')}</tspan>`,
        )
        .join('');
      elements.push(
        `<text${transform}${opacityAttr} fill="${escapeXml(obj.textColor)}" font-family="DM Sans, sans-serif" font-size="${obj.fontSize}" font-weight="${obj.fontWeight}" font-style="${obj.fontStyle}" text-decoration="${obj.textDecoration}" text-anchor="${anchor}">${tspans}</text>`,
      );
    } else if (obj.type === 'sticky-note') {
      const pad = 16;
      const lines = measureCtx
        ? wrapTextLines(measureCtx, obj.text, Math.max(20, obj.width - pad * 2))
        : obj.text.split('\n');
      const lineH = obj.fontSize * 1.38;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${(ox + pad).toFixed(2)}" y="${(oy + pad + obj.fontSize + idx * lineH).toFixed(2)}">${escapeXml(line || ' ')}</tspan>`,
        )
        .join('');
      elements.push(
        `<g${transform}${opacityAttr}><rect x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${obj.width.toFixed(2)}" height="${obj.height.toFixed(2)}" rx="${obj.cornerRadius || 10}" fill="${escapeXml(obj.noteColor)}" stroke="rgba(0,0,0,0.12)" stroke-width="1" /><text fill="${escapeXml(obj.textColor)}" font-family="DM Sans, sans-serif" font-size="${obj.fontSize}" font-weight="500">${tspans}</text></g>`,
      );
    } else if (obj.type === 'image') {
      elements.push(
        `<image${transform}${opacityAttr} href="${escapeXml(obj.src)}" x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${obj.width.toFixed(2)}" height="${obj.height.toFixed(2)}" preserveAspectRatio="none" />`,
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${elements.join('\n  ')}
</svg>`;
}

function renderShapeSvgText(
  obj: CanvasObject & { text?: string; textColor?: string; fontSize?: number },
  ox: number,
  oy: number,
  measureCtx: CanvasRenderingContext2D | null,
): string {
  if (!obj.text || !obj.text.trim()) return '';
  const fontSize = obj.fontSize || 15;
  const lines = measureCtx
    ? wrapTextLines(measureCtx, obj.text, Math.max(24, obj.width - 20))
    : obj.text.split('\n');
  const lineH = fontSize * 1.3;
  const totalH = lines.length * lineH;
  const startY = oy + obj.height / 2 - totalH / 2 + fontSize * 0.9;
  const cx = ox + obj.width / 2;
  const color = obj.textColor || obj.strokeColor || '#F5F6FA';
  return `<text fill="${escapeXml(color)}" font-family="DM Sans, sans-serif" font-size="${fontSize}" font-weight="500" text-anchor="middle">${lines
    .map((l, i) => `<tspan x="${cx.toFixed(2)}" y="${(startY + i * lineH).toFixed(2)}">${escapeXml(l)}</tspan>`)
    .join('')}</text>`;
}

export function exportToJSONString(doc: OpenCanvasDocument, selectedOnly = false, selectedIds?: Set<string>): string {
  const objects =
    selectedOnly && selectedIds && selectedIds.size > 0
      ? doc.objects.filter((o) => selectedIds.has(o.id))
      : doc.objects;

  const payload: OpenCanvasDocument = {
    schemaVersion: SCHEMA_VERSION,
    id: doc.id,
    title: doc.title,
    folderId: doc.folderId,
    objects,
    viewport: doc.viewport,
    background: doc.background,
    createdAt: doc.createdAt,
    updatedAt: Date.now(),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportToPDFBlob(
  allObjects: CanvasObject[],
  selectedIds: Set<string>,
  options: ExportOptions,
): Blob {
  const objects = getTargetObjects(allObjects, selectedIds, options.selectedOnly);
  const padding = options.padding ?? 48;
  const bounds = getCombinedBounds(objects) ?? {
    minX: 0,
    minY: 0,
    maxX: 800,
    maxY: 600,
    width: 800,
    height: 600,
  };
  const width = Math.max(200, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(200, Math.ceil(bounds.height + padding * 2));

  const pngDataUrl = exportToPNGDataUrl(allObjects, selectedIds, {
    ...options,
    transparent: false,
    scale: Math.max(2, options.scale || 2),
  });

  const orientation = width >= height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: [width, height],
  });
  pdf.addImage(pngDataUrl, 'PNG', 0, 0, width, height);
  return pdf.output('blob');
}

export function parseAndValidateImportedJSON(jsonText: string) {
  try {
    const parsed = JSON.parse(jsonText);
    return validateDocumentSchema(parsed);
  } catch {
    return { valid: false, error: 'The selected file is not valid JSON.' };
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadTextOrBlob(content: string | Blob, filename: string, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
