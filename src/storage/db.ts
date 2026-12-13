import Dexie, { type Table } from 'dexie';
import { nanoid } from 'nanoid';
import { Camera } from '../engine/Camera';
import { getCombinedBounds } from '../engine/Geometry';
import { Renderer } from '../engine/Renderer';
import {
  SCHEMA_VERSION,
  type CanvasFolder,
  type CanvasObject,
  type OpenCanvasDocument,
} from '../types/canvas';

export interface StoredAsset {
  id: string;
  docId: string;
  mimeType: string;
  dataUrl: string;
  createdAt: number;
}

class OpenCanvasDatabase extends Dexie {
  public documents!: Table<OpenCanvasDocument, string>;
  public folders!: Table<CanvasFolder, string>;
  public assets!: Table<StoredAsset, string>;

  constructor() {
    super('OpenCanvasDB');
    this.version(1).stores({
      documents: 'id, folderId, updatedAt, createdAt, title',
      folders: 'id, name, createdAt',
      assets: 'id, docId, createdAt',
    });
  }
}

export const db = new OpenCanvasDatabase();

export function generateDocumentThumbnail(objects: CanvasObject[], theme: 'dark' | 'light' = 'dark'): string | undefined {
  if (typeof document === 'undefined' || objects.length === 0) return undefined;
  try {
    const width = 320;
    const height = 200;
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const camera = new Camera();
    const bounds = getCombinedBounds(objects);
    if (bounds) {
      camera.zoomToBounds(bounds, width, height, 24);
    }
    const renderer = new Renderer();
    renderer.render(ctx, width, height, 2, camera, objects, {
      theme,
      background: theme === 'dark' ? '#12151D' : '#FFFFFF',
      selectedIds: new Set(),
      hoveredId: null,
      marqueeBounds: null,
      draftObject: null,
      editingObjectId: null,
      laserPoints: [],
      remoteCursors: [],
      showGrid: false,
    });
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

export async function createNewDocument(
  title = 'Untitled Canvas',
  folderId: string | null = null,
  objects: CanvasObject[] = [],
): Promise<OpenCanvasDocument> {
  const now = Date.now();
  const doc: OpenCanvasDocument = {
    schemaVersion: SCHEMA_VERSION,
    id: `doc_${nanoid(10)}`,
    title,
    folderId,
    objects,
    viewport: { x: 0, y: 0, zoom: 1 },
    background: null,
    thumbnail: generateDocumentThumbnail(objects),
    createdAt: now,
    updatedAt: now,
  };
  await db.documents.put(doc);
  return doc;
}

export async function getDocumentById(id: string): Promise<OpenCanvasDocument | undefined> {
  return db.documents.get(id);
}

export async function listDocuments(folderId?: string | null): Promise<OpenCanvasDocument[]> {
  const all = await db.documents.orderBy('updatedAt').reverse().toArray();
  if (folderId === undefined) return all;
  return all.filter((d) => (d.folderId ?? null) === folderId);
}

export async function saveDocument(doc: OpenCanvasDocument): Promise<OpenCanvasDocument> {
  const updated: OpenCanvasDocument = {
    ...doc,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: Date.now(),
    thumbnail: generateDocumentThumbnail(doc.objects) ?? doc.thumbnail,
  };
  await db.documents.put(updated);
  return updated;
}

export async function renameDocument(id: string, title: string): Promise<void> {
  const clean = title.trim().slice(0, 120) || 'Untitled Canvas';
  await db.documents.update(id, { title: clean, updatedAt: Date.now() });
}

export async function moveDocumentToFolder(id: string, folderId: string | null): Promise<void> {
  await db.documents.update(id, { folderId, updatedAt: Date.now() });
}

export async function duplicateDocument(id: string): Promise<OpenCanvasDocument | null> {
  const existing = await db.documents.get(id);
  if (!existing) return null;
  const now = Date.now();
  const copy: OpenCanvasDocument = {
    ...JSON.parse(JSON.stringify(existing)),
    id: `doc_${nanoid(10)}`,
    title: `${existing.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  await db.documents.put(copy);
  return copy;
}

export async function deleteDocument(id: string): Promise<void> {
  await db.transaction('rw', db.documents, db.assets, async () => {
    await db.documents.delete(id);
    await db.assets.where('docId').equals(id).delete();
  });
}

export async function listFolders(): Promise<CanvasFolder[]> {
  return db.folders.orderBy('createdAt').toArray();
}

export async function createFolder(name: string): Promise<CanvasFolder> {
  const now = Date.now();
  const folder: CanvasFolder = {
    id: `fld_${nanoid(8)}`,
    name: name.trim().slice(0, 60) || 'New Folder',
    createdAt: now,
    updatedAt: now,
  };
  await db.folders.put(folder);
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await db.folders.update(id, {
    name: name.trim().slice(0, 60) || 'Untitled Folder',
    updatedAt: Date.now(),
  });
}

export async function deleteFolder(id: string): Promise<void> {
  await db.transaction('rw', db.folders, db.documents, async () => {
    await db.documents.where('folderId').equals(id).modify({ folderId: null });
    await db.folders.delete(id);
  });
}
