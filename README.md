# OpenCanvas

**OpenCanvas — Create freely. Collaborate freely. Own your canvas.**

OpenCanvas is a free, local-first infinite canvas whiteboard and collaborative diagramming studio inspired by Excalidraw, Linear, and Figma. Users can draw, diagram, brainstorm, organize boards into folders, export crisp assets, and collaborate in real time without creating an account or paying for a subscription.

## Screenshots

- **Landing Page**: Animated live WebRTC topology canvas preview, clickable example diagrams, local-first privacy overview, and light/dark themes.
- **Workspace Dashboard**: Grid and list document views, folder organization, instant search, live canvas thumbnails, and JSON import.
- **Infinite Canvas Workspace**: 16 drawing tools, context-aware properties panel, inline text/sticky note editing, live participant cursors, and viewport zoom controls.

## Key Features

- **16 Drawing & Diagramming Tools**: Selection, Hand Pan, Pressure-Sensitive Pencil, Rectangle, Rounded Rectangle, Circle, Ellipse, Diamond, Line, Arrow, Double Arrow, Text, Sticky Note, Image (upload/drag-drop/paste), Eraser, and Laser Pointer.
- **Selection & Editing**: Single/multi-select, marquee box selection, drag, 8-handle resize (with Shift aspect ratio lock), rotation snapping, copy/cut/paste/duplicate, group/ungroup, lock/unlock, bring forward/send backward, and delta-based Undo/Redo.
- **Local-First Persistence**: All solo documents, folders, and images are stored locally in IndexedDB via Dexie.js with debounced autosaving and schema versioning (`schemaVersion: 1`). Works completely offline without any backend server.
- **Genuine Real-Time Collaboration**: Powered by Yjs CRDTs (`Y.Map` per-object property merging) + native WebRTC DataChannels + WebSocket signaling (`ws`) with automatic WebSocket relay fallback behind restrictive NATs, live cursors, remote selection outlines, viewport follow, invite-only host approval, scrypt-verified room passwords, and `Can edit` / `View only` permissions.
- **Local Wi-Fi Rooms**: Connect directly to a teammate's LAN signaling host URL on the same Wi-Fi network without relying on public cloud relays.
- **Export & Import**: Export full canvas or selected objects as **PNG** (1x–3x, optional transparency), true vector **SVG**, client-side **PDF** (`jsPDF`), or validated **JSON**.
- **10 Editable Templates**: Flowchart, Mind Map, Brainstorming Board, Project Roadmap, Wireframe, Organization Chart, User Journey Map, Network Diagram, Database Diagram, and Meeting Notes.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Lucide React, Motion
- **Drawing Engine**: Custom modular HTML5 Canvas 2D engine, Pointer Events API, Spatial Hash Grid, `requestAnimationFrame`
- **Local Storage**: IndexedDB via Dexie.js
- **Collaboration & Backend**: Yjs, `y-protocols/awareness`, WebRTC `RTCDataChannel`, Node.js + Express + `ws` WebSocket signaling server
- **Export**: Canvas 2D PNG, XML Vector SVG, `jsPDF` client-side PDF, Schema-validated JSON
- **Testing**: Vitest (`jsdom` + `fake-indexeddb`) and Playwright

## Architecture

```
opencanvas/
├── server.ts                      # Express HTTP + Vite dev/static server + WS signaling entry
├── server/
│   └── signaling.ts               # Rate-limited WebSocket signaling, room access, scrypt auth, relay fallback
├── src/
│   ├── engine/                    # Modular infinite canvas engine (Camera, Renderer, SpatialIndex, History, Selection, 16 tools)
│   ├── collaboration/             # WebRTCYjsProvider (DataChannel mesh + WS fallback) & YjsCanvasBinding
│   ├── storage/                   # Dexie.js IndexedDB persistence & thumbnail generator
│   ├── export/                    # PNG, vector SVG, client-side PDF, and validated JSON import/export
│   ├── templates/                 # 10 editable diagram templates
│   ├── stores/                    # Zustand UI & identity store
│   ├── components/                # PropertiesPanel and modals (Share, Join, Participants, Export, Templates, Shortcuts, Docs)
│   └── pages/                     # LandingPage, DashboardPage, WorkspacePage
├── coturn/                        # Hardened coturn TURN server sample configuration
├── tests/
│   ├── unit/                      # Vitest unit & integration suites
│   └── e2e/                       # Playwright end-to-end tests
├── Dockerfile
└── docker-compose.yml
```

## Installation & Development

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

### Running Tests

```bash
# Unit & integration tests
npm test

# Typecheck & production build
npm run lint
npm run build

# End-to-end Playwright tests (with server running on port 3000)
npm run test:e2e
```

## Production Build & Deployment

### Single Node.js Server (Signaling + Frontend)

```bash
npm run build
NODE_ENV=production node server.ts
```

### Vercel + Separate Signaling Server

The React/Vite frontend builds cleanly to `dist/` (`npm run build`) for static hosting on Vercel. Solo mode works 100% client-side with zero backend required. To enable multiplayer rooms from a static Vercel deployment, deploy `server.ts` on any Node.js host (Fly.io, Render, Railway, VPS, or Docker) and set `VITE_SIGNALING_URL=wss://your-signaling-host.example.com/ws` in Vercel environment variables.

### Docker & Self-Hosted TURN (coturn)

```bash
# App + signaling only
docker compose up -d --build

# App + signaling + self-hosted coturn TURN relay
docker compose --profile turn up -d --build
```

Configure STUN/TURN in `.env`:

```env
VITE_STUN_URLS="stun:stun.l.google.com:19302"
VITE_TURN_URL="turn:turn.example.com:3478"
VITE_TURN_USERNAME="opencanvas"
VITE_TURN_CREDENTIAL="your-turn-secret"
```

## Privacy & Limitations

- **Solo Mode Privacy**: Solo drawings, folders, and images remain strictly in browser IndexedDB and never leave your device.
- **Collaboration Data**: When joining a room, your display name, cursor position, selection IDs, and Yjs canvas updates are shared with active participants in that room via WebRTC DataChannels (and via the signaling WebSocket if P2P ICE traversal falls back to relay). Room state is ephemeral in memory and is not persisted on the server.
- **Local Wi-Fi Rooms**: Browsers do not expose raw mDNS/UDP LAN discovery to web pages, so Local Rooms use a manual LAN host URL (`ws://<LAN-IP>:3000/ws`) and room code. Some browsers restrict WebRTC on non-localhost plain HTTP origins; OpenCanvas automatically falls back to WebSocket Yjs sync in that case.
- **Mesh Capacity**: WebRTC mesh rooms are capped at 10 participants to maintain smooth client performance.
