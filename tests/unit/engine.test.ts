import { describe, expect, it } from 'vitest';
import { Camera } from '../../src/engine/Camera';
import { CanvasEngine } from '../../src/engine/CanvasEngine';
import {
  distanceToSegment,
  getCombinedBounds,
  getObjectAABB,
  rotatePoint,
} from '../../src/engine/Geometry';
import {
  SpatialIndex,
  hitTestObject,
  hitTestSelectionHandles,
  hitTestTopObject,
} from '../../src/engine/HitTesting';
import { DEFAULT_STYLE, ObjectFactory } from '../../src/engine/ObjectFactory';
import { SelectTool } from '../../src/engine/tools/SelectTool';
import type { ToolContext } from '../../src/engine/tools/BaseTool';

describe('Geometry & Camera', () => {
  it('converts screenToWorld and worldToScreen accurately across pan and zoom', () => {
    const cam = new Camera({ x: 100, y: 50, zoom: 2 });
    const world = cam.screenToWorld(300, 250);
    expect(world).toEqual({ x: 100, y: 100 });
    const screen = cam.worldToScreen(world.x, world.y);
    expect(screen).toEqual({ x: 300, y: 250 });
  });

  it('zoomAt preserves the world point under the cursor', () => {
    const cam = new Camera({ x: 0, y: 0, zoom: 1 });
    const before = cam.screenToWorld(400, 300);
    cam.zoomAt(2.5, 400, 300);
    const after = cam.screenToWorld(400, 300);
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
  });

  it('computes rotated AABB and point distance to segment', () => {
    const rect = ObjectFactory.createShape('rectangle', 0, 0, 100, 50, DEFAULT_STYLE, 1);
    rect.rotation = Math.PI / 2;
    const aabb = getObjectAABB(rect);
    expect(aabb.width).toBeCloseTo(50, 3);
    expect(aabb.height).toBeCloseTo(100, 3);

    expect(distanceToSegment({ x: 5, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(10, 5);
    const rotated = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, Math.PI / 2);
    expect(rotated.x).toBeCloseTo(0, 5);
    expect(rotated.y).toBeCloseTo(10, 5);
  });
});

describe('ObjectFactory, HitTesting & SpatialIndex', () => {
  it('creates all object types with normalized properties', () => {
    const rect = ObjectFactory.createShape('rectangle', 10, 20, 120, 80, DEFAULT_STYLE, 1);
    const pencil = ObjectFactory.createPencil(
      [
        { x: 10, y: 10, pressure: 0.4 },
        { x: 50, y: 40, pressure: 0.8 },
      ],
      DEFAULT_STYLE,
      2,
    );
    const arrow = ObjectFactory.createConnector('arrow', 0, 0, 100, 50, DEFAULT_STYLE, 3);
    const text = ObjectFactory.createText(30, 40, 'Hello\nWorld', DEFAULT_STYLE, 4);
    const note = ObjectFactory.createStickyNote(100, 100, DEFAULT_STYLE, 5, 'Note');

    expect(rect.type).toBe('rectangle');
    expect(pencil.points[0]).toEqual({ x: 0, y: 0, pressure: 0.4 });
    expect(pencil.width).toBe(40);
    expect(arrow.arrowEnd).toBe('triangle');
    expect(text.text).toBe('Hello\nWorld');
    expect(note.type).toBe('sticky-note');
  });

  it('performs accurate geometric hit testing and spatial index queries', () => {
    const ellipse = ObjectFactory.createShape('ellipse', 0, 0, 100, 100, DEFAULT_STYLE, 1);
    const diamond = ObjectFactory.createShape('diamond', 200, 0, 100, 100, DEFAULT_STYLE, 2);
    const line = ObjectFactory.createConnector('line', 0, 200, 100, 200, DEFAULT_STYLE, 3);

    expect(hitTestObject(ellipse, { x: 50, y: 50 }, 0)).toBe(true);
    expect(hitTestObject(ellipse, { x: 2, y: 2 }, 0)).toBe(false); // corner outside ellipse
    expect(hitTestObject(diamond, { x: 250, y: 50 }, 0)).toBe(true);
    expect(hitTestObject(diamond, { x: 205, y: 5 }, 0)).toBe(false); // corner outside diamond
    expect(hitTestObject(line, { x: 50, y: 204 }, 6)).toBe(true);

    const index = new SpatialIndex(128);
    index.rebuild([ellipse, diamond, line]);
    expect(index.queryPoint({ x: 250, y: 50 }).has(diamond.id)).toBe(true);
    expect(hitTestTopObject([ellipse, diamond, line], { x: 250, y: 50 }, index)?.id).toBe(diamond.id);
  });

  it('detects selection resize and rotate handles', () => {
    const rect = ObjectFactory.createShape('rectangle', 100, 100, 100, 80, DEFAULT_STYLE, 1);
    const hitSE = hitTestSelectionHandles([rect], { x: 200, y: 180 }, 1);
    expect(hitSE?.handle).toBe('se');
    const hitRot = hitTestSelectionHandles([rect], { x: 150, y: 72 }, 1);
    expect(hitRot?.handle).toBe('rotate');
  });
});

describe('Selection, Moving, Resizing & Undo/Redo', () => {
  it('supports draw, move, resize, style change, delete, undo, and redo', () => {
    const engine = new CanvasEngine();
    const rect = ObjectFactory.createShape('rectangle', 50, 50, 100, 80, DEFAULT_STYLE, 1);

    // 1. Add
    engine.commitTransaction({ added: [rect], removed: [], updated: [] });
    expect(engine.getObjects()).toHaveLength(1);
    expect(engine.history.canUndo()).toBe(true);

    // 2. Select & Move via SelectTool
    const tool = new SelectTool();
    const ctx: ToolContext = {
      camera: engine.camera,
      selection: engine.selection,
      spatialIndex: engine.spatialIndex,
      getObjects: () => engine.getObjects(),
      getStyle: () => engine.getStyle(),
      getNextZIndex: () => engine.getNextZIndex(),
      setDraftObject: () => {},
      setMarqueeBounds: () => {},
      setHoveredId: () => {},
      setCursor: () => {},
      applyLiveUpdate: (objs) => engine.applyRemoteObjects(objs),
      commitTransaction: (entry) => engine.commitTransaction(entry),
      startTextEditing: () => {},
      createTextAt: () => {},
      triggerImagePicker: () => {},
      addLaserPoint: () => {},
      notifySelectionChanged: () => {},
      requestRender: () => {},
      setActiveTool: () => {},
      isReadOnly: () => false,
    };

    tool.onPointerDown(
      {
        screenX: 80,
        screenY: 80,
        worldX: 80,
        worldY: 80,
        button: 0,
        buttons: 1,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );
    tool.onPointerMove(
      {
        screenX: 130,
        screenY: 120,
        worldX: 130,
        worldY: 120,
        button: 0,
        buttons: 1,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );
    tool.onPointerUp(
      {
        screenX: 130,
        screenY: 120,
        worldX: 130,
        worldY: 120,
        button: 0,
        buttons: 0,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );

    expect(engine.getObjects()[0].x).toBe(100);
    expect(engine.getObjects()[0].y).toBe(90);

    // 3. Resize SE handle from (200, 170) -> (240, 200)
    tool.onPointerDown(
      {
        screenX: 200,
        screenY: 170,
        worldX: 200,
        worldY: 170,
        button: 0,
        buttons: 1,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );
    tool.onPointerMove(
      {
        screenX: 240,
        screenY: 200,
        worldX: 240,
        worldY: 200,
        button: 0,
        buttons: 1,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );
    tool.onPointerUp(
      {
        screenX: 240,
        screenY: 200,
        worldX: 240,
        worldY: 200,
        button: 0,
        buttons: 0,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        pressure: 0.5,
        pointerType: 'mouse',
      },
      ctx,
    );

    expect(engine.getObjects()[0].width).toBe(140);
    expect(engine.getObjects()[0].height).toBe(110);

    // 4. Style update & Undo/Redo chain
    engine.updateSelectedObjectsStyle({ strokeColor: '#45D6C5' });
    expect(engine.getObjects()[0].strokeColor).toBe('#45D6C5');

    engine.undo(); // revert style
    expect(engine.getObjects()[0].strokeColor).toBe(DEFAULT_STYLE.strokeColor);

    engine.undo(); // revert resize
    expect(engine.getObjects()[0].width).toBe(100);

    engine.undo(); // revert move
    expect(engine.getObjects()[0].x).toBe(50);

    engine.redo(); // redo move
    expect(engine.getObjects()[0].x).toBe(100);

    // 5. Combined bounds check
    const bounds = getCombinedBounds(engine.getObjects());
    expect(bounds?.minX).toBe(100);
  });

  it('supports grouping, ungrouping, copy/paste, and delete', () => {
    const engine = new CanvasEngine();
    const a = ObjectFactory.createShape('rectangle', 0, 0, 50, 50, DEFAULT_STYLE, 1);
    const b = ObjectFactory.createShape('circle', 100, 0, 50, 50, DEFAULT_STYLE, 2);
    engine.commitTransaction({ added: [a, b], removed: [], updated: [] });

    engine.selectAll();
    engine.groupSelected();
    expect(engine.getObjects()[0].groupId).toBeTruthy();
    expect(engine.getObjects()[0].groupId).toBe(engine.getObjects()[1].groupId);

    engine.copySelected();
    engine.paste();
    expect(engine.getObjects()).toHaveLength(4);

    engine.deleteSelected();
    expect(engine.getObjects()).toHaveLength(2);
    engine.undo();
    expect(engine.getObjects()).toHaveLength(4);
  });
});
