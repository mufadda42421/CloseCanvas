import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import crypto from 'node:crypto';

export type RoomAccessMode = 'anyone' | 'invite';
export type ParticipantPermission = 'edit' | 'view';

export interface ParticipantInfo {
  peerId: string;
  name: string;
  color: string;
  role: 'host' | 'guest';
  permission: ParticipantPermission;
  joinedAt: number;
}

interface RoomPeer {
  ws: WebSocket;
  info: ParticipantInfo;
}

interface RoomState {
  roomId: string;
  hostPeerId: string;
  accessMode: RoomAccessMode;
  defaultPermission: ParticipantPermission;
  passwordSalt: string | null;
  passwordHash: string | null;
  inviteToken: string;
  maxParticipants: number;
  peers: Map<string, RoomPeer>;
  pendingRequests: Map<string, { ws: WebSocket; peerId: string; name: string; color: string }>;
  createdAt: number;
  lastActiveAt: number;
  cleanupTimer: NodeJS.Timeout | null;
}

export interface SignalingServerOptions {
  allowedOrigins?: string[];
  maxParticipantsPerRoom?: number;
  idleRoomTtlMs?: number;
}

interface RateLimitBucket {
  tokens: number;
  lastRefill: number;
}

const ROOM_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const PEER_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = hashPassword(password, salt);
  const aBuf = Buffer.from(actual, 'hex');
  const bBuf = Buffer.from(expectedHash, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function sanitizeName(name: unknown): string {
  if (typeof name !== 'string') return 'Anonymous';
  const cleaned = name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 40);
  return cleaned || 'Anonymous';
}

function sanitizeColor(color: unknown): string {
  if (typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color)) {
    return color;
  }
  return '#8B7CFF';
}

function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin) return true; // Non-browser clients / unit tests
  if (allowedOrigins.length > 0) {
    return allowedOrigins.includes(origin);
  }
  try {
    const parsed = new URL(origin);
    const hostname = parsed.hostname;
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname.endsWith('.local') ||
      /^192\.168\.\d+\.\d+$/.test(hostname) ||
      /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname)
    ) {
      return true;
    }
    if (hostHeader) {
      const reqHost = hostHeader.split(':')[0];
      if (reqHost === hostname) return true;
    }
    if (hostname.endsWith('.run.app')) return true;
  } catch {
    return false;
  }
  return false;
}

export class SignalingManager {
  public wss: WebSocketServer;
  private rooms = new Map<string, RoomState>();
  private maxParticipants: number;
  private idleRoomTtlMs: number;
  private allowedOrigins: string[];
  private ipBuckets = new Map<string, RateLimitBucket>();

