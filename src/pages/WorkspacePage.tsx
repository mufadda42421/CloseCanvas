import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  Circle,
  Diamond,
  Download,
  Eraser,
  FileUp,
  FolderOpen,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  Keyboard,
  LayoutTemplate,
  Maximize2,
  Menu,
  Minus,
  Moon,
  MousePointer,
  Pencil,
  Plus,
  Pointer,
  Redo2,
  RotateCcw,
  Share2,
  Square,
  StickyNote,
  Sun,
  Type,
  Undo2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { nanoid } from 'nanoid';
import * as Y from 'yjs';
import {
  WebRTCYjsProvider,
  type ConnectionStatus,
  type ParticipantPermission,
  type PendingJoinRequest,
  type RoomAccessMode,
  type RoomParticipant,
} from '../collaboration/WebRTCYjsProvider';
import { YjsCanvasBinding } from '../collaboration/YjsCanvasBinding';
import { DocsModal } from '../components/modals/DocsModal';
import { ExportModal } from '../components/modals/ExportModal';
import { JoinRoomModal } from '../components/modals/JoinRoomModal';
import { ParticipantsPanel } from '../components/modals/ParticipantsPanel';
import { ShareRoomModal } from '../components/modals/ShareRoomModal';
import { ShortcutsModal } from '../components/modals/ShortcutsModal';
import { TemplatesModal } from '../components/modals/TemplatesModal';
import { PropertiesPanel } from '../components/workspace/PropertiesPanel';
import { CanvasEngine } from '../engine/CanvasEngine';
import { DEFAULT_STYLE } from '../engine/ObjectFactory';
import { parseAndValidateImportedJSON } from '../export/exportUtils';
import { createNewDocument, getDocumentById, saveDocument } from '../storage/db';
import { useAppStore } from '../stores/useAppStore';
import type { CanvasTemplate } from '../templates/templates';
import {
  SCHEMA_VERSION,
  type CanvasObject,
  type OpenCanvasDocument,
  type RemoteCursor,
  type StickyNoteObject,
  type TextObject,
  type ToolStyleDefaults,
  type ToolType,
} from '../types/canvas';

interface WorkspacePageProps {
  docId: string | null;
  onBackToDashboard: () => void;
  onOpenDocument: (id: string) => void;
}

const ALL_TOOLS: Array<{
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  mobileCore?: boolean;
}> = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer, mobileCore: true },
  { id: 'hand', label: 'Hand', shortcut: 'H', icon: Hand, mobileCore: true },
  { id: 'pencil', label: 'Pencil', shortcut: 'P', icon: Pencil, mobileCore: true },
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: Square, mobileCore: true },
  { id: 'rounded-rectangle', label: 'Rounded Rect', shortcut: 'U', icon: Square },
  { id: 'circle', label: 'Circle', shortcut: 'C', icon: Circle },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: Circle },
  { id: 'diamond', label: 'Diamond', shortcut: 'D', icon: Diamond },
  { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
  { id: 'arrow', label: 'Arrow', shortcut: 'A', icon: ArrowUpRight, mobileCore: true },
  { id: 'double-arrow', label: 'Double Arrow', shortcut: '2', icon: ArrowLeftRight },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type, mobileCore: true },
  { id: 'sticky-note', label: 'Sticky Note', shortcut: 'N', icon: StickyNote, mobileCore: true },
  { id: 'image', label: 'Image', shortcut: 'I', icon: ImageIcon },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser, mobileCore: true },
  { id: 'laser', label: 'Laser Pointer', shortcut: 'Z', icon: Pointer },
];

