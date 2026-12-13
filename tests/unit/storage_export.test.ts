import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportToJSONString,
  exportToSVGString,
  parseAndValidateImportedJSON,
} from '../../src/export/exportUtils';
import { DEFAULT_STYLE, ObjectFactory } from '../../src/engine/ObjectFactory';
import {
  createFolder,
  createNewDocument,
  db,
  deleteDocument,
  duplicateDocument,
  getDocumentById,
  listDocuments,
  moveDocumentToFolder,
  saveDocument,
} from '../../src/storage/db';
import { CANVAS_TEMPLATES } from '../../src/templates/templates';
import { validateDocumentSchema } from '../../src/types/canvas';

describe('IndexedDB Persistence (Dexie)', () => {
  beforeEach(async () => {
    await db.documents.clear();
    await db.folders.clear();
    await db.assets.clear();
  });

  it('creates, saves, retrieves, duplicates, organizes into folders, and deletes documents', async () => {
    const folder = await createFolder('Architecture');
    const doc = await createNewDocument('System Map', folder.id);
    const rect = ObjectFactory.createShape('rectangle', 10, 20, 140, 80, DEFAULT_STYLE, 1);

    await saveDocument({ ...doc, objects: [rect] });
    const loaded = await getDocumentById(doc.id);
    expect(loaded?.objects).toHaveLength(1);
    expect(loaded?.folderId).toBe(folder.id);

    const copy = await duplicateDocument(doc.id);
    expect(copy?.title).toBe('System Map (Copy)');

    await moveDocumentToFolder(copy!.id, null);
    const allInFolder = await listDocuments(folder.id);
    expect(allInFolder).toHaveLength(1);

    await deleteDocument(doc.id);
    expect(await getDocumentById(doc.id)).toBeUndefined();
  });
});

describe('Document Validation, Export & Templates', () => {
  it('exports valid vector SVG and round-trips JSON safely', async () => {
    const doc = await createNewDocument('Export Test');
    const rect = ObjectFactory.createShape('rounded-rectangle', 10, 20, 150, 90, DEFAULT_STYLE, 1);
    const arrow = ObjectFactory.createConnector('arrow', 160, 65, 260, 65, DEFAULT_STYLE, 2);
    const txt = ObjectFactory.createText(20, 30, 'Node A & B', DEFAULT_STYLE, 3);
    const objects = [rect, arrow, txt];

    const svg = exportToSVGString(objects, new Set(), {
      selectedOnly: false,
      transparent: false,
      backgroundColor: '#0B0D12',
      scale: 2,
      theme: 'dark',
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('<rect');
    expect(svg).toContain('<line');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('Node A &amp; B');

    const json = exportToJSONString({ ...doc, objects });
    const parsed = parseAndValidateImportedJSON(json);
    expect(parsed.valid).toBe(true);
    expect(parsed.document?.objects).toHaveLength(3);
  });

  it('rejects malformed documents and unsafe javascript: image URIs', () => {
    expect(validateDocumentSchema(null).valid).toBe(false);
    expect(validateDocumentSchema({ schemaVersion: 99, objects: [] }).valid).toBe(false);
    const unsafe = validateDocumentSchema({
      schemaVersion: 1,
      objects: [
        {
          id: 'img1',
          type: 'image',
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          src: 'javascript:alert(1)',
        },
      ],
    });
    expect(unsafe.valid).toBe(false);
  });

  it('provides all 10 valid editable templates', () => {
    expect(CANVAS_TEMPLATES).toHaveLength(10);
    for (const tpl of CANVAS_TEMPLATES) {
      const objs = tpl.buildObjects();
      expect(objs.length).toBeGreaterThan(2);
      const check = validateDocumentSchema({ schemaVersion: 1, objects: objs });
      expect(check.valid).toBe(true);
    }
  });
});
