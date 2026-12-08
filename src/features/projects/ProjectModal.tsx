import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toDateInputValue } from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { ProjectStatus } from '../../types/models';

export function ProjectModal() {
  const {
    projectModal,
    labels,
    closeProjectModal,
    createProject,
    updateProject,
    deleteProject,
    setLabelManagerOpen,
    setNav,
  } = usePlanoraStore();

  const editing = projectModal.project;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [labelId, setLabelId] = useState<string>('');
  const [status, setStatus] = useState<ProjectStatus>('not_started');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setDescription(editing.description);
      setLabelId(editing.labelId ?? labels[0]?.id ?? '');
      setStatus(editing.status);
      setStartDate(toDateInputValue(editing.startDate));
      setDueDate(toDateInputValue(editing.dueDate));
    } else {
      setName('');
      setDescription('');
      setLabelId(labels[0]?.id ?? '');
      setStatus('not_started');
      setStartDate('');
      setDueDate('');
    }
  }, [editing, projectModal.open, labels]);

  if (!projectModal.open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        description,
        labelId: labelId || null,
        status,
        startDate: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : null,
        dueDate: dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : null,
      };
      if (editing) {
        await updateProject(editing.id, payload);
      } else {
        const created = await createProject(payload);
        await setNav({ type: 'project', projectId: created.id });
      }
      closeProjectModal();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!window.confirm(`Delete project "${editing.name}" and its tasks?`)) return;
    await deleteProject(editing.id);
    closeProjectModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {editing ? 'Edit Project' : 'New Project'}
          </h2>
          <button
            type="button"
            onClick={closeProjectModal}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Project Name
            </label>
            <input
              autoFocus
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Q4 Mobile Launch"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, goals, or key milestones..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="on_hold">On hold</option>
                <option value="done">Done</option>
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Color Label
                </label>
                <button
                  type="button"
                  onClick={() => setLabelManagerOpen(true)}
                  className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Customize
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1 max-h-20 overflow-y-auto">
                {labels.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLabelId(l.id)}
                    title={l.name}
                    className={`h-6 w-6 rounded-full transition ${
                      labelId === l.id
                        ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: l.colorHex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {editing ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Project
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeProjectModal}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {editing ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
