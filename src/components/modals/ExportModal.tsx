import React, { useState } from 'react';
import { Download, FileImage, FileCode, FileJson, FileText, X } from 'lucide-react';
import type { CanvasObject, OpenCanvasDocument } from '../../types/canvas';
import {
  downloadDataUrl,
  downloadTextOrBlob,
  exportToJSONString,
  exportToPDFBlob,
  exportToPNGDataUrl,
  exportToSVGString,
} from '../../export/exportUtils';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  document: OpenCanvasDocument;
  objects: CanvasObject[];
  selectedIds: string[];
  theme: 'dark' | 'light';
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  document: doc,
  objects,
  selectedIds,
  theme,
}) => {
  const [format, setFormat] = useState<'png' | 'svg' | 'json' | 'pdf'>('png');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [scale, setScale] = useState(2);
  const [backgroundColor, setBackgroundColor] = useState(theme === 'dark' ? '#0B0D12' : '#FFFFFF');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const safeTitle = (doc.title || 'opencanvas').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  const selectedSet = new Set(selectedIds);
  const hasSelection = selectedIds.length > 0;

  const handleExport = () => {
    setError(null);
    try {
      if (format === 'png') {
        const url = exportToPNGDataUrl(objects, selectedSet, {
          selectedOnly: selectedOnly && hasSelection,
          transparent,
          backgroundColor,
          scale,
          theme,
        });
        downloadDataUrl(url, `${safeTitle}.png`);
      } else if (format === 'svg') {
        const svg = exportToSVGString(objects, selectedSet, {
          selectedOnly: selectedOnly && hasSelection,
          transparent,
          backgroundColor,
          scale,
          theme,
        });
        downloadTextOrBlob(svg, `${safeTitle}.svg`, 'image/svg+xml;charset=utf-8');
      } else if (format === 'json') {
        const json = exportToJSONString({ ...doc, objects }, selectedOnly && hasSelection, selectedSet);
        downloadTextOrBlob(json, `${safeTitle}.opencanvas.json`, 'application/json');
      } else if (format === 'pdf') {
        const blob = exportToPDFBlob(objects, selectedSet, {
          selectedOnly: selectedOnly && hasSelection,
          transparent: false,
          backgroundColor,
          scale,
          theme,
        });
        downloadTextOrBlob(blob, `${safeTitle}.pdf`, 'application/pdf');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Export Canvas">
      <div className="w-full max-w-lg rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">Export Canvas</h2>
            <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-0.5">
              {objects.length} objects · {hasSelection ? `${selectedIds.length} selected` : 'Full canvas'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close export modal"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 mb-5">
          {[
            { id: 'png' as const, label: 'PNG', icon: FileImage },
            { id: 'svg' as const, label: 'SVG', icon: FileCode },
            { id: 'pdf' as const, label: 'PDF', icon: FileText },
            { id: 'json' as const, label: 'JSON', icon: FileJson },
          ].map((item) => {
            const Icon = item.icon;
            const active = format === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setFormat(item.id)}
                className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#6D5CFF] dark:border-[#8B7CFF] bg-[#6D5CFF]/10 dark:bg-[#8B7CFF]/15 text-[#6D5CFF] dark:text-[#8B7CFF]'
                    : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4 text-sm">
          {hasSelection && (
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#111827] dark:text-[#F5F6FA]">Export selected objects only</span>
              <input
                type="checkbox"
                checked={selectedOnly}
                onChange={(e) => setSelectedOnly(e.target.checked)}
                className="h-4 w-4 accent-[#8B7CFF]"
              />
            </label>
          )}

          {(format === 'png' || format === 'svg') && (
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#111827] dark:text-[#F5F6FA]">Transparent background</span>
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                className="h-4 w-4 accent-[#8B7CFF]"
              />
            </label>
          )}

          {format !== 'json' && (!transparent || format === 'pdf') && (
            <div className="flex items-center justify-between">
              <span className="text-[#111827] dark:text-[#F5F6FA]">Background color</span>
              <div className="flex items-center gap-2">
                {['#0B0D12', '#12151D', '#FFFFFF', '#F7F8FB'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setBackgroundColor(c)}
                    aria-label={`Set background ${c}`}
                    className={`w-6 h-6 rounded-md border ${
                      backgroundColor === c ? 'ring-2 ring-[#8B7CFF] border-transparent' : 'border-black/20 dark:border-white/20'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  aria-label="Custom background color"
                />
              </div>
            </div>
          )}

          {(format === 'png' || format === 'pdf') && (
            <div className="flex items-center justify-between">
              <span className="text-[#111827] dark:text-[#F5F6FA]">Resolution scale</span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-black/5 dark:bg-white/5">
                {[1, 2, 3].map((s) => (
                  <button
                    key={s}
                    onClick={() => setScale(s)}
                    className={`px-3 py-1 text-xs font-mono rounded-md transition-colors ${
                      scale === s
                        ? 'bg-white dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA] shadow-sm'
                        : 'text-[#5B6476] dark:text-[#9299AA]'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-black/10 dark:border-white/10">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export {format.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
};
