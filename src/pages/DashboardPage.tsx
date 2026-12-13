import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  FileUp,
  Folder,
  FolderPlus,
  Grid,
  Home,
  LayoutTemplate,
  List,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Users,
  Edit3,
} from 'lucide-react';
import {
  createFolder,
  createNewDocument,
  deleteDocument,
  deleteFolder,
  duplicateDocument,
  listDocuments,
  listFolders,
  moveDocumentToFolder,
  renameDocument,
  saveDocument,
} from '../storage/db';
import { parseAndValidateImportedJSON } from '../export/exportUtils';
import type { CanvasFolder, OpenCanvasDocument } from '../types/canvas';

interface DashboardPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onGoHome: () => void;
  onOpenDocument: (docId: string) => void;
  onOpenTemplates: () => void;
  onJoinRoom: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  theme,
  onToggleTheme,
  onGoHome,
  onOpenDocument,
  onOpenTemplates,
  onJoinRoom,
}) => {
  const [documents, setDocuments] = useState<OpenCanvasDocument[]>([]);
  const [folders, setFolders] = useState<CanvasFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const importRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [docs, flds] = await Promise.all([listDocuments(), listFolders()]);
      setDocuments(docs);
      setFolders(flds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read IndexedDB storage.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateCanvas = async () => {
    const folderId = selectedFolderId === 'all' ? null : selectedFolderId;
    const doc = await createNewDocument('Untitled Canvas', folderId);
    onOpenDocument(doc.id);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const folder = await createFolder(newFolderName);
    setFolders((prev) => [...prev, folder]);
    setNewFolderName('');
    setShowFolderInput(false);
    setSelectedFolderId(folder.id);
  };

  const handleDeleteFolder = async (id: string) => {
    await deleteFolder(id);
    if (selectedFolderId === id) setSelectedFolderId('all');
    await loadAll();
  };

  const handleDuplicate = async (id: string) => {
    await duplicateDocument(id);
    await loadAll();
  };

  const handleDeleteDoc = async (id: string) => {
    await deleteDocument(id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const handleRenameSubmit = async (id: string) => {
    if (renameText.trim()) {
      await renameDocument(id, renameText);
      setDocuments((prev) =>
        prev.map((d) => (d.id === id ? { ...d, title: renameText.trim(), updatedAt: Date.now() } : d)),
      );
    }
    setRenamingId(null);
  };

  const handleMoveFolder = async (docId: string, folderId: string | null) => {
    await moveDocumentToFolder(docId, folderId);
    setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, folderId } : d)));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const validation = parseAndValidateImportedJSON(text);
      if (!validation.valid || !validation.document) {
        setError(validation.error || 'Invalid OpenCanvas file.');
        return;
      }
      const imported = await saveDocument({
        ...validation.document,
        id: `doc_${Date.now().toString(36)}`,
        folderId: selectedFolderId === 'all' ? null : selectedFolderId,
      });
      onOpenDocument(imported.id);
    } catch {
      setError('Failed to import JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const filteredDocs = documents.filter((doc) => {
    if (selectedFolderId !== 'all' && (doc.folderId ?? null) !== selectedFolderId) {
      return false;
    }
    if (searchQuery.trim()) {
      return doc.title.toLowerCase().includes(searchQuery.trim().toLowerCase());
    }
    return true;
  });

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F7F8FB] dark:bg-[#0B0D12] text-[#111827] dark:text-[#F5F6FA]">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-black/10 dark:border-white/10 bg-white dark:bg-[#12151D] p-4 flex flex-col gap-5 shrink-0">
        <div className="flex items-center justify-between">
          <button
            onClick={onGoHome}
            className="text-lg font-bold font-display tracking-tight hover:opacity-80"
          >
            OpenCanvas
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={onGoHome}
              aria-label="Landing page"
              className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <button
            onClick={handleCreateCanvas}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-sm font-semibold hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            New Canvas
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onOpenTemplates}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Templates
            </button>
            <button
              onClick={onJoinRoom}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Users className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#45D6C5]" />
              Join Room
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-[#5B6476] dark:text-[#9299AA]">Folders</span>
            <button
              onClick={() => setShowFolderInput(!showFolderInput)}
              aria-label="Create folder"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-[#5B6476] dark:text-[#9299AA]"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          {showFolderInput && (
            <form onSubmit={handleCreateFolder} className="flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#0B0D12]"
                autoFocus
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-xs font-medium"
              >
                Add
              </button>
            </form>
          )}

          <nav className="space-y-1">
            <button
              onClick={() => setSelectedFolderId('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
                selectedFolderId === 'all'
                  ? 'bg-[#6D5CFF]/10 dark:bg-[#8B7CFF]/15 text-[#6D5CFF] dark:text-[#8B7CFF] font-medium'
                  : 'text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <span>All Canvases</span>
              <span className="text-xs font-mono tabular-nums">{documents.length}</span>
            </button>

            {folders.map((folder) => {
              const count = documents.filter((d) => d.folderId === folder.id).length;
              return (
                <div key={folder.id} className="group flex items-center gap-1">
                  <button
                    onClick={() => setSelectedFolderId(folder.id)}
                    className={`flex-1 flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors min-w-0 ${
                      selectedFolderId === folder.id
                        ? 'bg-[#6D5CFF]/10 dark:bg-[#8B7CFF]/15 text-[#6D5CFF] dark:text-[#8B7CFF] font-medium'
                        : 'text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{folder.name}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums">{count}</span>
                  </button>
                  <button
                    onClick={() => handleDeleteFolder(folder.id)}
                    aria-label={`Delete folder ${folder.name}`}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="text-[11px] text-[#5B6476] dark:text-[#9299AA] pt-3 border-t border-black/10 dark:border-white/10">
          Stored locally in browser IndexedDB
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold font-display">
              {selectedFolderId === 'all'
                ? 'Your Canvases'
                : folders.find((f) => f.id === selectedFolderId)?.name || 'Folder'}
            </h1>
            <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-0.5">
              {filteredDocs.length} {filteredDocs.length === 1 ? 'document' : 'documents'} · Autosaved locally
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6476] dark:text-[#9299AA]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search canvases..."
                className="pl-9 pr-3 py-2 text-sm rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] w-56 focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
              />
            </div>

            <input
              ref={importRef}
              type="file"
              accept=".json,.opencanvas.json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] text-xs font-medium hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF]"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import JSON
            </button>

            <div className="flex items-center p-1 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27]">
              <button
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-lg ${
                  viewMode === 'grid'
                    ? 'bg-black/5 dark:bg-white/10 text-[#111827] dark:text-[#F5F6FA]'
                    : 'text-[#5B6476] dark:text-[#9299AA]'
                }`}
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`p-1.5 rounded-lg ${
                  viewMode === 'list'
                    ? 'bg-black/5 dark:bg-white/10 text-[#111827] dark:text-[#F5F6FA]'
                    : 'text-[#5B6476] dark:text-[#9299AA]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-56 rounded-2xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-[#181D27]/60 animate-pulse"
              />
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 p-12 text-center">
            <h2 className="text-base font-semibold">No canvases found</h2>
            <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-1 mb-5">
              Create a blank infinite canvas, import a JSON file, or start from one of 10 templates.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={handleCreateCanvas}
                className="px-4 py-2 rounded-xl bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-sm font-medium"
              >
                Create New Canvas
              </button>
              <button
                onClick={onOpenTemplates}
                className="px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium"
              >
                Browse Templates
              </button>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] overflow-hidden flex flex-col hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF] transition-colors"
              >
                <button
                  onClick={() => onOpenDocument(doc.id)}
                  className="h-40 w-full bg-[#EEF0F6] dark:bg-[#12151D] flex items-center justify-center overflow-hidden border-b border-black/5 dark:border-white/5"
                >
                  {doc.thumbnail ? (
                    <img
                      src={doc.thumbnail}
                      alt={doc.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-xs text-[#5B6476] dark:text-[#9299AA]">
                      {doc.objects.length} objects
                    </span>
                  )}
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    {renamingId === doc.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(doc.id);
                        }}
                      >
                        <input
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => void handleRenameSubmit(doc.id)}
                          autoFocus
                          className="w-full px-2 py-1 text-sm rounded border border-[#8B7CFF] bg-transparent"
                        />
                      </form>
                    ) : (
                      <button
                        onClick={() => onOpenDocument(doc.id)}
                        className="text-left text-sm font-semibold hover:text-[#6D5CFF] dark:hover:text-[#8B7CFF] truncate block w-full"
                      >
                        {doc.title}
                      </button>
                    )}
                    <div className="text-[11px] text-[#5B6476] dark:text-[#9299AA] font-mono tabular-nums mt-1">
                      {formatDate(doc.updatedAt)} · {doc.objects.length} items
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/5">
                    <select
                      aria-label={`Move ${doc.title} to folder`}
                      value={doc.folderId ?? ''}
                      onChange={(e) => void handleMoveFolder(doc.id, e.target.value || null)}
                      className="text-[11px] px-2 py-1 rounded border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] max-w-[120px]"
                    >
                      <option value="">No Folder</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setRenamingId(doc.id);
                          setRenameText(doc.title);
                        }}
                        title="Rename"
                        className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDuplicate(doc.id)}
                        title="Duplicate"
                        className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDeleteDoc(doc.id)}
                        title="Delete"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] divide-y divide-black/5 dark:divide-white/5">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                <button
                  onClick={() => onOpenDocument(doc.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="text-sm font-semibold truncate">{doc.title}</div>
                  <div className="text-xs text-[#5B6476] dark:text-[#9299AA] font-mono tabular-nums">
                    {formatDate(doc.updatedAt)} · {doc.objects.length} items
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => void handleDuplicate(doc.id)}
                    title="Duplicate"
                    className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => void handleDeleteDoc(doc.id)}
                    title="Delete"
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
