import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Link2,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { WorkspaceRole } from '../../types/models';

export function TeamView() {
  const {
    activeWorkspace,
    workspaces,
    members,
    invitations,
    syncStatus,
    createWorkspace,
    switchWorkspace,
    inviteMember,
    acceptInvitation,
    revokeInvitation,
    updateMemberRole,
    removeMember,
    runSyncNow,
    signInSupabase,
    signUpSupabase,
    signOutSupabase,
  } = usePlanoraStore();

  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, 'owner'>>('member');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [joinToken, setJoinToken] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinEmail, setJoinEmail] = useState('');

  // Supabase Auth form state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;
    await createWorkspace(newWorkspaceName.trim());
    setNewWorkspaceName('');
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    await inviteMember({
      email: inviteEmail.trim() || null,
      role: inviteRole,
    });
    setInviteEmail('');
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinToken.trim() || !joinEmail.trim()) return;
    setError(null);
    try {
      await acceptInvitation(joinToken.trim(), {
        id: crypto.randomUUID(),
        email: joinEmail.trim(),
        fullName: joinName.trim() || joinEmail.trim().split('@')[0],
        avatarUrl: null,
      });
      setJoinToken('');
      setJoinName('');
      setJoinEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join workspace');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInSupabase(authEmail, authPassword);
        setAuthMessage('Signed in and syncing.');
      } else {
        await signUpSupabase(authEmail, authPassword, authName);
        setAuthMessage('Account created. Check your inbox if email confirmation is enabled.');
      }
      setAuthPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const copyLink = async (id: string, link: string) => {
    await navigator.clipboard.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Workspace & Cloud Sync Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Workspaces */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Users className="h-4 w-4 text-indigo-500" />
            Workspaces
          </h2>
          <div className="mb-4 flex flex-wrap gap-2">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => void switchWorkspace(ws.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  activeWorkspace?.id === ws.id
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {ws.name} {ws.isPersonal ? '(Personal)' : '(Team)'}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleCreateWorkspace(e)} className="flex gap-2">
            <input
              type="text"
              value={newWorkspaceName}
              onChange={(e) => setNewWorkspaceName(e.target.value)}
              placeholder="Create a team workspace (e.g. Acme Engineering)"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Create Team
            </button>
          </form>
        </section>

        {/* Supabase Auth & Offline-First Sync */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              {syncStatus?.isAuthenticated ? (
                <Cloud className="h-4 w-4 text-emerald-500" />
              ) : (
                <CloudOff className="h-4 w-4 text-slate-400" />
              )}
              Supabase Cloud Sync
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {syncStatus?.pendingCount ?? 0} queued offline
            </span>
          </div>

          {!syncStatus?.isConfigured ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Running in offline-first local SQLite mode. Add{' '}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">VITE_SUPABASE_URL</code>{' '}
              and{' '}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">VITE_SUPABASE_ANON_KEY</code>{' '}
              to <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env</code> and apply{' '}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">
                supabase/migrations/001_initial_schema.sql
              </code>{' '}
              to enable live cloud sync.
            </p>
          ) : syncStatus.isAuthenticated ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium text-slate-800 dark:text-slate-100">
                    Signed in as {syncStatus.userEmail}
                  </p>
                  <p className="text-slate-400">
                    {syncStatus.lastSyncedAt
                      ? `Last synced: ${new Date(syncStatus.lastSyncedAt).toLocaleString()}`
                      : 'Not synced yet'}
                  </p>
                  {syncStatus.lastError && (
                    <p className="mt-1 text-rose-500">{syncStatus.lastError}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={syncStatus.isSyncing}
                    onClick={() => void runSyncNow()}
                    className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
                    Sync Now
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutSupabase()}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    title="Sign out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-2.5">
              {authMode === 'signup' && (
                <input
                  required
                  type="text"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  required
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              {authMessage && <p className="text-xs text-emerald-600">{authMessage}</p>}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}
                  className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {authMode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  {authMode === 'signin' ? 'Sign In & Sync' : 'Sign Up'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Invite Members */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <UserPlus className="h-4 w-4 text-indigo-500" />
          Invite Team Members to {activeWorkspace?.name}
        </h2>
        <form onSubmit={(e) => void handleInvite(e)} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Mail className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com (leave blank for shareable link)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as Exclude<WorkspaceRole, 'owner'>)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="admin">Admin</option>
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Link2 className="h-3.5 w-3.5" />
            Create Invite
          </button>
        </form>

        {invitations.length > 0 && (
          <div className="mt-4 space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pending Invitations
            </h3>
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div>
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    {inv.email ?? 'Shareable invite link'}
                  </span>
                  <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] capitalize text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {inv.role}
                  </span>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-400">{inv.inviteLink}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyLink(inv.id, inv.inviteLink)}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {copiedId === inv.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy Link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void revokeInvitation(inv.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Revoke invite"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Join via invite token */}
        <form
          onSubmit={(e) => void handleAcceptInvite(e)}
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          <span className="text-xs font-medium text-slate-500">Accept invite:</span>
          <input
            type="text"
            value={joinToken}
            onChange={(e) => setJoinToken(e.target.value)}
            placeholder="planora://invite/..."
            className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="text"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder="Member name"
            className="w-36 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="email"
            value={joinEmail}
            onChange={(e) => setJoinEmail(e.target.value)}
            placeholder="Member email"
            className="w-44 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Join
          </button>
        </form>
      </section>

      {/* Members Directory */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Shield className="h-4 w-4 text-indigo-500" />
          Members ({members.length})
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
                  {(m.fullName ?? m.email).slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {m.fullName ?? m.email}
                  </p>
                  <p className="text-xs text-slate-400">{m.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) =>
                    void updateMemberRole(m.id, e.target.value as WorkspaceRole).catch((err) =>
                      setError(err instanceof Error ? err.message : 'Role update failed')
                    )
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs capitalize text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    void removeMember(m.id).catch((err) =>
                      setError(err instanceof Error ? err.message : 'Remove failed')
                    )
                  }
                  title="Remove member"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