export const WorkspacePage: React.FC<WorkspacePageProps> = ({
  docId,
  onBackToDashboard,
  onOpenDocument,
}) => {
  const {
    theme,
    toggleTheme,
    activeTool,
    setActiveTool,
    viewport,
    setViewport,
    canUndo,
    canRedo,
    setHistoryFlags,
    saveStatus,
    saveError,
    setSaveStatus,
    peerId,
    displayName,
    cursorColor,
    setDisplayName,
    showRemoteCursors,
    setShowRemoteCursors,
    followingPeerId,
    setFollowingPeerId,
    pendingRoomJoin,
    setPendingRoomJoin,
    showExportModal,
    showTemplatesModal,
    showShortcutsModal,
    showShareModal,
    showJoinModal,
    showDocsModal,
    showParticipantsPanel,
    setModal,
  } = useAppStore();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CanvasEngine | null>(null);
  const docRef = useRef<OpenCanvasDocument | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const imageDropWorldRef = useRef<{ x?: number; y?: number }>({});

  // Collaboration refs
  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebRTCYjsProvider | null>(null);
  const bindingRef = useRef<YjsCanvasBinding | null>(null);

  const [docMeta, setDocMeta] = useState<OpenCanvasDocument>({
    schemaVersion: SCHEMA_VERSION,
    id: docId || 'temp',
    title: 'Untitled Canvas',
    folderId: null,
    objects: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    background: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedObjects, setSelectedObjects] = useState<CanvasObject[]>([]);
  const [styleDefaults, setStyleDefaults] = useState<ToolStyleDefaults>({ ...DEFAULT_STYLE });
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('Untitled Canvas');
  const [bannerMessage, setBannerMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  // Inline text editor state
  const [editingTextObj, setEditingTextObj] = useState<{
    id: string;
    value: string;
    screenX: number;
    screenY: number;
    width: number;
    height: number;
    fontSize: number;
    color: string;
    bg: string;
    align: 'left' | 'center' | 'right';
    isSticky: boolean;
  } | null>(null);

  // Collaboration state
  const [collabStatus, setCollabStatus] = useState<ConnectionStatus>('disconnected');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomMeta, setRoomMeta] = useState<{
    hostPeerId: string;
    accessMode: RoomAccessMode;
    defaultPermission: ParticipantPermission;
    hasPassword: boolean;
    inviteToken?: string;
  }>({
    hostPeerId: '',
    accessMode: 'anyone',
    defaultPermission: 'edit',
    hasPassword: false,
  });
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingJoinRequest[]>([]);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);

  const scheduleAutosave = useCallback(
    (nextObjects: CanvasObject[]) => {
      if (!docRef.current) return;
      docRef.current = {
        ...docRef.current,
        objects: nextObjects,
        viewport: engineRef.current?.camera.getState() ?? docRef.current.viewport,
        updatedAt: Date.now(),
      };
      setSaveStatus('saving');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        if (!docRef.current) return;
        try {
          await saveDocument(docRef.current);
          setSaveStatus('saved');
        } catch (err) {
          setSaveStatus('error', err instanceof Error ? err.message : 'IndexedDB save failed');
        }
      }, 450);
    },
    [setSaveStatus],
  );

  const forceSaveNow = useCallback(async () => {
    if (!docRef.current || !engineRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus('saving');
    try {
      docRef.current = {
        ...docRef.current,
        objects: engineRef.current.getObjects(),
        viewport: engineRef.current.camera.getState(),
        updatedAt: Date.now(),
      };
      await saveDocument(docRef.current);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error', err instanceof Error ? err.message : 'Save failed');
    }
  }, [setSaveStatus]);

  const openInlineTextEditor = useCallback((objId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const obj = engine.getObjects().find((o) => o.id === objId);
    if (!obj) return;

    const topLeft = engine.camera.worldToScreen(obj.x, obj.y);
    const zoom = engine.camera.zoom;
    engine.setEditingObjectId(obj.id);

    const isSticky = obj.type === 'sticky-note';
    const isText = obj.type === 'text';
    const initialVal = 'text' in obj && typeof obj.text === 'string' ? obj.text : '';
    const fontSize =
      isText || isSticky
        ? (obj as TextObject | StickyNoteObject).fontSize * zoom
        : ((obj as { fontSize?: number }).fontSize ?? 15) * zoom;

    setEditingTextObj({
      id: obj.id,
      value: initialVal,
      screenX: topLeft.x,
      screenY: topLeft.y,
      width: Math.max(140, obj.width * zoom),
      height: Math.max(44, obj.height * zoom),
      fontSize: Math.max(12, fontSize),
      color: isSticky
        ? (obj as StickyNoteObject).textColor
        : isText
          ? (obj as TextObject).textColor
          : obj.strokeColor || '#F5F6FA',
      bg: isSticky ? (obj as StickyNoteObject).noteColor : 'transparent',
      align: isSticky || isText ? (obj as TextObject | StickyNoteObject).textAlign : 'center',
      isSticky,
    });
  }, []);

  // Initialize CanvasEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new CanvasEngine({
      onObjectsChange: (objects, entry) => {
        setDocMeta((prev) => ({ ...prev, objects }));
        scheduleAutosave(objects);
        bindingRef.current?.applyEngineTransaction(objects, entry);
      },
      onRemoteObjectsChange: (objects) => {
        setDocMeta((prev) => ({ ...prev, objects }));
        scheduleAutosave(objects);
      },
      onSelectionChange: (ids, objs) => {
        setSelectedIds(ids);
        setSelectedObjects(objs);
      },
      onViewportChange: (vp) => {
        setViewport(vp);
        if (docRef.current) {
          docRef.current.viewport = vp;
        }
      },
      onToolChange: (tool) => setActiveTool(tool),
      onHistoryChange: (u, r) => setHistoryFlags(u, r),
      onCursorMove: (wx, wy) => {
        providerRef.current?.updateLocalCursor(
          wx,
          wy,
          engine.selection.getSelectedIds(),
          engine.camera.getState(),
        );
      },
      onRequestTextEdit: (id) => openInlineTextEditor(id),
      onRequestImagePicker: (wx, wy) => {
        imageDropWorldRef.current = { x: wx, y: wy };
        imageInputRef.current?.click();
      },
      onSaveShortcut: () => void forceSaveNow(),
    });

    engineRef.current = engine;
    const detach = engine.attach(canvas);

    return () => {
      detach();
      engineRef.current = null;
    };
  }, [forceSaveNow, openInlineTextEditor, scheduleAutosave, setActiveTool, setHistoryFlags, setViewport]);

  // Sync theme to engine
  useEffect(() => {
    engineRef.current?.setTheme(theme);
    setStyleDefaults((prev) => ({
      ...prev,
      strokeColor: theme === 'light' && prev.strokeColor === '#E5E7EB' ? '#1E293B' : theme === 'dark' && prev.strokeColor === '#1E293B' ? '#E5E7EB' : prev.strokeColor,
      textColor: theme === 'light' && prev.textColor === '#F5F6FA' ? '#111827' : theme === 'dark' && prev.textColor === '#111827' ? '#F5F6FA' : prev.textColor,
    }));
  }, [theme]);

  const onOpenDocumentRef = useRef(onOpenDocument);
  onOpenDocumentRef.current = onOpenDocument;

  // Load document from IndexedDB (only when docId changes)
  useEffect(() => {
    let cancelled = false;
    const loadDoc = async () => {
      let loaded: OpenCanvasDocument | undefined;
      if (docId) {
        loaded = await getDocumentById(docId);
      }
      if (!loaded) {
        loaded = await createNewDocument('Untitled Canvas');
        if (!cancelled) onOpenDocumentRef.current(loaded.id);
      }
      if (cancelled || !loaded) return;

      docRef.current = loaded;
      setDocMeta(loaded);
      setTitleInput(loaded.title);
      engineRef.current?.loadDocumentObjects(loaded.objects, loaded.viewport);
      if (loaded.objects.length === 0 && engineRef.current) {
        const dims = engineRef.current.getDimensions();
        engineRef.current.camera.reset(dims.width, dims.height);
        engineRef.current.requestRender();
      }
      setSaveStatus('saved');
    };
    void loadDoc();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  // Cleanup collaboration & autosave on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      bindingRef.current?.destroy();
      providerRef.current?.disconnect(true);
      ydocRef.current?.destroy();
    };
  }, []);

  // Connect to collaboration room helper
  const connectToRoom = useCallback(
    async (opts: {
      targetRoomId: string;
      name: string;
      createIfMissing: boolean;
      accessMode?: RoomAccessMode;
      defaultPermission?: ParticipantPermission;
      password?: string;
      inviteToken?: string;
      signalingUrl?: string;
    }) => {
      // Tear down existing connection if any
      bindingRef.current?.destroy();
      providerRef.current?.disconnect(true);
      ydocRef.current?.destroy();

      const ydoc = new Y.Doc();
      ydocRef.current = ydoc;
      const engine = engineRef.current;
      if (!engine) return;

      const binding = new YjsCanvasBinding(ydoc, engine);
      bindingRef.current = binding;

      setDisplayName(opts.name);
      setRoomId(opts.targetRoomId);
      setJoinError(null);

      const provider = new WebRTCYjsProvider(ydoc, {
        onStatusChange: (status, msg) => {
          setCollabStatus(status);
          if (status === 'password-required') {
            setJoinError(msg || 'This room requires a password.');
            setPendingRoomJoin({
              roomId: opts.targetRoomId,
              inviteToken: opts.inviteToken,
              signalingUrl: opts.signalingUrl,
            });
            setModal('join', true);
          } else if (status === 'waiting-approval') {
            setBannerMessage({ type: 'info', text: msg || 'Waiting for host approval...' });
          } else if (status === 'error') {
            setJoinError(msg || 'Connection error.');
            setBannerMessage({ type: 'error', text: msg || 'Connection error.' });
          } else if (status === 'connected-p2p' || status === 'connected-relay') {
            setBannerMessage(null);
            setModal('join', false);
            if (opts.createIfMissing) {
              binding.seedFromEngineIfEmpty();
            }
          }
        },
        onParticipantsChange: (list, hostId) => {
          setParticipants(list);
          const self = list.find((p) => p.peerId === peerId);
          const isRO = Boolean(self && self.role !== 'host' && self.permission === 'view');
          setReadOnly(isRO);
          engine.setReadOnly(isRO);
          setRoomMeta((prev) => ({ ...prev, hostPeerId: hostId }));
        },
        onRoomMetaChange: (meta) => {
          setRoomMeta({
            hostPeerId: meta.hostPeerId,
            accessMode: meta.accessMode,
            defaultPermission: meta.defaultPermission,
            hasPassword: meta.hasPassword,
            inviteToken: meta.inviteToken,
          });
        },
        onRemoteCursorsChange: (cursors: RemoteCursor[]) => {
          const visible = showRemoteCursors ? cursors : [];
          engine.setRemoteCursors(visible);

          if (followingPeerId) {
            const target = cursors.find((c) => c.peerId === followingPeerId);
            if (target?.viewport) {
              engine.setViewport(target.viewport);
            }
          }
        },
        onJoinRequest: (req) => {
          setPendingRequests((prev) =>
            prev.some((r) => r.peerId === req.peerId) ? prev : [...prev, req],
          );
          setBannerMessage({
            type: 'info',
            text: `${req.name} wants to join the room. Open Share to approve.`,
          });
        },
        onKicked: (msg) => {
          setBannerMessage({ type: 'error', text: msg });
          setRoomId(null);
          setCollabStatus('disconnected');
          setReadOnly(false);
          engine.setReadOnly(false);
          engine.setRemoteCursors([]);
        },
        onRoomEnded: (msg) => {
          setBannerMessage({ type: 'info', text: msg });
          setRoomId(null);
          setCollabStatus('disconnected');
          setReadOnly(false);
          engine.setReadOnly(false);
          engine.setRemoteCursors([]);
        },
      });

      providerRef.current = provider;
      await provider.connect({
        roomId: opts.targetRoomId,
        peerId,
        name: opts.name,
        color: cursorColor,
        createIfMissing: opts.createIfMissing,
        accessMode: opts.accessMode,
        defaultPermission: opts.defaultPermission,
        password: opts.password,
        inviteToken: opts.inviteToken,
        signalingUrl: opts.signalingUrl,
      });
    },
    [cursorColor, followingPeerId, peerId, setDisplayName, setModal, setPendingRoomJoin, showRemoteCursors],
  );

  // Sync showRemoteCursors / followingPeerId toggle to engine immediately
  useEffect(() => {
    if (!showRemoteCursors) {
      engineRef.current?.setRemoteCursors([]);
    }
  }, [showRemoteCursors]);

  // Handle pending room join from URL or Landing/Dashboard
  useEffect(() => {
    if (pendingRoomJoin && engineRef.current && collabStatus === 'disconnected') {
      const target = pendingRoomJoin;
      setPendingRoomJoin(null);
      void connectToRoom({
        targetRoomId: target.roomId,
        name: displayName,
        createIfMissing: false,
        password: target.password,
        inviteToken: target.inviteToken,
        signalingUrl: target.signalingUrl,
      });
    }
  }, [collabStatus, connectToRoom, displayName, pendingRoomJoin, setPendingRoomJoin]);

  const leaveRoom = () => {
    bindingRef.current?.destroy();
    providerRef.current?.disconnect(true);
    ydocRef.current?.destroy();
    bindingRef.current = null;
    providerRef.current = null;
    ydocRef.current = null;
    setRoomId(null);
    setParticipants([]);
    setPendingRequests([]);
    setCollabStatus('disconnected');
    setReadOnly(false);
    engineRef.current?.setReadOnly(false);
    engineRef.current?.setRemoteCursors([]);
    setFollowingPeerId(null);
  };

  // Drag & Drop + Paste images
  useEffect(() => {
    const insertFile = (file: File, wx?: number, wy?: number) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const img = new Image();
        img.onload = () => {
          engineRef.current?.insertImageFromDataUrl(dataUrl, img.naturalWidth, img.naturalHeight, wx, wy);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    };

    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) insertFile(file);
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleDropImage = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/') || !engineRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const world = engineRef.current.camera.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        engineRef.current?.insertImageFromDataUrl(dataUrl, img.naturalWidth, img.naturalHeight, world.x, world.y);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleImageFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        engineRef.current?.insertImageFromDataUrl(
          dataUrl,
          img.naturalWidth,
          img.naturalHeight,
          imageDropWorldRef.current.x,
          imageDropWorldRef.current.y,
        );
        imageDropWorldRef.current = {};
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validation = parseAndValidateImportedJSON(text);
      if (!validation.valid || !validation.document) {
        setBannerMessage({ type: 'error', text: validation.error || 'Invalid file.' });
        return;
      }
      const created = await saveDocument({
        ...validation.document,
        id: `doc_${nanoid(10)}`,
      });
      onOpenDocument(created.id);
    } catch {
      setBannerMessage({ type: 'error', text: 'Failed to read JSON file.' });
    } finally {
      e.target.value = '';
      setMenuOpen(false);
    }
  };

  const commitInlineText = () => {
    if (!editingTextObj || !engineRef.current) return;
    const trimmed = editingTextObj.value;
    const target = engineRef.current.getObjects().find((o) => o.id === editingTextObj.id);
    engineRef.current.setEditingObjectId(null);

    if (target && target.type === 'text' && !trimmed.trim()) {
      engineRef.current.commitTransaction({ added: [], removed: [target], updated: [] });
    } else {
      engineRef.current.updateObjectText(editingTextObj.id, trimmed);
    }
    setEditingTextObj(null);
  };

  const handleSelectTemplate = async (tpl: CanvasTemplate) => {
    const newDoc = await createNewDocument(tpl.title, null, tpl.buildObjects());
    onOpenDocument(newDoc.id);
  };

  const commitTitle = async () => {
    setEditingTitle(false);
    const clean = titleInput.trim().slice(0, 120) || 'Untitled Canvas';
    setTitleInput(clean);
    if (docRef.current) {
      docRef.current = { ...docRef.current, title: clean };
      setDocMeta(docRef.current);
      await saveDocument(docRef.current);
    }
  };

  const isHost = roomMeta.hostPeerId === peerId;
  const isConnected = collabStatus === 'connected-p2p' || collabStatus === 'connected-relay';

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#F7F8FB] dark:bg-[#0B0D12] select-none"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropImage}
    >
      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFilePicked}
        className="hidden"
      />
      <input
        ref={importJsonRef}
        type="file"
        accept=".json,.opencanvas.json,application/json"
        onChange={handleImportJson}
        className="hidden"
      />

      {/* Infinite HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="opencanvas-canvas"
        className="block w-full h-full touch-none"
      />

      {/* Inline Text / Sticky Note Editor */}
      {editingTextObj && (
        <textarea
          autoFocus
          value={editingTextObj.value}
          onChange={(e) => setEditingTextObj({ ...editingTextObj, value: e.target.value })}
          onBlur={commitInlineText}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
              e.preventDefault();
              commitInlineText();
            }
          }}
          style={{
            position: 'fixed',
            left: `${editingTextObj.screenX}px`,
            top: `${editingTextObj.screenY}px`,
            width: `${editingTextObj.width}px`,
            minHeight: `${editingTextObj.height}px`,
            fontSize: `${editingTextObj.fontSize}px`,
            color: editingTextObj.color,
            backgroundColor: editingTextObj.bg,
            textAlign: editingTextObj.align,
            padding: editingTextObj.isSticky ? '14px' : '2px',
            borderRadius: editingTextObj.isSticky ? '10px' : '4px',
          }}
          className="z-40 resize-none outline-none border-2 border-[#8B7CFF] font-sans leading-snug shadow-lg"
        />
      )}

      {/* Top-Left Floating Bar: Menu, Title, Autosave, Undo/Redo */}
      <div className="fixed top-3 left-3 z-40 flex items-center gap-2 max-w-[calc(100vw-24px)]">
        <div className="relative flex items-center gap-1.5 px-2 py-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-lg">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Workspace menu"
            className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#111827] dark:hover:text-[#F5F6FA]"
          >
            <Menu className="w-4 h-4" />
          </button>

          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void commitTitle();
              }}
            >
              <input
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onBlur={() => void commitTitle()}
                autoFocus
                className="px-2 py-0.5 text-sm font-semibold rounded border border-[#8B7CFF] bg-transparent text-[#111827] dark:text-[#F5F6FA] w-36 sm:w-48"
              />
            </form>
          ) : (
            <button
              onClick={() => setEditingTitle(true)}
              className="px-2 py-0.5 text-sm font-semibold text-[#111827] dark:text-[#F5F6FA] hover:bg-black/5 dark:hover:bg-white/5 rounded-lg truncate max-w-[130px] sm:max-w-[200px]"
              title="Click to rename"
            >
              {docMeta.title}
            </button>
          )}

          <span
            className="hidden sm:inline-block text-[11px] text-[#5B6476] dark:text-[#9299AA] px-2 border-l border-black/10 dark:border-white/10 whitespace-nowrap"
            title={saveError || undefined}
          >
            {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'error' ? 'Save error' : 'Saved'}
          </span>

          {menuOpen && (
            <div className="absolute top-12 left-0 w-56 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-2xl py-1.5 z-50 text-sm">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  void forceSaveNow().then(onBackToDashboard);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <FolderOpen className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Dashboard
              </button>
              <button
                onClick={async () => {
                  setMenuOpen(false);
                  const created = await createNewDocument('Untitled Canvas');
                  onOpenDocument(created.id);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Plus className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                New Canvas
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setModal('templates', true);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <LayoutTemplate className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Templates (10)
              </button>
              <button
                onClick={() => importJsonRef.current?.click()}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <FileUp className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Import JSON
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setModal('export', true);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Download className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Export (PNG/SVG/PDF)
              </button>
              <div className="my-1 border-t border-black/5 dark:border-white/5" />
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setModal('shortcuts', true);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Keyboard className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Keyboard Shortcuts
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setModal('docs', true);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <HelpCircle className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                Privacy & Docs
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  toggleTheme();
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#5B6476] dark:text-[#9299AA]" />
                )}
                {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
              </button>
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-lg">
          <button
            onClick={() => engineRef.current?.undo()}
            disabled={!canUndo || readOnly}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => engineRef.current?.redo()}
            disabled={!canRedo || readOnly}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top-Center Tool Dock (Desktop) */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-30 hidden lg:flex items-center gap-0.5 p-1.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-xl">
        {ALL_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          const disabled = readOnly && tool.id !== 'select' && tool.id !== 'hand' && tool.id !== 'laser';
          return (
            <button
              key={tool.id}
              onClick={() => {
                if (tool.id === 'image') {
                  imageInputRef.current?.click();
                  return;
                }
                engineRef.current?.setActiveTool(tool.id);
              }}
              disabled={disabled}
              title={`${tool.label} (${tool.shortcut})`}
              aria-label={tool.label}
              data-tool={tool.id}
              className={`relative p-2 rounded-xl transition-colors disabled:opacity-35 ${
                active
                  ? 'bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white'
                  : 'text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#111827] dark:hover:text-[#F5F6FA]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>

      {/* Top-Right Collaboration Bar */}
      <div className="fixed top-3 right-3 z-30 flex items-center gap-2">
        {isConnected ? (
          <div className="flex items-center gap-2 p-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-lg">
            <button
              onClick={() => setModal('participants', !showParticipantsPanel)}
              className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              title="View participants"
            >
              <div className="flex -space-x-1.5">
                {participants.slice(0, 4).map((p) => (
                  <div
                    key={p.peerId}
                    className="w-6 h-6 rounded-full border-2 border-white dark:border-[#181D27] flex items-center justify-center text-[10px] font-semibold text-white"
                    style={{ backgroundColor: p.color }}
                    title={p.name}
                  >
                    {p.name.slice(0, 1).toUpperCase()}
                  </div>
                ))}
              </div>
              <span className="text-xs font-mono tabular-nums text-[#111827] dark:text-[#F5F6FA]">
                {participants.length}
              </span>
            </button>

            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 text-[#0D9488] dark:text-[#45D6C5]"
              title="Live connection transport"
            >
              <Wifi className="w-3.5 h-3.5" />
              {collabStatus === 'connected-p2p' ? 'P2P' : 'Relay'}
            </span>

            {readOnly && (
              <span className="text-[11px] font-medium text-amber-500 px-1.5">View Only</span>
            )}

            <button
              onClick={() => setModal('share', true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>

            <button
              onClick={leaveRoom}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-500/10 whitespace-nowrap shrink-0"
            >
              Leave
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 p-1.5 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-lg">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 text-xs text-[#5B6476] dark:text-[#9299AA]">
              <WifiOff className="w-3.5 h-3.5" />
              Solo
            </span>
            <button
              onClick={() => setModal('join', true)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              Join Room
            </button>
            <button
              onClick={() => setModal('share', true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              Share
            </button>
          </div>
        )}
      </div>

      {/* Status / Alert Banner */}
      {bannerMessage && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl border text-xs font-medium shadow-lg flex items-center gap-3 ${
            bannerMessage.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
              : 'bg-[#181D27]/95 border-[#8B7CFF]/40 text-[#F5F6FA]'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button onClick={() => setBannerMessage(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* Context-Aware Properties Panel */}
      <PropertiesPanel
        selectedObjects={selectedObjects}
        activeTool={activeTool}
        styleDefaults={styleDefaults}
        readOnly={readOnly}
        onChangeDefaults={(patch) => {
          const next = { ...styleDefaults, ...patch };
          setStyleDefaults(next);
          engineRef.current?.setStyle(patch);
        }}
        onUpdateSelected={(patch) => engineRef.current?.updateSelectedObjectsStyle(patch)}
        onBringForward={() => engineRef.current?.bringForward()}
        onSendBackward={() => engineRef.current?.sendBackward()}
        onGroup={() => engineRef.current?.groupSelected()}
        onUngroup={() => engineRef.current?.ungroupSelected()}
        onToggleLock={() => engineRef.current?.toggleLockSelected()}
        onDuplicate={() => engineRef.current?.duplicateSelected()}
        onDelete={() => engineRef.current?.deleteSelected()}
      />

      {/* Bottom-Left Viewport Controls */}
      <div className="fixed bottom-4 left-4 z-30 hidden md:flex items-center gap-1 p-1 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-lg">
        <button
          onClick={() => engineRef.current?.zoomOut()}
          aria-label="Zoom out"
          className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA]"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => engineRef.current?.resetViewport()}
          title="Reset viewport (100%)"
          className="px-2 py-1 text-xs font-mono tabular-nums text-[#111827] dark:text-[#F5F6FA] hover:bg-black/5 dark:hover:bg-white/5 rounded-lg min-w-[50px]"
        >
          {Math.round(viewport.zoom * 100)}%
        </button>
        <button
          onClick={() => engineRef.current?.zoomIn()}
          aria-label="Zoom in"
          className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA]"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-0.5" />
        <button
          onClick={() => engineRef.current?.zoomToFit()}
          title="Zoom to fit"
          className="px-2 py-1 rounded-lg text-xs text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center gap-1"
        >
          <Maximize2 className="w-3 h-3" />
          Fit
        </button>
        {selectedIds.length > 0 && (
          <button
            onClick={() => engineRef.current?.zoomToSelection()}
            title="Zoom to selection"
            className="px-2 py-1 rounded-lg text-xs text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA]"
          >
            Selection
          </button>
        )}
        <button
          onClick={() => engineRef.current?.resetViewport()}
          title="Reset center"
          aria-label="Reset center"
          className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom-Right Shortcuts Quick Trigger */}
      <button
        onClick={() => setModal('shortcuts', true)}
        aria-label="Keyboard shortcuts"
        className="fixed bottom-4 right-4 z-30 hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 text-xs font-medium text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] shadow-lg"
      >
        <Keyboard className="w-3.5 h-3.5" />
        Shortcuts
      </button>

      {/* Mobile Simplified Bottom Toolbar (<15% height) */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 lg:hidden flex items-center gap-1 p-1.5 rounded-2xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 shadow-xl max-w-[94vw] overflow-x-auto">
        {ALL_TOOLS.filter((t) => t.mobileCore).map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => engineRef.current?.setActiveTool(tool.id)}
              aria-label={tool.label}
              className={`p-2.5 rounded-xl shrink-0 ${
                active
                  ? 'bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white'
                  : 'text-[#5B6476] dark:text-[#9299AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
        <button
          onClick={() => setMobileMoreOpen(!mobileMoreOpen)}
          aria-label="More tools"
          className="p-2.5 rounded-xl shrink-0 text-[#5B6476] dark:text-[#9299AA]"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {mobileMoreOpen && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 lg:hidden grid grid-cols-4 gap-1.5 p-2 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-2xl">
          {ALL_TOOLS.filter((t) => !t.mobileCore).map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                onClick={() => {
                  setMobileMoreOpen(false);
                  if (tool.id === 'image') {
                    imageInputRef.current?.click();
                    return;
                  }
                  engineRef.current?.setActiveTool(tool.id);
                }}
                className="flex flex-col items-center gap-1 p-2 rounded-xl text-[10px] text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Icon className="w-4 h-4" />
                {tool.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Modals & Panels */}
      <ParticipantsPanel
        open={showParticipantsPanel && isConnected}
        onClose={() => setModal('participants', false)}
        participants={participants}
        selfPeerId={peerId}
        isHost={isHost}
        showRemoteCursors={showRemoteCursors}
        followingPeerId={followingPeerId}
        onToggleShowCursors={() => setShowRemoteCursors(!showRemoteCursors)}
        onToggleFollow={(id) => setFollowingPeerId(followingPeerId === id ? null : id)}
        onChangePermission={(id, perm) => providerRef.current?.setParticipantPermission(id, perm)}
        onKickParticipant={(id) => providerRef.current?.kickParticipant(id)}
      />

      <ShareRoomModal
        open={showShareModal}
        onClose={() => setModal('share', false)}
        isConnected={isConnected}
        isHost={isHost}
        roomId={roomId}
        inviteToken={roomMeta.inviteToken}
        accessMode={roomMeta.accessMode}
        defaultPermission={roomMeta.defaultPermission}
        hasPassword={roomMeta.hasPassword}
        pendingRequests={pendingRequests}
        onStartRoom={(opts) => {
          const newRoomId = `OC-${nanoid(4).toUpperCase()}-${nanoid(4).toUpperCase()}`;
          void connectToRoom({
            targetRoomId: newRoomId,
            name: displayName,
            createIfMissing: true,
            accessMode: opts.accessMode,
            defaultPermission: opts.defaultPermission,
            password: opts.password,
          });
        }}
        onUpdateSettings={(opts) => providerRef.current?.updateRoomSettings(opts)}
        onApproveJoin={(id) => {
          providerRef.current?.approveJoin(id);
          setPendingRequests((prev) => prev.filter((r) => r.peerId !== id));
        }}
        onRejectJoin={(id) => {
          providerRef.current?.rejectJoin(id);
          setPendingRequests((prev) => prev.filter((r) => r.peerId !== id));
        }}
        onEndRoom={() => {
          providerRef.current?.endRoom();
          leaveRoom();
        }}
      />

      <JoinRoomModal
        open={showJoinModal}
        onClose={() => {
          setModal('join', false);
          setJoinError(null);
        }}
        defaultName={displayName}
        initialRoomCode={roomId || ''}
        initialError={joinError}
        onJoin={(params) => {
          void connectToRoom({
            targetRoomId: params.roomId,
            name: params.name,
            createIfMissing: false,
            password: params.password,
            inviteToken: params.inviteToken,
            signalingUrl: params.signalingUrl,
          });
        }}
      />

      <ExportModal
        open={showExportModal}
        onClose={() => setModal('export', false)}
        document={docMeta}
        objects={engineRef.current?.getObjects() ?? docMeta.objects}
        selectedIds={selectedIds}
        theme={theme}
      />

      <TemplatesModal
        open={showTemplatesModal}
        onClose={() => setModal('templates', false)}
        onSelectTemplate={(tpl) => void handleSelectTemplate(tpl)}
      />

      <ShortcutsModal
        open={showShortcutsModal}
        onClose={() => setModal('shortcuts', false)}
      />

      <DocsModal
        open={showDocsModal}
        onClose={() => setModal('docs', false)}
      />
    </div>
  );
};
