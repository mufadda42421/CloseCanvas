import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import * as Y from 'yjs';
import { attachSignalingServer, type SignalingManager } from '../../server/signaling';
import { YjsCanvasBinding } from '../../src/collaboration/YjsCanvasBinding';
import { CanvasEngine } from '../../src/engine/CanvasEngine';
import { DEFAULT_STYLE, ObjectFactory } from '../../src/engine/ObjectFactory';

describe('Yjs Canvas Synchronization & Conflict Merging', () => {
  it('merges concurrent edits to separate properties without overwriting', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const engineA = new CanvasEngine();
    const engineB = new CanvasEngine();

    const bindA = new YjsCanvasBinding(docA, engineA);
    const bindB = new YjsCanvasBinding(docB, engineB);

    docA.on('update', (u, origin) => {
      if (origin !== 'remote') Y.applyUpdate(docB, u, 'remote');
    });
    docB.on('update', (u, origin) => {
      if (origin !== 'remote') Y.applyUpdate(docA, u, 'remote');
    });

    const rect = ObjectFactory.createShape('rectangle', 10, 20, 100, 80, DEFAULT_STYLE, 1);
    engineA.commitTransaction({ added: [rect], removed: [], updated: [] });
    bindA.applyEngineTransaction(engineA.getObjects(), { added: [rect], removed: [], updated: [] });

    expect(engineB.getObjects()).toHaveLength(1);
    expect(engineB.getObjects()[0].id).toBe(rect.id);

    // Concurrent edit while disconnected: A moves x, B changes strokeColor
    docA.off('update', () => {});
    const docA2 = new Y.Doc();
    const docB2 = new Y.Doc();
    Y.applyUpdate(docA2, Y.encodeStateAsUpdate(docA));
    Y.applyUpdate(docB2, Y.encodeStateAsUpdate(docA));

    const mapA = docA2.getMap<Y.Map<unknown>>('objects').get(rect.id)!;
    const mapB = docB2.getMap<Y.Map<unknown>>('objects').get(rect.id)!;
    mapA.set('x', 250);
    mapB.set('strokeColor', '#45D6C5');

    Y.applyUpdate(docA2, Y.encodeStateAsUpdate(docB2));
    Y.applyUpdate(docB2, Y.encodeStateAsUpdate(docA2));

    expect(docA2.getMap<Y.Map<unknown>>('objects').get(rect.id)!.get('x')).toBe(250);
    expect(docA2.getMap<Y.Map<unknown>>('objects').get(rect.id)!.get('strokeColor')).toBe('#45D6C5');
    expect(docB2.getMap<Y.Map<unknown>>('objects').get(rect.id)!.get('x')).toBe(250);

    bindA.destroy();
    bindB.destroy();
  });
});

describe('Signaling Server Room Management, Permissions & Passwords', () => {
  let server: http.Server | null = null;
  let signaling: SignalingManager | null = null;

  afterEach(async () => {
    signaling?.closeAll();
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    server = null;
    signaling = null;
  });

  function startTestServer(): Promise<number> {
    return new Promise((resolve) => {
      server = http.createServer();
      signaling = attachSignalingServer(server, { maxParticipantsPerRoom: 5 });
      server.listen(0, '127.0.0.1', () => {
        const addr = server!.address();
        resolve(typeof addr === 'object' && addr ? addr.port : 0);
      });
    });
  }

  function connectClient(port: number): Promise<{ ws: WebSocket; messages: Array<Record<string, unknown>> }> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      const messages: Array<Record<string, unknown>> = [];
      ws.on('message', (data) => {
        messages.push(JSON.parse(data.toString()) as Record<string, unknown>);
      });
      ws.on('open', () => resolve({ ws, messages }));
      ws.on('error', reject);
    });
  }

  async function waitForMsg(
    messages: Array<Record<string, unknown>>,
    type: string,
  ): Promise<Record<string, unknown>> {
    for (let i = 0; i < 40; i++) {
      const found = messages.find((m) => m.type === type);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`Timed out waiting for message type "${type}"`);
  }

  it('enforces room passwords, view-only permissions, and host kicking', async () => {
    const port = await startTestServer();
    const host = await connectClient(port);
    const guestWrong = await connectClient(port);
    const guestRight = await connectClient(port);

    host.ws.send(
      JSON.stringify({
        type: 'create-or-join',
        roomId: 'ROOM-SECURE-1',
        peerId: 'host_1',
        name: 'Host',
        color: '#8B7CFF',
        password: 'secret-pass',
        defaultPermission: 'view',
      }),
    );
    const hostJoined = await waitForMsg(host.messages, 'room-joined');
    expect(hostJoined.hasPassword).toBe(true);

    // Wrong password rejected
    guestWrong.ws.send(
      JSON.stringify({
        type: 'create-or-join',
        roomId: 'ROOM-SECURE-1',
        peerId: 'guest_bad',
        name: 'Bad',
        createIfMissing: false,
        password: 'wrong',
      }),
    );
    const errMsg = await waitForMsg(guestWrong.messages, 'error');
    expect(errMsg.code).toBe('INVALID_PASSWORD');

    // Correct password joins as view-only
    guestRight.ws.send(
      JSON.stringify({
        type: 'create-or-join',
        roomId: 'ROOM-SECURE-1',
        peerId: 'guest_ok',
        name: 'Alice',
        createIfMissing: false,
        password: 'secret-pass',
      }),
    );
    const guestJoined = await waitForMsg(guestRight.messages, 'room-joined');
    expect((guestJoined.self as { permission: string }).permission).toBe('view');

    // View-only guest cannot push yjs-sync mutation
    guestRight.ws.send(JSON.stringify({ type: 'yjs-sync', update: 'AA==' }));
    const roErr = await waitForMsg(guestRight.messages, 'error');
    expect(roErr.code).toBe('READ_ONLY');

    // Host promotes guest to edit, then kicks
    host.ws.send(JSON.stringify({ type: 'set-permission', targetPeerId: 'guest_ok', permission: 'edit' }));
    const updated = await waitForMsg(guestRight.messages, 'room-updated');
    const alice = (updated.participants as Array<{ peerId: string; permission: string }>).find(
      (p) => p.peerId === 'guest_ok',
    );
    expect(alice?.permission).toBe('edit');

    host.ws.send(JSON.stringify({ type: 'kick-participant', targetPeerId: 'guest_ok' }));
    await waitForMsg(guestRight.messages, 'kicked');

    host.ws.close();
    guestWrong.ws.close();
    guestRight.ws.close();
  });
});
