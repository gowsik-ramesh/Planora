import {
  Ban,
  Check,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  Link2,
  Share2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { ResolvedShareResource, ShareAccessLevel } from '../../types/models';

export function ShareModal() {
  const {
    shareModal,
    shareLinks,
    closeShareModal,
    createShareLink,
    revokeShareLink,
    exportResourceCsv,
    exportResourcePdf,
  } = usePlanoraStore();

  const [accessLevel, setAccessLevel] = useState<ShareAccessLevel>('view');
  const [expiryPreset, setExpiryPreset] = useState<'never' | '24h' | '7d' | '30d'>('7d');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResolvedShareResource | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!shareModal?.open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let expiresAt: string | null = null;
    if (expiryPreset === '24h') {
      expiresAt = new Date(Date.now() + 24 * 3_600_000).toISOString();
    } else if (expiryPreset === '7d') {
      expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    } else if (expiryPreset === '30d') {
      expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
    }

    await createShareLink({
      resourceType: shareModal.resourceType,
      resourceId: shareModal.resourceId,
      accessLevel,
      expiresAt,
    });
  };

  const handleCopy = async (id: string, url: string) => {
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePreview = async (token: string) => {
    setError(null);
    try {
      const resolved = await window.planora.sharing.resolveToken(token);
      setPreview(resolved);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Unable to open link');
    }
  };

  const handleExportCsv = async () => {
    const res = await exportResourceCsv(shareModal.resourceType, shareModal.resourceId);
    if (res.filePath) {
      setFeedback(`Exported ${res.rowCount} rows to ${res.filePath}`);
    }
  };

  const handleExportPdf = async () => {
    const res = await exportResourcePdf(shareModal.resourceType, shareModal.resourceId);
    if (res.filePath) {
      setFeedback(`Exported PDF report to ${res.filePath}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Share2 className="h-4 w-4 text-indigo-500" />
              Share & Export {shareModal.resourceType === 'project' ? 'Project' : 'Task'}
            </h2>
            <p className="truncate text-xs text-slate-400">{shareModal.title}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setFeedback(null);
              setError(null);
              closeShareModal();
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Export PDF & CSV */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Export offline copy
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void handleExportPdf()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <FileText className="h-3.5 w-3.5 text-rose-500" />
                Export PDF
              </button>
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              {feedback}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Create Share Link */}
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Create Share Link
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as ShareAccessLevel)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="view">Can view</option>
                <option value="edit">Can edit</option>
              </select>

              <select
                value={expiryPreset}
                onChange={(e) =>
                  setExpiryPreset(e.target.value as 'never' | '24h' | '7d' | '30d')
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="24h">Expires in 24 hours</option>
                <option value="7d">Expires in 7 days</option>
                <option value="30d">Expires in 30 days</option>
                <option value="never">No expiry</option>
              </select>

              <button
                type="submit"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Link2 className="h-3.5 w-3.5" />
                Generate Link
              </button>
            </div>
          </form>

          {/* Existing links */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Share Links ({shareLinks.length})
            </h3>
            {shareLinks.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                No share links created yet.
              </p>
            ) : (
              shareLinks.map((lnk) => (
                <div
                  key={lnk.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          lnk.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {lnk.revokedAt ? 'Revoked' : lnk.isActive ? 'Active' : 'Expired'}
                      </span>
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium capitalize text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {lnk.accessLevel}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {lnk.expiresAt
                          ? `Expires ${new Date(lnk.expiresAt).toLocaleDateString()}`
                          : 'Never expires'}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                      {lnk.shareUrl}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handlePreview(lnk.token)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      title="Test/Preview link"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(lnk.id, lnk.shareUrl)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      title="Copy URL"
                    >
                      {copiedId === lnk.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {lnk.isActive && (
                      <button
                        type="button"
                        onClick={() => void revokeShareLink(lnk.id)}
                        className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        title="Revoke access"
                      >
                        <Ban className="inline h-3 w-3 mr-1" />
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {preview && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
              <div className="font-semibold text-indigo-800 dark:text-indigo-200">
                Link Preview ({preview.link.accessLevel} access)
              </div>
              {preview.project ? (
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Project: <strong>{preview.project.name}</strong> ({preview.projectTasks.length}{' '}
                  tasks)
                </p>
              ) : preview.task ? (
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Task: <strong>{preview.task.title}</strong> ({preview.task.status})
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
