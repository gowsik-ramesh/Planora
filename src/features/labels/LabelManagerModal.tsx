import { ArrowDown, ArrowUp, GripVertical, Palette, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { Label } from '../../types/models';

const PRESET_SWATCHES = [
  '#6366f1',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#84cc16',
  '#f59e0b',
  '#f97316',
  '#f43f5e',
  '#ec4899',
  '#a855f7',
  '#14b8a6',
  '#64748b',
  '#ef4444',
  '#eab308',
  '#22c55e',
  '#8b5cf6',
];

export function LabelManagerModal() {
  const {
    labelManagerOpen,
    setLabelManagerOpen,
    labels,
    createLabel,
    updateLabel,
    reorderLabels,
    deleteLabel,
  } = usePlanoraStore();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#6366f1');
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!labelManagerOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    try {
      await createLabel({ name: newName.trim(), colorHex: newColor });
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create label');
    }
  };

  const moveItem = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= labels.length) return;
    const ids = labels.map((l) => l.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    await reorderLabels(ids);
  };

  const handleDropOn = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = labels.map((l) => l.id);
    const fromIdx = ids.indexOf(dragId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    setDragId(null);
    await reorderLabels(ids);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Manage Color Labels
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setLabelManagerOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Create new label */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="border-b border-slate-200 bg-slate-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              title="Custom color picker"
              className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              maxLength={7}
              className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              aria-label="Hex color code"
            />
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New label name..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {PRESET_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewColor(hex)}
                className={`h-5 w-5 rounded-full transition ${
                  newColor.toLowerCase() === hex
                    ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
                title={hex}
              />
            ))}
          </div>

          {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
        </form>

        {/* Existing labels list (drag or arrows to reorder, inline rename + color) */}
        <div className="flex-1 space-y-1.5 overflow-y-auto px-6 py-4">
          {labels.map((label, idx) => (
            <LabelRowItem
              key={label.id}
              label={label}
              isFirst={idx === 0}
              isLast={idx === labels.length - 1}
              onDragStart={() => setDragId(label.id)}
              onDrop={() => void handleDropOn(label.id)}
              onMoveUp={() => void moveItem(idx, -1)}
              onMoveDown={() => void moveItem(idx, 1)}
              onUpdate={(input) => updateLabel(label.id, input)}
              onDelete={() => deleteLabel(label.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function LabelRowItem({
  label,
  isFirst,
  isLast,
  onDragStart,
  onDrop,
  onMoveUp,
  onMoveDown,
  onUpdate,
  onDelete,
}: {
  label: Label;
  isFirst: boolean;
  isLast: boolean;
  onDragStart: () => void;
  onDrop: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onUpdate: (input: { name?: string; colorHex?: string }) => Promise<Label>;
  onDelete: () => Promise<void>;
}) {
  const [name, setName] = useState(label.name);

  const commitName = () => {
    const clean = name.trim();
    if (clean && clean !== label.name) {
      void onUpdate({ name: clean });
    } else {
      setName(label.name);
    }
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900"
    >
      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />

      <input
        type="color"
        value={label.colorHex}
        onChange={(e) => void onUpdate({ colorHex: e.target.value })}
        className="h-7 w-7 shrink-0 cursor-pointer rounded-md border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
        title="Change color"
      />

      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-sm font-medium text-slate-800 focus:bg-slate-50 focus:outline-none dark:text-slate-100 dark:focus:bg-slate-800"
      />

      <span className="font-mono text-[11px] text-slate-400">{label.colorHex}</span>

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          disabled={isFirst}
          onClick={onMoveUp}
          title="Move up"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={isLast}
          onClick={onMoveDown}
          title="Move down"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void onDelete()}
          title="Delete label"
          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
