import { ThemeToggle, useWorkspaceUI } from './WorkspaceUI';
import React, { useEffect, useRef, useState } from 'react';
import { Activity, LockKeyhole, LogOut, Users, Settings2 } from 'lucide-react';
import { AcesLogo } from './AcesLogo';
import { AcesDistortionLogo } from './AcesDistortionLogo';

type User = { id: string; username: string; role: 'user' | 'admin' };
type SessionRow = { id: string; alias: string; isYou: boolean; online: boolean; lastSeen: number; aiRequests: number; activity: string; username?: string; role?: string; ip?: string };
type Event = { eventId: string; username: string; ip: string; activity: string; time: number };
type Dashboard = { users: SessionRow[]; events: Event[]; online: number; ownIp: string; updatedAt: number; admin: boolean; limit: number };

async function access(action: string, body?: Record<string, unknown>) {
  const res = await fetch(body ? '/api/access' : `/api/access?action=${action}`, {
    method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json', 'X-J2-Request': '1' }, body: JSON.stringify({ ...body, action }) } : {}),
  });
  const data = await res.json().catch(() => ({ error: 'The server is unavailable. Please try again.' }));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Unable to complete the request.'), { status: res.status });
  return data;
}

const dateTime = (time: number) => new Date(time).toLocaleString();

