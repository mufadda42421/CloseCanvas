import { create } from 'zustand';
import { nanoid } from 'nanoid';
import type { ToolType, ViewportState } from '../types/canvas';

export type AppView = 'landing' | 'dashboard' | 'workspace';

const CURSOR_PALETTE = [
  '#8B7CFF',
  '#45D6C5',
  '#F59E0B',
  '#EC4899',
  '#38BDF8',
  '#10B981',
  '#FB7185',
];

function getInitialTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  const saved = window.localStorage.getItem('opencanvas_theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'dark';
}

function getOrCreateIdentity(): { peerId: string; name: string; color: string } {
  if (typeof window === 'undefined') {
    return { peerId: `peer_${nanoid(8)}`, name: 'Designer', color: '#8B7CFF' };
  }
  let peerId = window.localStorage.getItem('opencanvas_peer_id');
  if (!peerId) {
    peerId = `peer_${nanoid(8)}`;
    window.localStorage.setItem('opencanvas_peer_id', peerId);
  }
  const name = window.localStorage.getItem('opencanvas_display_name') || 'Canvas Creator';
  let color = window.localStorage.getItem('opencanvas_cursor_color');
  if (!color) {
    color = CURSOR_PALETTE[Math.floor(Math.random() * CURSOR_PALETTE.length)];
    window.localStorage.setItem('opencanvas_cursor_color', color);
  }
  return { peerId, name, color };
}

interface AppStoreState {
  theme: 'dark' | 'light';
  view: AppView;
  activeDocId: string | null;
  activeTool: ToolType;
  viewport: ViewportState;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
  saveError: string | null;

  peerId: string;
  displayName: string;
  cursorColor: string;
  showRemoteCursors: boolean;
  followingPeerId: string | null;

  pendingRoomJoin: {
    roomId: string;
    inviteToken?: string;
    signalingUrl?: string;
    password?: string;
  } | null;

  showExportModal: boolean;
  showTemplatesModal: boolean;
  showShortcutsModal: boolean;
  showShareModal: boolean;
  showJoinModal: boolean;
  showDocsModal: boolean;
  showParticipantsPanel: boolean;

  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setView: (view: AppView) => void;
  setActiveDocId: (id: string | null) => void;
  setActiveTool: (tool: ToolType) => void;
  setViewport: (vp: ViewportState) => void;
  setHistoryFlags: (canUndo: boolean, canRedo: boolean) => void;
  setSaveStatus: (status: 'saved' | 'saving' | 'error', error?: string | null) => void;
  setDisplayName: (name: string) => void;
  setShowRemoteCursors: (show: boolean) => void;
  setFollowingPeerId: (peerId: string | null) => void;
  setPendingRoomJoin: (join: { roomId: string; inviteToken?: string; signalingUrl?: string; password?: string } | null) => void;

  setModal: (
    modal: 'export' | 'templates' | 'shortcuts' | 'share' | 'join' | 'docs' | 'participants',
    open: boolean,
  ) => void;
}

const identity = getOrCreateIdentity();

export const useAppStore = create<AppStoreState>((set, get) => ({
  theme: getInitialTheme(),
  view: 'landing',
  activeDocId: null,
  activeTool: 'select',
  viewport: { x: 0, y: 0, zoom: 1 },
  canUndo: false,
  canRedo: false,
  saveStatus: 'saved',
  saveError: null,

  peerId: identity.peerId,
  displayName: identity.name,
  cursorColor: identity.color,
  showRemoteCursors: true,
  followingPeerId: null,

  pendingRoomJoin: null,

  showExportModal: false,
  showTemplatesModal: false,
  showShortcutsModal: false,
  showShareModal: false,
  showJoinModal: false,
  showDocsModal: false,
  showParticipantsPanel: false,

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      window.localStorage.setItem('opencanvas_theme', theme);
    }
    set({ theme });
  },
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },
  setView: (view) => set({ view }),
  setActiveDocId: (activeDocId) => set({ activeDocId }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setViewport: (viewport) => set({ viewport }),
  setHistoryFlags: (canUndo, canRedo) => set({ canUndo, canRedo }),
  setSaveStatus: (saveStatus, saveError = null) => set({ saveStatus, saveError }),
  setDisplayName: (displayName) => {
    const clean = displayName.trim().slice(0, 40) || 'Canvas Creator';
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('opencanvas_display_name', clean);
    }
    set({ displayName: clean });
  },
  setShowRemoteCursors: (showRemoteCursors) => set({ showRemoteCursors }),
  setFollowingPeerId: (followingPeerId) => set({ followingPeerId }),
  setPendingRoomJoin: (pendingRoomJoin) => set({ pendingRoomJoin }),

  setModal: (modal, open) => {
    switch (modal) {
      case 'export':
        set({ showExportModal: open });
        break;
      case 'templates':
        set({ showTemplatesModal: open });
        break;
      case 'shortcuts':
        set({ showShortcutsModal: open });
        break;
      case 'share':
        set({ showShareModal: open });
        break;
      case 'join':
        set({ showJoinModal: open });
        break;
      case 'docs':
        set({ showDocsModal: open });
        break;
      case 'participants':
        set({ showParticipantsPanel: open });
        break;
    }
  },
}));
