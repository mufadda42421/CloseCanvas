import React, { useState } from 'react';
import { LayoutTemplate, X } from 'lucide-react';
import { CANVAS_TEMPLATES, type CanvasTemplate } from '../../templates/templates';

interface TemplatesModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: CanvasTemplate) => void;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({ open, onClose, onSelectTemplate }) => {
  const [category, setCategory] = useState<string>('All');
  if (!open) return null;

  const categories = ['All', ...Array.from(new Set(CANVAS_TEMPLATES.map((t) => t.category)))];
  const filtered =
    category === 'All' ? CANVAS_TEMPLATES : CANVAS_TEMPLATES.filter((t) => t.category === category);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Templates Library">
      <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF]" />
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">Template Library</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close templates modal"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-6 py-3 border-b border-black/5 dark:border-white/5 overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white'
                  : 'text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => {
            const count = tpl.buildObjects().length;
            return (
              <button
                key={tpl.id}
                onClick={() => {
                  onSelectTemplate(tpl);
                  onClose();
                }}
                className="text-left p-4 rounded-xl border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] hover:border-[#6D5CFF] dark:hover:border-[#8B7CFF] transition-colors group"
              >
                <div className="text-xs text-[#5B6476] dark:text-[#9299AA] mb-1.5">
                  {tpl.category} · {count} elements
                </div>
                <div className="text-base font-semibold text-[#111827] dark:text-[#F5F6FA] group-hover:text-[#6D5CFF] dark:group-hover:text-[#8B7CFF]">
                  {tpl.title}
                </div>
                <p className="text-xs text-[#5B6476] dark:text-[#9299AA] mt-1.5 leading-relaxed">
                  {tpl.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