export function SessionShell({ children }: { children: React.ReactNode }) {
  const { setIsModelModalOpen } = useWorkspaceUI();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showDashboard, setShowDashboard] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardError, setDashboardError] = useState('');
  const activity = useRef('workspace');

  const loadSession = async () => {
    setLoading(true); setError('');
    try { setUser((await access('me')).user); }
    catch (err: any) { if (err.status !== 401) setError(err.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { void loadSession(); }, []);
  useEffect(() => {
    const listener = (event: globalThis.Event) => { activity.current = (event as CustomEvent<string>).detail; };
    window.addEventListener('j2-activity', listener);
    return () => window.removeEventListener('j2-activity', listener);
  }, []);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let running = false;
    const refresh = async () => {
      if (running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        await access('heartbeat', { activity: showDashboard ? 'dashboard' : activity.current });
        const data = await access('dashboard');
        if (!cancelled) { setDashboard(data); setDashboardError(''); }
      } catch (err: any) {
        if (!cancelled) {
          if (err.status === 401) { setUser(null); setDashboard(null); setPassword(''); setError('Your session expired. Please sign in again.'); }
          else setDashboardError(err.message);
        }
      } finally { running = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [user?.id, showDashboard]);

  async function login(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { const data = await access('login', { username, password }); setUser(data.user); setPassword(''); setDashboard(null); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await access('logout', {}); setUser(null); setDashboard(null); setShowDashboard(false); setError(''); }
    catch (err: any) { setDashboardError(err.message); }
    finally { setBusy(false); }
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <div className="flex flex-col items-center gap-5 text-center">
          <AcesDistortionLogo size={136} compact label="Checking your session" />
          <p role="status" className="text-sm font-medium text-zinc-400">Checking your session…</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="aces-auth-shell">
        <div className="aces-auth-theme">
          <ThemeToggle />
        </div>
        <div className="aces-auth-wrapper">
          <div className="aces-auth-brand">
            <AcesLogo size={156} label="Aces Intelligence" />
            <span className="aces-auth-product">ACES Video Workspace</span>
          </div>
          <form onSubmit={login} className="aces-auth-card space-y-5">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <LockKeyhole size={20} aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Sign in to your workspace</h1>
                <p className="text-xs text-zinc-400 mt-0.5">Choose any username and enter your access password.</p>
              </div>
            </div>
            <label className="block text-sm font-semibold">
              Username
              <input
                name="username"
                autoComplete="username"
                required
                maxLength={40}
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="aces-input mt-1.5"
              />
            </label>
            <label className="block text-sm font-semibold">
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={256}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="aces-input mt-1.5"
              />
            </label>
            {error && <p role="alert" className="text-amber-300 text-sm font-medium">{error}</p>}
            <button disabled={busy} className="aces-primary w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="text-xs leading-relaxed text-zinc-400 pt-1">
              Signed-in users can see anonymous online sessions and request counts. Admins can see usernames, IP addresses, and app actions for up to 24 hours. Video content and prompts are not included. Sessions last 12 hours.
            </p>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="aces-topbar">
        <div className="aces-topbar-inner text-sm">
          <div className="aces-brand-lockup" aria-label="ACES Video">
            <AcesLogo size={42} wordmark="hide" animate="none" label="Aces Intelligence" />
            <div className="aces-brand-text">
              <span className="aces-brand-name">ACES <span>Video</span></span>
              <span className="aces-brand-sub">Intelligence</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap ml-auto">
            <div className="aces-user-pill min-w-0">
              <span className="font-semibold break-all">{user.username}</span>
              <span className="aces-role-badge">{user.role === 'admin' ? 'Admin' : 'User'}</span>
            </div>

            <button
              onClick={() => setShowDashboard(!showDashboard)}
              className="aces-live-button"
            >
              <Users size={15} aria-hidden="true" />
              <span>{showDashboard ? 'Back to workspace' : `Live users${dashboard && !dashboardError ? ` · ${dashboard.online}` : ''}`}</span>
            </button>
            <ThemeToggle />
            <button
              type="button"
              className="aces-nav-button"
              onClick={() => { setShowDashboard(false); setIsModelModalOpen(true); }}
            >
              <Settings2 size={15} aria-hidden="true" />
              <span>AI settings</span>
            </button>
            <button
              onClick={logout}
              disabled={busy}
              className="aces-nav-button"
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>

      {dashboardError && (
        <div role="alert" className="max-w-7xl mx-auto px-4 py-3 text-sm text-amber-300">
          Live activity is unavailable: {dashboardError} Previously loaded data may be out of date.
        </div>
      )}
      <div hidden={showDashboard}>{children}</div>

      {showDashboard && (
        <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="aces-eyebrow mb-1.5">SESSION TELEMETRY</p>
              <h1 className="text-3xl font-extrabold tracking-tight">Live users</h1>
              <p className="text-zinc-400 mt-1.5 text-sm">{user.role === 'admin' ? 'Session activity from the last 24 hours.' : 'Anonymous sessions currently using the app.'}</p>
            </div>
            <span className="text-xs font-mono text-zinc-400 flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-2">
              <Activity size={14} aria-hidden="true" /> Refreshes every 30 seconds
            </span>
          </div>

          {!dashboard ? (
            <p role="status">{dashboardError ? 'Waiting for the activity service to recover.' : 'Loading live activity…'}</p>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="border border-blue-500/30 bg-blue-600/10 rounded-2xl p-5">
                  <p className="text-blue-300 text-xs font-semibold uppercase tracking-wider">{dashboardError ? 'Last known online sessions' : 'Online sessions'}</p>
                  <p className="text-4xl font-extrabold tracking-tight mt-2">{dashboard.online}</p>
                  <p className="text-zinc-400 text-xs mt-2">Seen within the last 2 minutes</p>
                </div>
                <div className="border border-zinc-800 bg-zinc-900 rounded-2xl p-5">
                  <p className="text-zinc-400 text-xs font-semibold uppercase tracking-wider">Your public IP</p>
                  <p className="font-mono text-lg font-semibold mt-3 break-all">{dashboard.ownIp}</p>
                  <p className="text-zinc-500 text-xs mt-2">Shared networks may use the same IP.</p>
                </div>
                <div className="border border-zinc-800 bg-zinc-900 rounded-2xl p-5">
                  <p className="text-zinc-400 text-xs font-semibold uppercase tracking-wider">Last updated</p>
                  <p className="text-lg font-semibold mt-3">{dateTime(dashboard.updatedAt)}</p>
                  <p className="text-zinc-500 text-xs mt-2">Counts sessions, not unique people.</p>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <caption className="text-left px-5 py-4 text-zinc-400 font-medium">{dashboard.admin ? 'Recent sessions · up to 200 shown' : 'Online sessions · up to 200 shown'}</caption>
                  <thead className="bg-zinc-950/60 text-zinc-400">
                    <tr>{['Session', 'Status', ...(dashboard.admin ? ['IP address'] : []), 'Activity', 'Last seen', 'AI requests'].map(h => <th key={h} scope="col" className="px-5 py-3 font-semibold whitespace-nowrap text-xs uppercase tracking-wider">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {dashboard.users.map(row => (
                      <tr key={row.id} className="border-t border-zinc-800">
                        <td className="px-5 py-4">
                          <span className="break-all font-medium">{dashboard.admin ? row.username : row.alias}</span>
                          {row.isYou && <span className="text-blue-400 ml-2 font-semibold text-xs">You</span>}
                          {dashboard.admin && <span className="block text-zinc-500 text-xs mt-1">{row.alias} · {row.role}</span>}
                        </td>
                        <td className="px-5 py-4"><span className={row.online ? 'text-emerald-400 font-semibold' : 'text-zinc-500'}>{row.online ? 'Online' : 'Offline'}</span></td>
                        {dashboard.admin && <td className="px-5 py-4 font-mono text-xs">{row.ip}</td>}
                        <td className="px-5 py-4">{row.activity}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-zinc-400 text-xs">{dateTime(row.lastSeen)}</td>
                        <td className="px-5 py-4 font-mono">{row.aiRequests}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!dashboard.users.length && <p className="px-5 py-8 text-zinc-400">No active sessions to show yet.</p>}
              </div>

              {dashboard.admin && (
                <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <h2 className="text-xl font-bold tracking-tight">Activity log</h2>
                  <p className="text-xs text-zinc-400 mt-1">Latest 100 sign-ins, sign-outs, section changes, and AI requests. Request counts include attempts, not only successful generations.</p>
                  <div className="divide-y divide-zinc-800 mt-4">
                    {dashboard.events.map(event => (
                      <div key={event.eventId} className="py-3.5 flex gap-3 flex-wrap justify-between">
                        <div>
                          <p className="text-sm"><span className="font-semibold break-all">{event.username}</span><span className="text-zinc-400"> · {event.activity}</span></p>
                          <p className="text-xs font-mono text-zinc-500 mt-1">{event.ip}</p>
                        </div>
                        <time className="text-xs font-mono text-zinc-500" dateTime={new Date(event.time).toISOString()}>{dateTime(event.time)}</time>
                      </div>
                    ))}
                    {!dashboard.events.length && <p className="text-zinc-400 py-4">No activity recorded yet.</p>}
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      )}
    </div>
  );
}



