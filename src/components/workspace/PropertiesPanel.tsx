import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  Group,
  Italic,
  Lock,
  Trash2,
  Underline,
  Ungroup,
  Unlock,
} from 'lucide-react';
import { STICKY_NOTE_COLORS } from '../../engine/ObjectFactory';
import type {
  CanvasObject,
  ConnectorObject,
  StickyNoteObject,
  StrokeStyle,
  TextAlign,
  TextObject,
  ToolStyleDefaults,
  ToolType,
} from '../../types/canvas';

interface PropertiesPanelProps {
  selectedObjects: CanvasObject[];
  activeTool: ToolType;
  styleDefaults: ToolStyleDefaults;
  readOnly: boolean;
  onChangeDefaults: (patch: Partial<ToolStyleDefaults>) => void;
  onUpdateSelected: (patch: Record<string, unknown>) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLock: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const STROKE_SWATCHES = ['#E5E7EB', '#1E293B', '#8B7CFF', '#45D6C5', '#38BDF8', '#F59E0B', '#F43F5E'];
const FILL_SWATCHES = ['transparent', '#8B7CFF', '#45D6C5', '#38BDF8', '#F59E0B', '#F43F5E', '#181D27'];

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  selectedObjects,
  activeTool,
  styleDefaults,
  readOnly,
  onChangeDefaults,
  onUpdateSelected,
  onBringForward,
  onSendBackward,
  onGroup,
  onUngroup,
  onToggleLock,
  onDuplicate,
  onDelete,
}) => {
  if (readOnly) return null;
  const hasSelection = selectedObjects.length > 0;
  const showForTool =
    activeTool !== 'select' && activeTool !== 'hand' && activeTool !== 'eraser' && activeTool !== 'laser';

  if (!hasSelection && !showForTool) return null;

  const first = selectedObjects[0];
  const isText = first?.type === 'text' || activeTool === 'text';
  const isSticky = first?.type === 'sticky-note' || activeTool === 'sticky-note';
  const isConnector =
    first?.type === 'line' ||
    first?.type === 'arrow' ||
    first?.type === 'double-arrow' ||
    activeTool === 'line' ||
    activeTool === 'arrow' ||
    activeTool === 'double-arrow';
  const isRounded = first?.type === 'rounded-rectangle' || activeTool === 'rounded-rectangle';
  const isImage = first?.type === 'image';

  const currentStroke = first?.strokeColor ?? styleDefaults.strokeColor;
  const currentStrokeWidth = first?.strokeWidth ?? styleDefaults.strokeWidth;
  const currentStrokeStyle = first?.strokeStyle ?? styleDefaults.strokeStyle;
  const currentFill = first?.fillColor ?? styleDefaults.fillColor;
  const currentFillOpacity = first?.fillOpacity ?? styleDefaults.fillOpacity;
  const currentRadius = first?.cornerRadius ?? styleDefaults.cornerRadius;

  const updateBoth = (patch: Record<string, unknown>, defaultPatch?: Partial<ToolStyleDefaults>) => {
    if (defaultPatch) onChangeDefaults(defaultPatch);
    if (hasSelection) onUpdateSelected(patch);
  };

  const allLocked = selectedObjects.length > 0 && selectedObjects.every((o) => o.locked);
  const canGroup = selectedObjects.length >= 2;
  const canUngroup = selectedObjects.some((o) => Boolean(o.groupId));

  return (
    <aside
      aria-label="Object properties"
      className="fixed left-4 top-20 z-20 w-60 max-h-[calc(100vh-11rem)] overflow-y-auto rounded-2xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-[#181D27]/95 p-3.5 shadow-xl space-y-3.5 hidden md:block"
    >
      {!isText && !isSticky && !isImage && (
        <>
          <div>
            <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Stroke Color</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {STROKE_SWATCHES.map((c) => (
                <button
                  key={c}
                  onClick={() => updateBoth({ strokeColor: c }, { strokeColor: c })}
                  aria-label={`Stroke ${c}`}
                  className={`w-5 h-5 rounded-md border ${
                    currentStroke === c ? 'ring-2 ring-[#8B7CFF] border-transparent' : 'border-black/15 dark:border-white/15'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={currentStroke.startsWith('#') ? currentStroke : '#8B7CFF'}
                onChange={(e) => updateBoth({ strokeColor: e.target.value }, { strokeColor: e.target.value })}
                aria-label="Custom stroke color"
                className="w-5 h-5 rounded cursor-pointer bg-transparent"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">
              <span>Stroke Width</span>
              <span className="font-mono tabular-nums">{currentStrokeWidth}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={16}
              step={0.5}
              value={currentStrokeWidth}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateBoth({ strokeWidth: v }, { strokeWidth: v });
              }}
              className="w-full accent-[#8B7CFF]"
            />
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Stroke Style</div>
            <div className="grid grid-cols-3 gap-1">
              {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((st) => (
                <button
                  key={st}
                  onClick={() => updateBoth({ strokeStyle: st }, { strokeStyle: st })}
                  className={`py-1 rounded-md text-[11px] font-medium capitalize border ${
                    currentStrokeStyle === st
                      ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#6D5CFF] dark:text-[#8B7CFF]'
                      : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {!isText && !isSticky && !isConnector && !isImage && activeTool !== 'pencil' && first?.type !== 'pencil' && (
        <>
          <div>
            <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Fill Color</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {FILL_SWATCHES.map((c) => (
                <button
                  key={c}
                  onClick={() => updateBoth({ fillColor: c }, { fillColor: c })}
                  aria-label={`Fill ${c}`}
                  className={`w-5 h-5 rounded-md border relative overflow-hidden ${
                    currentFill === c ? 'ring-2 ring-[#8B7CFF] border-transparent' : 'border-black/15 dark:border-white/15'
                  }`}
                  style={{ backgroundColor: c === 'transparent' ? 'transparent' : c }}
                >
                  {c === 'transparent' && (
                    <span className="absolute inset-0 border-t border-rose-500 rotate-45 translate-y-2" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">
              <span>Fill Opacity</span>
              <span className="font-mono tabular-nums">{Math.round(currentFillOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={currentFillOpacity}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateBoth({ fillOpacity: v }, { fillOpacity: v });
              }}
              className="w-full accent-[#8B7CFF]"
            />
          </div>
        </>
      )}

      {isRounded && (
        <div>
          <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">
            <span>Corner Radius</span>
            <span className="font-mono tabular-nums">{currentRadius}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={48}
            step={2}
            value={currentRadius}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateBoth({ cornerRadius: v }, { cornerRadius: v });
            }}
            className="w-full accent-[#8B7CFF]"
          />
        </div>
      )}

      {isConnector && first && (first.type === 'line' || first.type === 'arrow' || first.type === 'double-arrow') && (
        <div>
          <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Arrowheads</div>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Start arrowhead"
              value={(first as ConnectorObject).arrowStart}
              onChange={(e) => updateBoth({ arrowStart: e.target.value })}
              className="px-2 py-1 text-xs rounded-md border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
            >
              <option value="none">Start: None</option>
              <option value="triangle">Start: Filled</option>
              <option value="open">Start: Open</option>
            </select>
            <select
              aria-label="End arrowhead"
              value={(first as ConnectorObject).arrowEnd}
              onChange={(e) => updateBoth({ arrowEnd: e.target.value })}
              className="px-2 py-1 text-xs rounded-md border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
            >
              <option value="none">End: None</option>
              <option value="triangle">End: Filled</option>
              <option value="open">End: Open</option>
            </select>
          </div>
        </div>
      )}

      {isSticky && (
        <div>
          <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Note Color</div>
          <div className="flex items-center gap-1.5">
            {STICKY_NOTE_COLORS.map((c) => {
              const active =
                (first as StickyNoteObject | undefined)?.noteColor === c.bg ||
                (!first && styleDefaults.noteColor === c.bg);
              return (
                <button
                  key={c.bg}
                  onClick={() =>
                    updateBoth(
                      { noteColor: c.bg, fillColor: c.bg, textColor: c.text },
                      { noteColor: c.bg },
                    )
                  }
                  aria-label={`Sticky color ${c.name}`}
                  className={`w-6 h-6 rounded-md border ${
                    active ? 'ring-2 ring-[#8B7CFF] border-transparent' : 'border-black/15'
                  }`}
                  style={{ backgroundColor: c.bg }}
                />
              );
            })}
          </div>
        </div>
      )}

      {(isText || isSticky) && (
        <div className="space-y-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">
              <span>Font Size</span>
              <span className="font-mono tabular-nums">
                {(first as TextObject | StickyNoteObject | undefined)?.fontSize ?? styleDefaults.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={64}
              step={2}
              value={(first as TextObject | StickyNoteObject | undefined)?.fontSize ?? styleDefaults.fontSize}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateBoth({ fontSize: v }, { fontSize: v });
              }}
              className="w-full accent-[#8B7CFF]"
            />
          </div>

          <div className="flex items-center justify-between gap-1">
            {isText && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    const next =
                      (first as TextObject | undefined)?.fontWeight === 'bold' ? 'normal' : 'bold';
                    updateBoth({ fontWeight: next }, { fontWeight: next });
                  }}
                  aria-label="Bold"
                  className={`p-1.5 rounded-md border ${
                    ((first as TextObject | undefined)?.fontWeight ?? styleDefaults.fontWeight) === 'bold'
                      ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#8B7CFF]'
                      : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                  }`}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    const next =
                      (first as TextObject | undefined)?.fontStyle === 'italic' ? 'normal' : 'italic';
                    updateBoth({ fontStyle: next }, { fontStyle: next });
                  }}
                  aria-label="Italic"
                  className={`p-1.5 rounded-md border ${
                    ((first as TextObject | undefined)?.fontStyle ?? styleDefaults.fontStyle) === 'italic'
                      ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#8B7CFF]'
                      : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                  }`}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    const next =
                      (first as TextObject | undefined)?.textDecoration === 'underline'
                        ? 'none'
                        : 'underline';
                    updateBoth({ textDecoration: next }, { textDecoration: next });
                  }}
                  aria-label="Underline"
                  className={`p-1.5 rounded-md border ${
                    ((first as TextObject | undefined)?.textDecoration ?? styleDefaults.textDecoration) ===
                    'underline'
                      ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#8B7CFF]'
                      : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                  }`}
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1">
              {(
                [
                  { align: 'left' as TextAlign, Icon: AlignLeft },
                  { align: 'center' as TextAlign, Icon: AlignCenter },
                  { align: 'right' as TextAlign, Icon: AlignRight },
                ] as const
              ).map(({ align, Icon }) => (
                <button
                  key={align}
                  onClick={() => updateBoth({ textAlign: align }, { textAlign: align })}
                  aria-label={`Align ${align}`}
                  className={`p-1.5 rounded-md border ${
                    ((first as TextObject | StickyNoteObject | undefined)?.textAlign ??
                      styleDefaults.textAlign) === align
                      ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#8B7CFF]'
                      : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          {isText && (
            <div>
              <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA] mb-1.5">Text Color</div>
              <div className="flex items-center gap-1.5">
                {STROKE_SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateBoth({ textColor: c }, { textColor: c })}
                    aria-label={`Text color ${c}`}
                    className={`w-5 h-5 rounded-md border ${
                      ((first as TextObject | undefined)?.textColor ?? styleDefaults.textColor) === c
                        ? 'ring-2 ring-[#8B7CFF] border-transparent'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {hasSelection && (
        <div className="pt-2.5 border-t border-black/10 dark:border-white/10 space-y-2">
          <div className="text-[11px] font-medium text-[#5B6476] dark:text-[#9299AA]">Actions</div>
          <div className="grid grid-cols-4 gap-1">
            <button
              onClick={onBringForward}
              title="Bring Forward"
              className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onSendBackward}
              title="Send Backward"
              className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onToggleLock}
              title={allLocked ? 'Unlock' : 'Lock'}
              className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
            >
              {allLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onDuplicate}
              title="Duplicate"
              className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {canGroup && (
              <button
                onClick={onGroup}
                title="Group"
                className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
              >
                <Group className="w-3.5 h-3.5" />
              </button>
            )}
            {canUngroup && (
              <button
                onClick={onUngroup}
                title="Ungroup"
                className="p-1.5 rounded-lg border border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA] hover:text-[#111827] dark:hover:text-[#F5F6FA] flex items-center justify-center"
              >
                <Ungroup className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onDelete}
              title="Delete"
              className="p-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