  constructor(server: HttpServer, options: SignalingServerOptions = {}) {
    this.maxParticipants = options.maxParticipantsPerRoom ?? 10;
    this.idleRoomTtlMs = options.idleRoomTtlMs ?? 5 * 60 * 1000;
    this.allowedOrigins = options.allowedOrigins ?? [];

    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: MAX_PAYLOAD_BYTES,
    });

    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        // Ignore non-/ws upgrades (e.g. Vite HMR if enabled)
        return;
      }

      if (!isOriginAllowed(req.headers.origin, req.headers.host, this.allowedOrigins)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      const clientIp = req.socket.remoteAddress || 'unknown';
      if (!this.consumeIpToken(clientIp)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss.handleUpgrade(req, socket, head, (ws) => {
        this.wss.emit('connection', ws, req);
      });
    });

    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public closeAll(): void {
    for (const room of this.rooms.values()) {
      if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    }
    this.rooms.clear();
    this.wss.close();
  }

  private consumeIpToken(ip: string): boolean {
    const now = Date.now();
    let bucket = this.ipBuckets.get(ip);
    if (!bucket) {
      bucket = { tokens: 20, lastRefill: now };
      this.ipBuckets.set(ip, bucket);
    }
    const elapsedSec = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(20, bucket.tokens + elapsedSec * 5);
    bucket.lastRefill = now;
    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }

  private send(ws: WebSocket, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private broadcastRoom(room: RoomState, payload: Record<string, unknown>, excludePeerId?: string): void {
    const encoded = JSON.stringify(payload);
    for (const [peerId, peer] of room.peers) {
      if (peerId !== excludePeerId && peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(encoded);
      }
    }
  }

  private scheduleRoomCleanup(room: RoomState): void {
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    if (room.peers.size === 0) {
      room.cleanupTimer = setTimeout(() => {
        const current = this.rooms.get(room.roomId);
        if (current && current.peers.size === 0) {
          this.rooms.delete(room.roomId);
        }
      }, this.idleRoomTtlMs);
    }
  }

  private handleConnection(ws: WebSocket, _req: IncomingMessage): void {
    let currentRoomId: string | null = null;
    let currentPeerId: string | null = null;

    const msgBucket: RateLimitBucket = { tokens: 120, lastRefill: Date.now() };

    const consumeMsgToken = (): boolean => {
      const now = Date.now();
      const elapsedSec = (now - msgBucket.lastRefill) / 1000;
      msgBucket.tokens = Math.min(120, msgBucket.tokens + elapsedSec * 60);
      msgBucket.lastRefill = now;
      if (msgBucket.tokens < 1) return false;
      msgBucket.tokens -= 1;
      return true;
    };

    const leaveCurrentRoom = () => {
      if (!currentRoomId || !currentPeerId) return;
      const room = this.rooms.get(currentRoomId);
      if (!room) {
        currentRoomId = null;
        currentPeerId = null;
        return;
      }

      room.pendingRequests.delete(currentPeerId);
      const removed = room.peers.delete(currentPeerId);
      if (removed) {
        this.broadcastRoom(room, {
          type: 'peer-left',
          peerId: currentPeerId,
        });

        // Promote next peer to host if host left and peers remain
        if (room.hostPeerId === currentPeerId && room.peers.size > 0) {
          const nextHost = room.peers.values().next().value as RoomPeer;
          room.hostPeerId = nextHost.info.peerId;
          nextHost.info.role = 'host';
          nextHost.info.permission = 'edit';
          this.broadcastRoom(room, {
            type: 'room-updated',
            hostPeerId: room.hostPeerId,
            accessMode: room.accessMode,
            defaultPermission: room.defaultPermission,
            hasPassword: Boolean(room.passwordHash),
            participants: Array.from(room.peers.values()).map((p) => p.info),
          });
        }
        this.scheduleRoomCleanup(room);
      }

      currentRoomId = null;
      currentPeerId = null;
    };

    ws.on('message', (raw) => {
      if (!consumeMsgToken()) {
        this.send(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Too many messages sent.' });
        ws.close(1008, 'Rate limit exceeded');
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        this.send(ws, { type: 'error', code: 'INVALID_JSON', message: 'Invalid message format.' });
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'ping') {
        this.send(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'create-or-join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        const peerId = typeof msg.peerId === 'string' ? msg.peerId.trim() : '';
        if (!ROOM_ID_REGEX.test(roomId) || !PEER_ID_REGEX.test(peerId)) {
          this.send(ws, { type: 'error', code: 'INVALID_ID', message: 'Invalid room or participant ID.' });
          return;
        }

        const name = sanitizeName(msg.name);
        const color = sanitizeColor(msg.color);
        const createIfMissing = msg.createIfMissing !== false;
        const requestedAccessMode: RoomAccessMode = msg.accessMode === 'invite' ? 'invite' : 'anyone';
        const requestedDefaultPerm: ParticipantPermission = msg.defaultPermission === 'view' ? 'view' : 'edit';
        const password = typeof msg.password === 'string' ? msg.password : '';
        const inviteToken = typeof msg.inviteToken === 'string' ? msg.inviteToken : '';

        // Leave previous room if any
        leaveCurrentRoom();

        let room = this.rooms.get(roomId);
        if (!room) {
          if (!createIfMissing) {
            this.send(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Collaboration room not found or expired.' });
            return;
          }
          const salt = password ? crypto.randomBytes(16).toString('hex') : null;
          const hash = password && salt ? hashPassword(password, salt) : null;
          room = {
            roomId,
            hostPeerId: peerId,
            accessMode: requestedAccessMode,
            defaultPermission: requestedDefaultPerm,
            passwordSalt: salt,
            passwordHash: hash,
            inviteToken: crypto.randomBytes(12).toString('hex'),
            maxParticipants: this.maxParticipants,
            peers: new Map(),
            pendingRequests: new Map(),
            createdAt: Date.now(),
            lastActiveAt: Date.now(),
            cleanupTimer: null,
          };
          this.rooms.set(roomId, room);
        } else {
          // Joining existing room
          if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
            room.cleanupTimer = null;
          }

          if (room.peers.size >= room.maxParticipants && !room.peers.has(peerId)) {
            this.send(ws, {
              type: 'error',
              code: 'ROOM_FULL',
              message: `Room reached mesh capacity (${room.maxParticipants} participants).`,
            });
            return;
          }

          // Password check
          if (room.passwordHash && room.passwordSalt) {
            if (!password) {
              this.send(ws, {
                type: 'password-required',
                roomId,
                message: 'This room is protected with a password.',
              });
              return;
            }
            if (!verifyPassword(password, room.passwordSalt, room.passwordHash)) {
              this.send(ws, {
                type: 'error',
                code: 'INVALID_PASSWORD',
                message: 'Incorrect room password.',
              });
              return;
            }
          }

          // Invite-only check (unless host reconnecting with same peerId or presenting valid inviteToken)
          if (
            room.accessMode === 'invite' &&
            peerId !== room.hostPeerId &&
            inviteToken !== room.inviteToken
          ) {
            const hostPeer = room.peers.get(room.hostPeerId);
            if (!hostPeer || hostPeer.ws.readyState !== WebSocket.OPEN) {
              this.send(ws, {
                type: 'error',
                code: 'INVITE_REQUIRED',
                message: 'Room is invite-only and the host is currently offline.',
              });
              return;
            }
            currentRoomId = roomId;
            currentPeerId = peerId;
            room.pendingRequests.set(peerId, { ws, peerId, name, color });
            this.send(ws, { type: 'waiting-approval', roomId });
            this.send(hostPeer.ws, {
              type: 'join-request',
              peerId,
              name,
              color,
            });
            return;
          }
        }

        const isHost = room.hostPeerId === peerId || room.peers.size === 0;
        if (isHost) {
          room.hostPeerId = peerId;
        }

        const participant: ParticipantInfo = {
          peerId,
          name,
          color,
          role: isHost ? 'host' : 'guest',
          permission: isHost ? 'edit' : room.defaultPermission,
          joinedAt: Date.now(),
        };

        currentRoomId = roomId;
        currentPeerId = peerId;
        room.lastActiveAt = Date.now();
        room.peers.set(peerId, { ws, info: participant });

        const existingPeers = Array.from(room.peers.values())
          .map((p) => p.info)
          .filter((p) => p.peerId !== peerId);

        this.send(ws, {
          type: 'room-joined',
          roomId,
          peerId,
          hostPeerId: room.hostPeerId,
          accessMode: room.accessMode,
          defaultPermission: room.defaultPermission,
          hasPassword: Boolean(room.passwordHash),
          inviteToken: isHost ? room.inviteToken : undefined,
          self: participant,
          peers: existingPeers,
          maxParticipants: room.maxParticipants,
        });

        this.broadcastRoom(
          room,
          {
            type: 'peer-joined',
            peer: participant,
          },
          peerId,
        );
        return;
      }

      if (!currentRoomId || !currentPeerId) return;
      const room = this.rooms.get(currentRoomId);
      if (!room) return;
      room.lastActiveAt = Date.now();
      const selfPeer = room.peers.get(currentPeerId);

      // Host approval for invite-only rooms
      if (type === 'approve-join' || type === 'reject-join') {
        if (currentPeerId !== room.hostPeerId) return;
        const targetId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
        const pending = room.pendingRequests.get(targetId);
        if (!pending) return;
        room.pendingRequests.delete(targetId);

        if (type === 'reject-join') {
          this.send(pending.ws, {
            type: 'error',
            code: 'JOIN_REJECTED',
            message: 'The host declined your request to join.',
          });
          return;
        }

        if (room.peers.size >= room.maxParticipants) {
          this.send(pending.ws, {
            type: 'error',
            code: 'ROOM_FULL',
            message: 'Room is full.',
          });
          return;
        }

        const participant: ParticipantInfo = {
          peerId: pending.peerId,
          name: pending.name,
          color: pending.color,
          role: 'guest',
          permission: room.defaultPermission,
          joinedAt: Date.now(),
        };
        room.peers.set(pending.peerId, { ws: pending.ws, info: participant });

        const existingPeers = Array.from(room.peers.values())
          .map((p) => p.info)
          .filter((p) => p.peerId !== pending.peerId);

        this.send(pending.ws, {
          type: 'room-joined',
          roomId: room.roomId,
          peerId: pending.peerId,
          hostPeerId: room.hostPeerId,
          accessMode: room.accessMode,
          defaultPermission: room.defaultPermission,
          hasPassword: Boolean(room.passwordHash),
          self: participant,
          peers: existingPeers,
          maxParticipants: room.maxParticipants,
        });

        this.broadcastRoom(
          room,
          {
            type: 'peer-joined',
            peer: participant,
          },
          pending.peerId,
        );
        return;
      }

      if (!selfPeer) return;

      // WebRTC signaling relay (offer / answer / ice-candidate)
      if (type === 'signal') {
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
        const target = room.peers.get(targetPeerId);
        if (!target) return;
        this.send(target.ws, {
          type: 'signal',
          fromPeerId: currentPeerId,
          signalType: msg.signalType,
          data: msg.data,
        });
        return;
      }

      // WebSocket Yjs relay fallback (used when WebRTC DataChannel is unavailable/connecting)
      if (type === 'yjs-sync') {
        if (selfPeer.info.permission !== 'edit') {
          this.send(ws, { type: 'error', code: 'READ_ONLY', message: 'You have view-only access in this room.' });
          return;
        }
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
        const payload = {
          type: 'yjs-sync',
          fromPeerId: currentPeerId,
          update: msg.update,
        };
        if (targetPeerId) {
          const target = room.peers.get(targetPeerId);
          if (target) this.send(target.ws, payload);
        } else {
          this.broadcastRoom(room, payload, currentPeerId);
        }
        return;
      }

      if (type === 'yjs-awareness') {
        this.broadcastRoom(
          room,
          {
            type: 'yjs-awareness',
            fromPeerId: currentPeerId,
            update: msg.update,
          },
          currentPeerId,
        );
        return;
      }

      // Host moderation & room settings
      if (type === 'set-permission') {
        if (currentPeerId !== room.hostPeerId) return;
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
        const permission: ParticipantPermission = msg.permission === 'view' ? 'view' : 'edit';
        const target = room.peers.get(targetPeerId);
        if (!target || targetPeerId === room.hostPeerId) return;
        target.info.permission = permission;
        this.broadcastRoom(room, {
          type: 'room-updated',
          hostPeerId: room.hostPeerId,
          accessMode: room.accessMode,
          defaultPermission: room.defaultPermission,
          hasPassword: Boolean(room.passwordHash),
          participants: Array.from(room.peers.values()).map((p) => p.info),
        });
        return;
      }

      if (type === 'kick-participant') {
        if (currentPeerId !== room.hostPeerId) return;
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
        if (targetPeerId === room.hostPeerId) return;
        const target = room.peers.get(targetPeerId);
        if (!target) return;
        room.peers.delete(targetPeerId);
        this.send(target.ws, {
          type: 'kicked',
          message: 'You were removed from the room by the host.',
        });
        this.broadcastRoom(room, {
          type: 'peer-left',
          peerId: targetPeerId,
        });
        return;
      }

      if (type === 'update-room-settings') {
        if (currentPeerId !== room.hostPeerId) return;
        if (msg.accessMode === 'anyone' || msg.accessMode === 'invite') {
          room.accessMode = msg.accessMode;
        }
        if (msg.defaultPermission === 'edit' || msg.defaultPermission === 'view') {
          room.defaultPermission = msg.defaultPermission;
        }
        if (typeof msg.password === 'string') {
          if (msg.password === '') {
            room.passwordSalt = null;
            room.passwordHash = null;
          } else {
            const salt = crypto.randomBytes(16).toString('hex');
            room.passwordSalt = salt;
            room.passwordHash = hashPassword(msg.password, salt);
          }
        }
        this.broadcastRoom(room, {
          type: 'room-updated',
          hostPeerId: room.hostPeerId,
          accessMode: room.accessMode,
          defaultPermission: room.defaultPermission,
          hasPassword: Boolean(room.passwordHash),
          participants: Array.from(room.peers.values()).map((p) => p.info),
        });
        return;
      }

      if (type === 'end-room') {
        if (currentPeerId !== room.hostPeerId) return;
        this.broadcastRoom(room, {
          type: 'room-ended',
          message: 'The host ended this collaboration room.',
        });
        for (const peer of room.peers.values()) {
          peer.ws.close(1000, 'Room ended');
        }
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        this.rooms.delete(room.roomId);
        return;
      }

      if (type === 'leave-room') {
        leaveCurrentRoom();
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  }
}

export function attachSignalingServer(server: HttpServer, options?: SignalingServerOptions): SignalingManager {
  return new SignalingManager(server, options);
}
