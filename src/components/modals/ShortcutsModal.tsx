import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const TOOL_SHORTCUTS = [
  { key: 'V', label: 'Selection tool' },
  { key: 'H', label: 'Hand / Pan tool' },
  { key: 'P', label: 'Freehand Pencil' },
  { key: 'R', label: 'Rectangle' },
  { key: 'U', label: 'Rounded Rectangle' },
  { key: 'C', label: 'Circle' },
  { key: 'O', label: 'Ellipse' },
  { key: 'D', label: 'Diamond' },
  { key: 'L', label: 'Line' },
  { key: 'A', label: 'Arrow' },
  { key: 'T', label: 'Text' },
  { key: 'N', label: 'Sticky Note' },
  { key: 'E', label: 'Eraser' },
];

const ACTION_SHORTCUTS = [
  { key: 'Space + Drag', label: 'Temporary pan canvas' },
  { key: 'Ctrl / Cmd + Z', label: 'Undo' },
  { key: 'Ctrl / Cmd + Shift + Z', label: 'Redo' },
  { key: 'Ctrl / Cmd + C', label: 'Copy selection' },
  { key: 'Ctrl / Cmd + V', label: 'Paste selection' },
  { key: 'Ctrl / Cmd + X', label: 'Cut selection' },
  { key: 'Ctrl / Cmd + D', label: 'Duplicate selection' },
  { key: 'Ctrl / Cmd + G', label: 'Group selected objects' },
  { key: 'Ctrl / Cmd + Shift + G', label: 'Ungroup objects' },
  { key: 'Ctrl / Cmd + A', label: 'Select all objects' },
  { key: 'Ctrl / Cmd + S', label: 'Save to IndexedDB' },
  { key: 'Delete / Backspace', label: 'Delete selection' },
  { key: 'Escape', label: 'Deselect / Cancel action' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF]" />
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">Keyboard Shortcuts</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close shortcuts modal"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="text-xs font-semibold text-[#5B6476] dark:text-[#9299AA] mb-3">Drawing Tools</h3>
            <div className="space-y-2">
              {TOOL_SHORTCUTS.map((item) => (
                <div key={item.key} className="flex items-center justify-between text-sm py-1 border-b border-black/5 dark:border-white/5">
                  <span className="text-[#111827] dark:text-[#F5F6FA]">{item.label}</span>
                  <kbd className="px-2 py-0.5 text-xs font-mono rounded bg-black/5 dark:bg-white/10 text-[#111827] dark:text-[#F5F6FA]">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#5B6476] dark:text-[#9299AA] mb-3">Editing & Navigation</h3>
            <div className="space-y-2">
              {ACTION_SHORTCUTS.map((item) => (
                <div key={item.key} className="flex items-center justify-between text-sm py-1 border-b border-black/5 dark:border-white/5">
                  <span className="text-[#111827] dark:text-[#F5F6FA]">{item.label}</span>
                  <kbd className="px-2 py-0.5 text-xs font-mono rounded bg-black/5 dark:bg-white/10 text-[#111827] dark:text-[#F5F6FA]">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
