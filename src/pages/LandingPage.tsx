import React, { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Download,
  FileCode,
  FileImage,
  FileJson,
  FileText,
  HardDrive,
  Layers,
  Lock,
  Moon,
  Share2,
  Sun,
  Users,
  Wifi,
} from 'lucide-react';
import { CANVAS_TEMPLATES, type CanvasTemplate } from '../templates/templates';
import { Camera } from '../engine/Camera';
import { getCombinedBounds } from '../engine/Geometry';
import { Renderer } from '../engine/Renderer';

interface LandingPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onStartDrawing: () => void;
  onOpenDashboard: () => void;
  onJoinRoom: () => void;
  onOpenTemplate: (template: CanvasTemplate) => void;
  onOpenDocs: () => void;
}

const PREVIEW_TEMPLATE_IDS = ['flowchart', 'network-diagram', 'mind-map', 'wireframe'];

const TemplateMiniCanvas: React.FC<{ template: CanvasTemplate; theme: 'dark' | 'light' }> = ({
  template,
  theme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const objects = template.buildObjects();
    const width = 360;
    const height = 210;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const camera = new Camera();
    const bounds = getCombinedBounds(objects);
    if (bounds) {
      camera.zoomToBounds(bounds, width, height, 28);
    }
    const renderer = new Renderer();
    renderer.render(ctx, width, height, dpr, camera, objects, {
      theme,
      background: theme === 'dark' ? '#12151D' : '#FFFFFF',
      selectedIds: new Set(),
      hoveredId: null,
      marqueeBounds: null,
      draftObject: null,
      editingObjectId: null,
      laserPoints: [],
      remoteCursors: [],
      showGrid: true,
    });
  }, [template, theme]);

  return <canvas ref={canvasRef} className="w-full h-44 rounded-lg block" />;
};

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  onStartDrawing,
  onOpenDashboard,
  onJoinRoom,
  onOpenTemplate,
  onOpenDocs,
}) => {
  const heroCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = heroCanvasRef.current;
    if (!canvas) return;
    const objects = CANVAS_TEMPLATES[7].buildObjects(); // Network diagram
    const renderer = new Renderer();
    const camera = new Camera();
    let raf = 0;
    let start = performance.now();

    const drawFrame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(260, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const bounds = getCombinedBounds(objects);
      if (bounds) camera.zoomToBounds(bounds, width, height, 42);

      const t = (now - start) / 1000;
      const cursors = [
        {
          peerId: 'p1',
          name: 'Maya',
          color: '#8B7CFF',
          x: 240 + Math.cos(t * 0.9) * 110,
          y: 220 + Math.sin(t * 1.1) * 55,
          selectedIds: [objects[1]?.id].filter(Boolean),
          lastActive: Date.now(),
        },
        {
          peerId: 'p2',
          name: 'Liam',
          color: '#45D6C5',
          x: 520 + Math.sin(t * 0.8) * 90,
          y: 190 + Math.cos(t * 1.2) * 50,
          selectedIds: [objects[2]?.id].filter(Boolean),
          lastActive: Date.now(),
        },
      ];

      renderer.render(ctx, width, height, dpr, camera, objects, {
        theme,
        background: theme === 'dark' ? '#12151D' : '#FFFFFF',
        selectedIds: new Set(),
        hoveredId: null,
        marqueeBounds: null,
        draftObject: null,
        editingObjectId: null,
        laserPoints: [],
        remoteCursors: cursors,
        showGrid: true,
      });

      raf = requestAnimationFrame(drawFrame);
    };

    raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  const featuredTemplates = CANVAS_TEMPLATES.filter((t) => PREVIEW_TEMPLATE_IDS.includes(t.id));

  return (
    <div className="min-h-screen bg-[#F7F8FB] dark:bg-[#0B0D12] text-[#111827] dark:text-[#F5F6FA]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-black/10 dark:border-white/10 bg-[#F7F8FB]/95 dark:bg-[#0B0D12]/95">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight font-display text-[#111827] dark:text-[#F5F6FA] whitespace-nowrap shrink-0"
          >
            OpenCanvas
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5B6476] dark:text-[#9299AA]">
            <a href="#features" className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#privacy" className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Privacy
            </a>
            <a href="#collaboration" className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Collaboration
            </a>
            <a href="#formats" className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Formats
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onStartDrawing}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              Start Drawing
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top">
        <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
                Open-source whiteboard · Local-first IndexedDB · Peer-to-peer WebRTC
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] font-display [text-wrap:balance]">
                Your Ideas Deserve an Infinite Canvas.
              </h1>

              <p className="text-base sm:text-lg text-[#5B6476] dark:text-[#9299AA] max-w-xl leading-relaxed">
                Draw, brainstorm, design and collaborate. Alone or together. Completely free.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={onStartDrawing}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                >
                  Start Drawing
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onJoinRoom}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold border border-black/15 dark:border-white/15 bg-white dark:bg-[#181D27] text-[#111827] dark:text-[#F5F6FA] hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF] transition-colors whitespace-nowrap shrink-0"
                >
                  <Users className="w-4 h-4 text-[#0D9488] dark:text-[#45D6C5]" />
                  Join a Room
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center px-4 py-3 rounded-xl text-sm font-medium text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] whitespace-nowrap shrink-0"
                >
                  Explore Features
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-4 text-xs text-[#5B6476] dark:text-[#9299AA]">
                <button onClick={onOpenDashboard} className="hover:underline underline-offset-4">
                  Open Workspace Dashboard
                </button>
                <span aria-hidden="true">·</span>
                <button onClick={onToggleTheme} className="inline-flex items-center gap-1.5 hover:underline underline-offset-4">
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#12151D] p-3 shadow-xl">
                <div className="flex items-center justify-between px-3 py-2 border-b border-black/5 dark:border-white/5 mb-2">
                  <span className="text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
                    Live Canvas Preview · WebRTC Mesh Topology
                  </span>
                  <button
                    onClick={() => onOpenTemplate(CANVAS_TEMPLATES[7])}
                    className="text-xs font-medium text-[#6D5CFF] dark:text-[#8B7CFF] hover:underline"
                  >
                    Edit this diagram
                  </button>
                </div>
                <canvas
                  ref={heroCanvasRef}
                  className="w-full h-[340px] rounded-xl block"
                  aria-label="Animated OpenCanvas preview"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Example Diagrams */}
        <section className="border-t border-black/10 dark:border-white/10 bg-[#EEF0F6]/50 dark:bg-[#12151D]/60 py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">
                  Start from an editable diagram
                </h2>
                <p className="text-sm text-[#5B6476] dark:text-[#9299AA] mt-1.5">
                  Click any example below to open it directly on your infinite canvas.
                </p>
              </div>
              <button
                onClick={onOpenDashboard}
                className="text-sm font-medium text-[#6D5CFF] dark:text-[#8B7CFF] hover:underline self-start sm:self-auto"
              >
                Browse all 10 templates
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => onOpenTemplate(tpl)}
                  className="text-left rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-3.5 hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF] transition-colors group"
                >
                  <TemplateMiniCanvas template={tpl} theme={theme} />
                  <div className="mt-3 px-1">
                    <div className="text-xs text-[#5B6476] dark:text-[#9299AA]">{tpl.category}</div>
                    <div className="text-sm font-semibold text-[#111827] dark:text-[#F5F6FA] mt-0.5 group-hover:text-[#6D5CFF] dark:group-hover:text-[#8B7CFF]">
                      {tpl.title}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Feature Showcase */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-20">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">
              Built like a precision graphics tool
            </h2>
            <p className="text-sm sm:text-base text-[#5B6476] dark:text-[#9299AA] mt-2">
              A modular HTML5 Canvas engine with spatial indexing, smooth pressure strokes, and zero-lag transforms.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-2 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-7">
              <Layers className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF] mb-4" />
              <h3 className="text-lg font-semibold mb-2">01. Sixteen Native Drawing & Diagramming Tools</h3>
              <p className="text-sm text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
                Selection, hand pan, pressure-sensitive pencil, rectangles, rounded rectangles, circles, ellipses, diamonds, lines, single and double arrows, rich inline text, multi-color sticky notes, image uploads, eraser, and live laser pointer.
              </p>
            </div>

            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-7">
              <Share2 className="w-5 h-5 text-[#0D9488] dark:text-[#45D6C5] mb-4" />
              <h3 className="text-lg font-semibold mb-2">02. Delta Undo & Grouping</h3>
              <p className="text-sm text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
                Multi-select marquee, 8-handle aspect resize, rotation snapping, layer ordering, locking, and compact delta undo/redo history.
              </p>
            </div>
          </div>
        </section>

        {/* Local-First Privacy */}
        <section id="privacy" className="border-t border-black/10 dark:border-white/10 bg-[#EEF0F6]/50 dark:bg-[#12151D]/60 py-20">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-[#45D6C5]">
                <HardDrive className="w-4 h-4" />
                Local-First Architecture
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">
                Your solo canvases never leave your device
              </h2>
              <p className="text-sm sm:text-base text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
                OpenCanvas saves every solo board, folder, and embedded image straight into your browser&apos;s IndexedDB via Dexie.js. No mandatory accounts, no tracking pixels, and full offline functionality even when no server is running.
              </p>
            </div>

            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-6 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-[#6D5CFF] dark:text-[#8B7CFF] mt-1 shrink-0" />
                <div>
                  <div className="font-semibold">Zero Cloud Lock-In</div>
                  <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-0.5">
                    Every document can be exported as standard JSON, vector SVG, PNG, or PDF anytime.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 pt-3 border-t border-black/5 dark:border-white/5">
                <Users className="w-4 h-4 text-[#0D9488] dark:text-[#45D6C5] mt-1 shrink-0" />
                <div>
                  <div className="font-semibold">Transparent Collaboration Scope</div>
                  <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-0.5">
                    Only when you actively start or join a room are canvas CRDT updates and cursor coordinates shared with peers in that room.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Free Collaboration & Local Rooms */}
        <section id="collaboration" className="max-w-7xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#6D5CFF] dark:text-[#8B7CFF]">
                <Wifi className="w-4 h-4" />
                Yjs + WebRTC DataChannels
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">
                Real-time multiplayer without paywalls
              </h2>
              <p className="text-sm sm:text-base text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
                Collaborate with live cursors, remote selection highlights, viewport following, and host permissions (`Can edit` / `View only`). Self-host the lightweight Node.js signaling server and optional coturn TURN relay, or connect over your local Wi-Fi using Local Rooms.
              </p>
              <div className="pt-2">
                <button
                  onClick={onJoinRoom}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-black/15 dark:border-white/15 hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF]"
                >
                  Join or Connect Local Room
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Conflict-Free CRDTs',
                  body: 'Yjs merges simultaneous edits per object property without overwriting collaborators.',
                },
                {
                  title: 'Host Controls',
                  body: 'Password-gate rooms, approve invite-only guests, switch view/edit roles, or end sessions.',
                },
                {
                  title: 'Local Wi-Fi Rooms',
                  body: 'Point directly to a teammate’s LAN signaling host address on the same network.',
                },
                {
                  title: 'Resilient Fallback',
                  body: 'Direct WebRTC DataChannels when available, with automatic WebSocket relay fallback.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-5"
                >
                  <div className="text-sm font-semibold">{card.title}</div>
                  <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-1.5 leading-relaxed">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Supported Export Formats */}
        <section id="formats" className="border-t border-black/10 dark:border-white/10 bg-[#EEF0F6]/50 dark:bg-[#12151D]/60 py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold font-display tracking-tight">
                  Export anywhere without watermarks
                </h2>
                <p className="text-sm text-[#5B6476] dark:text-[#9299AA] mt-1.5">
                  Export the complete board or only selected objects in crisp raster or vector formats.
                </p>
              </div>
              <button
                onClick={onStartDrawing}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#6D5CFF] dark:text-[#8B7CFF] hover:underline"
              >
                <Download className="w-4 h-4" />
                Try exporting on canvas
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { icon: FileImage, title: 'PNG', desc: '1x–3x HiDPI export with transparent or custom backgrounds.' },
                { icon: FileCode, title: 'SVG', desc: 'True vector paths, shapes, arrowheads, and text elements.' },
                { icon: FileText, title: 'PDF', desc: 'Client-side PDF generation sized cleanly to your diagram.' },
                { icon: FileJson, title: 'JSON', desc: 'Schema-validated OpenCanvas source files you own forever.' },
              ].map((fmt) => {
                const Icon = fmt.icon;
                return (
                  <div
                    key={fmt.title}
                    className="rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-5"
                  >
                    <Icon className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF] mb-3" />
                    <div className="text-base font-semibold">{fmt.title}</div>
                    <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-1.5 leading-relaxed">
                      {fmt.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-black/10 dark:border-white/10 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B6476] dark:text-[#9299AA]">
          <div>
            <span className="font-semibold text-[#111827] dark:text-[#F5F6FA]">OpenCanvas</span> — Create freely. Collaborate freely. Own your canvas.
          </div>
          <div className="flex items-center gap-6">
            <button onClick={onOpenDocs} className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline">
              Documentation
            </button>
            <button onClick={onOpenDashboard} className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline">
              Dashboard
            </button>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#111827] dark:hover:text-[#F5F6FA] hover:underline"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
