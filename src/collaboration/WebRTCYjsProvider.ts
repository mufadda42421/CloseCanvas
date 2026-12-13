import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate } from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';
import type { RemoteCursor, ViewportState } from '../types/canvas';

export type RoomAccessMode = 'anyone' | 'invite';
export type ParticipantPermission = 'edit' | 'view';

export interface RoomParticipant {
  peerId: string;
  name: string;
  color: string;
  role: 'host' | 'guest';
  permission: ParticipantPermission;
  joinedAt: number;
  transport?: 'p2p' | 'relay';
}

export interface PendingJoinRequest {
  peerId: string;
  name: string;
  color: string;
}

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected-p2p'
  | 'connected-relay'
  | 'waiting-approval'
  | 'password-required'
  | 'error';

export interface ProviderConnectOptions {
  roomId: string;
  peerId: string;
  name: string;
  color: string;
  signalingUrl?: string;
  createIfMissing?: boolean;
  accessMode?: RoomAccessMode;
  defaultPermission?: ParticipantPermission;
  password?: string;
  inviteToken?: string;
}

export interface ProviderEvents {
  onStatusChange?: (status: ConnectionStatus, message?: string) => void;
  onParticipantsChange?: (participants: RoomParticipant[], hostPeerId: string) => void;
  onRoomMetaChange?: (meta: {
    roomId: string;
    hostPeerId: string;
    accessMode: RoomAccessMode;
    defaultPermission: ParticipantPermission;
    hasPassword: boolean;
    inviteToken?: string;
    maxParticipants: number;
  }) => void;
  onRemoteCursorsChange?: (cursors: RemoteCursor[]) => void;
  onJoinRequest?: (req: PendingJoinRequest) => void;
  onKicked?: (message: string) => void;
  onRoomEnded?: (message: string) => void;
}

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getDefaultSignalingUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SIGNALING_URL;
  if (envUrl) return envUrl;
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class WebRTCYjsProvider {
  public readonly ydoc: Y.Doc;
  public readonly awareness: Awareness;

  private ws: WebSocket | null = null;
  private peerConnections = new Map<string, RTCPeerConnection>();
  private dataChannels = new Map<string, RTCDataChannel>();
  private participants = new Map<string, RoomParticipant>();
  private iceServers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];

  private options: ProviderConnectOptions | null = null;
  private events: ProviderEvents;
  private status: ConnectionStatus = 'disconnected';
  private hostPeerId = '';
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;

  private docUpdateHandler: (update: Uint8Array, origin: unknown) => void;
  private awarenessUpdateHandler: (
    changed: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => void;

  constructor(ydoc: Y.Doc, events: ProviderEvents = {}) {
    this.ydoc = ydoc;
    this.awareness = new Awareness(ydoc);
    this.events = events;

    this.docUpdateHandler = (update, origin) => {
      if (origin === 'remote-net') return;
      if (!this.canSelfEdit()) return;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.broadcastYjsPayload(encoding.toUint8Array(encoder), 'yjs-sync');
    };

    this.awarenessUpdateHandler = ({ added, updated, removed }, origin) => {
      if (origin === 'remote-net') return;
      const changedClients = added.concat(updated).concat(removed);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        encodeAwarenessUpdate(this.awareness, changedClients),
      );
      this.broadcastYjsPayload(encoding.toUint8Array(encoder), 'yjs-awareness');
      this.emitRemoteCursors();
    };

    this.ydoc.on('update', this.docUpdateHandler);
    this.awareness.on('update', this.awarenessUpdateHandler);
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getSelfParticipant(): RoomParticipant | null {
    if (!this.options) return null;
    return this.participants.get(this.options.peerId) ?? null;
  }

  public canSelfEdit(): boolean {
    const self = this.getSelfParticipant();
    if (!self) return true;
    return self.role === 'host' || self.permission === 'edit';
  }

  public isHost(): boolean {
    return Boolean(this.options && this.hostPeerId === this.options.peerId);
  }

  public async connect(options: ProviderConnectOptions): Promise<void> {
    this.disconnect(false);
    this.destroyed = false;
    this.options = options;
    this.setStatus('connecting');

    // Fetch ICE server config if available from same-origin server
    try {
      const resp = await fetch('/api/ice-config');
      if (resp.ok) {
        const data = (await resp.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          this.iceServers = data.iceServers;
        }
      }
    } catch {
      // Offline or custom signaling server; fallback to STUN
    }

    this.awareness.setLocalStateField('user', {
      peerId: options.peerId,
      name: options.name,
      color: options.color,
    });

    this.openSocket();
  }

  private openSocket(): void {
    if (!this.options || this.destroyed) return;
    const url = this.options.signalingUrl?.trim() || getDefaultSignalingUrl();
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (!this.options) return;
      this.reconnectAttempts = 0;
      this.sendSignaling({
        type: 'create-or-join',
        roomId: this.options.roomId,
        peerId: this.options.peerId,
        name: this.options.name,
        color: this.options.color,
        createIfMissing: this.options.createIfMissing !== false,
        accessMode: this.options.accessMode ?? 'anyone',
        defaultPermission: this.options.defaultPermission ?? 'edit',
        password: this.options.password ?? '',
        inviteToken: this.options.inviteToken ?? '',
      });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        this.handleSignalingMessage(msg);
      } catch {
        // Ignore malformed
      }
    };

    ws.onerror = () => {
      if (this.status === 'connecting') {
        this.setStatus('error', 'Unable to reach signaling server.');
      }
    };

    ws.onclose = () => {
      if (this.destroyed || !this.options) return;
      this.setStatus('connecting', 'Reconnecting to collaboration room...');
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.destroyed) return;
    const delay = Math.min(10000, 1000 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  public disconnect(destroyDocListeners = false): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.sendSignaling({ type: 'leave-room' });
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    for (const dc of this.dataChannels.values()) {
      try {
        dc.close();
      } catch {
        // Ignore
      }
    }
    this.dataChannels.clear();
    for (const pc of this.peerConnections.values()) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
    }
    this.peerConnections.clear();
    this.participants.clear();
    this.events.onParticipantsChange?.([], '');
    this.events.onRemoteCursorsChange?.([]);
    this.setStatus('disconnected');

    if (destroyDocListeners) {
      this.ydoc.off('update', this.docUpdateHandler);
      this.awareness.off('update', this.awarenessUpdateHandler);
      this.awareness.destroy();
    }
  }

  public updateLocalCursor(x: number, y: number, selectedIds: string[], viewport?: ViewportState): void {
    this.awareness.setLocalStateField('cursor', {
      x,
      y,
      selectedIds,
      viewport,
      lastActive: Date.now(),
    });
  }

  public setParticipantPermission(targetPeerId: string, permission: ParticipantPermission): void {
    this.sendSignaling({ type: 'set-permission', targetPeerId, permission });
  }

  public kickParticipant(targetPeerId: string): void {
    this.sendSignaling({ type: 'kick-participant', targetPeerId });
  }

  public approveJoin(targetPeerId: string): void {
    this.sendSignaling({ type: 'approve-join', targetPeerId });
  }

  public rejectJoin(targetPeerId: string): void {
    this.sendSignaling({ type: 'reject-join', targetPeerId });
  }

  public updateRoomSettings(settings: {
    accessMode?: RoomAccessMode;
    defaultPermission?: ParticipantPermission;
    password?: string;
  }): void {
    this.sendSignaling({ type: 'update-room-settings', ...settings });
  }

  public endRoom(): void {
    this.sendSignaling({ type: 'end-room' });
    this.disconnect(false);
  }

  private setStatus(status: ConnectionStatus, message?: string): void {
    this.status = status;
    this.events.onStatusChange?.(status, message);
  }

  private refreshAggregateTransportStatus(): void {
    if (this.status === 'disconnected' || this.status === 'error') return;
    const anyP2P = Array.from(this.dataChannels.values()).some((dc) => dc.readyState === 'open');
    this.setStatus(anyP2P ? 'connected-p2p' : 'connected-relay');
  }

  private sendSignaling(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleSignalingMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'password-required') {
      this.setStatus('password-required', String(msg.message || 'Password required'));
      return;
    }

    if (type === 'waiting-approval') {
      this.setStatus('waiting-approval', 'Waiting for host approval...');
      return;
    }

    if (type === 'error') {
      const code = String(msg.code || 'ERROR');
      const message = String(msg.message || 'Collaboration error');
      if (code === 'INVALID_PASSWORD') {
        this.setStatus('password-required', message);
      } else {
        this.setStatus('error', message);
      }
      return;
    }

    if (type === 'room-joined') {
      const self = msg.self as RoomParticipant;
      const peers = (msg.peers as RoomParticipant[]) || [];
      this.hostPeerId = String(msg.hostPeerId || '');
      this.participants.clear();
      this.participants.set(self.peerId, { ...self, transport: 'relay' });
      for (const p of peers) {
        this.participants.set(p.peerId, { ...p, transport: 'relay' });
      }

      this.events.onRoomMetaChange?.({
        roomId: String(msg.roomId),
        hostPeerId: this.hostPeerId,
        accessMode: (msg.accessMode as RoomAccessMode) || 'anyone',
        defaultPermission: (msg.defaultPermission as ParticipantPermission) || 'edit',
        hasPassword: Boolean(msg.hasPassword),
        inviteToken: typeof msg.inviteToken === 'string' ? msg.inviteToken : undefined,
        maxParticipants: Number(msg.maxParticipants || 10),
      });

      this.emitParticipants();
      this.setStatus('connected-relay');

      // Initiate WebRTC connections & send initial Yjs SyncStep1
      for (const peer of peers) {
        this.initiatePeerConnection(peer.peerId);
      }
      this.sendSyncStep1();
      return;
    }

    if (type === 'peer-joined') {
      const peer = msg.peer as RoomParticipant;
      this.participants.set(peer.peerId, { ...peer, transport: 'relay' });
      this.emitParticipants();
      this.initiatePeerConnection(peer.peerId);
      this.sendSyncStep1(peer.peerId);
      return;
    }

    if (type === 'peer-left') {
      const peerId = String(msg.peerId || '');
      this.participants.delete(peerId);
      this.cleanupPeer(peerId);
      this.emitParticipants();
      this.emitRemoteCursors();
      this.refreshAggregateTransportStatus();
      return;
    }

    if (type === 'room-updated') {
      this.hostPeerId = String(msg.hostPeerId || '');
      const list = (msg.participants as RoomParticipant[]) || [];
      const nextMap = new Map<string, RoomParticipant>();
      for (const p of list) {
        const prev = this.participants.get(p.peerId);
        nextMap.set(p.peerId, { ...p, transport: prev?.transport ?? 'relay' });
      }
      this.participants = nextMap;
      this.events.onRoomMetaChange?.({
        roomId: this.options?.roomId || '',
        hostPeerId: this.hostPeerId,
        accessMode: (msg.accessMode as RoomAccessMode) || 'anyone',
        defaultPermission: (msg.defaultPermission as ParticipantPermission) || 'edit',
        hasPassword: Boolean(msg.hasPassword),
        maxParticipants: 10,
      });
      this.emitParticipants();
      return;
    }

    if (type === 'join-request') {
      this.events.onJoinRequest?.({
        peerId: String(msg.peerId),
        name: String(msg.name || 'Guest'),
        color: String(msg.color || '#45D6C5'),
      });
      return;
    }

    if (type === 'kicked') {
      this.events.onKicked?.(String(msg.message || 'You were removed from the room.'));
      this.disconnect(false);
      return;
    }

    if (type === 'room-ended') {
      this.events.onRoomEnded?.(String(msg.message || 'The host ended the room.'));
      this.disconnect(false);
      return;
    }

    if (type === 'signal') {
      const fromPeerId = String(msg.fromPeerId || '');
      const signalType = String(msg.signalType || '');
      void this.handleWebRTCSignal(fromPeerId, signalType, msg.data);
      return;
    }

    if (type === 'yjs-sync' || type === 'yjs-awareness') {
      const fromPeerId = String(msg.fromPeerId || '');
      if (typeof msg.update === 'string') {
        const bytes = base64ToUint8(msg.update);
        this.handleIncomingYjsMessage(bytes, fromPeerId);
      }
    }
  }

  private initiatePeerConnection(remotePeerId: string): void {
    if (!this.options || typeof RTCPeerConnection === 'undefined') return;
    if (this.peerConnections.has(remotePeerId)) return;

    const isInitiator = this.options.peerId < remotePeerId;
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peerConnections.set(remotePeerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignaling({
          type: 'signal',
          targetPeerId: remotePeerId,
          signalType: 'ice-candidate',
          data: event.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        const p = this.participants.get(remotePeerId);
        if (p) {
          p.transport = 'relay';
          this.emitParticipants();
        }
        this.refreshAggregateTransportStatus();
      }
    };

    if (isInitiator) {
      const dc = pc.createDataChannel('yjs-sync', { ordered: true });
      this.bindDataChannel(remotePeerId, dc);
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          this.sendSignaling({
            type: 'signal',
            targetPeerId: remotePeerId,
            signalType: 'offer',
            data: pc.localDescription,
          });
        })
        .catch(() => {
          // Fallback remains WS relay
        });
    } else {
      pc.ondatachannel = (event) => {
        this.bindDataChannel(remotePeerId, event.channel);
      };
    }
  }

  private async handleWebRTCSignal(fromPeerId: string, signalType: string, data: unknown): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    let pc = this.peerConnections.get(fromPeerId);
    if (!pc) {
      this.initiatePeerConnection(fromPeerId);
      pc = this.peerConnections.get(fromPeerId);
    }
    if (!pc) return;

    try {
      if (signalType === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignaling({
          type: 'signal',
          targetPeerId: fromPeerId,
          signalType: 'answer',
          data: pc.localDescription,
        });
      } else if (signalType === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
      } else if (signalType === 'ice-candidate') {
        await pc.addIceCandidate(new RTCIceCandidate(data as RTCIceCandidateInit));
      }
    } catch {
      // Ignore transient ICE errors; WS relay keeps sync alive
    }
  }

  private bindDataChannel(remotePeerId: string, dc: RTCDataChannel): void {
    dc.binaryType = 'arraybuffer';
    this.dataChannels.set(remotePeerId, dc);

    dc.onopen = () => {
      const p = this.participants.get(remotePeerId);
      if (p) {
        p.transport = 'p2p';
        this.emitParticipants();
      }
      this.refreshAggregateTransportStatus();
      this.sendSyncStep1(remotePeerId);
    };

    dc.onclose = () => {
      this.dataChannels.delete(remotePeerId);
      const p = this.participants.get(remotePeerId);
      if (p) {
        p.transport = 'relay';
        this.emitParticipants();
      }
      this.refreshAggregateTransportStatus();
    };

    dc.onmessage = (ev) => {
      const bytes = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : new Uint8Array();
      if (bytes.length > 0) {
        this.handleIncomingYjsMessage(bytes, remotePeerId);
      }
    };
  }

  private cleanupPeer(peerId: string): void {
    const dc = this.dataChannels.get(peerId);
    if (dc) {
      try {
        dc.close();
      } catch {
        // Ignore
      }
      this.dataChannels.delete(peerId);
    }
    const pc = this.peerConnections.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      this.peerConnections.delete(peerId);
    }
  }

  private sendSyncStep1(targetPeerId?: string): void {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.ydoc);
    const bytes = encoding.toUint8Array(encoder);
    if (targetPeerId) {
      this.sendYjsPayloadToPeer(targetPeerId, bytes, 'yjs-sync');
    } else {
      this.broadcastYjsPayload(bytes, 'yjs-sync');
    }

    // Also broadcast current local awareness
    const awEncoder = encoding.createEncoder();
    encoding.writeVarUint(awEncoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      awEncoder,
      encodeAwarenessUpdate(this.awareness, [this.ydoc.clientID]),
    );
    this.broadcastYjsPayload(encoding.toUint8Array(awEncoder), 'yjs-awareness');
  }

  private sendYjsPayloadToPeer(peerId: string, bytes: Uint8Array, wsType: 'yjs-sync' | 'yjs-awareness'): void {
    const dc = this.dataChannels.get(peerId);
    if (dc && dc.readyState === 'open') {
      dc.send(bytes as unknown as ArrayBuffer);
      return;
    }
    this.sendSignaling({
      type: wsType,
      targetPeerId: peerId,
      update: uint8ToBase64(bytes),
    });
  }

  private broadcastYjsPayload(bytes: Uint8Array, wsType: 'yjs-sync' | 'yjs-awareness'): void {
    let anyNeedsRelay = false;
    for (const peerId of this.participants.keys()) {
      if (peerId === this.options?.peerId) continue;
      const dc = this.dataChannels.get(peerId);
      if (dc && dc.readyState === 'open') {
        dc.send(bytes as unknown as ArrayBuffer);
      } else {
        anyNeedsRelay = true;
      }
    }
    if (anyNeedsRelay) {
      this.sendSignaling({
        type: wsType,
        update: uint8ToBase64(bytes),
      });
    }
  }

  private handleIncomingYjsMessage(bytes: Uint8Array, fromPeerId: string): void {
    const decoder = decoding.createDecoder(bytes);
    const msgType = decoding.readVarUint(decoder);

    if (msgType === MSG_SYNC) {
      // Check if sender is allowed to mutate doc
      const sender = this.participants.get(fromPeerId);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      const syncMsgType = syncProtocol.readSyncMessage(decoder, encoder, this.ydoc, 'remote-net');
      if (syncMsgType === 2 && sender && sender.role !== 'host' && sender.permission === 'view') {
        // Ignore unauthorized state mutations
        return;
      }
      if (encoding.length(encoder) > 1) {
        this.sendYjsPayloadToPeer(fromPeerId, encoding.toUint8Array(encoder), 'yjs-sync');
      }
    } else if (msgType === MSG_AWARENESS) {
      applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), 'remote-net');
      this.emitRemoteCursors();
    }
  }

  private emitParticipants(): void {
    this.events.onParticipantsChange?.(Array.from(this.participants.values()), this.hostPeerId);
  }

  private emitRemoteCursors(): void {
    const states = this.awareness.getStates();
    const cursors: RemoteCursor[] = [];
    const selfClientId = this.ydoc.clientID;

    states.forEach((state, clientId) => {
      if (clientId === selfClientId) return;
      const user = state.user as { peerId?: string; name?: string; color?: string } | undefined;
      const cursor = state.cursor as
        | { x: number; y: number; selectedIds?: string[]; viewport?: ViewportState; lastActive?: number }
        | undefined;
      if (!user || !cursor) return;
      if (typeof cursor.x !== 'number' || typeof cursor.y !== 'number') return;

      cursors.push({
        peerId: user.peerId || String(clientId),
        name: user.name || 'Guest',
        color: user.color || '#45D6C5',
        x: cursor.x,
        y: cursor.y,
        selectedIds: Array.isArray(cursor.selectedIds) ? cursor.selectedIds : [],
        viewport: cursor.viewport,
        lastActive: cursor.lastActive ?? Date.now(),
      });
    });

    this.events.onRemoteCursorsChange?.(cursors);
  }
}
