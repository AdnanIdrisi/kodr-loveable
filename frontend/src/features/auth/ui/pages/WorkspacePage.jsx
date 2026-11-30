import { FolderOpen, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hook/useAuth.js';
import { PageShell } from '../../../../shared/ui/PageShell.jsx';
import { GeometricArt } from '../../../../shared/ui/GeometricArt.jsx';
import { AuthFeedback } from '../components/AuthFeedback.jsx';

export function WorkspacePage() {
  const { user, logout, refreshProfile, busy, pendingOperation, error, notice } = useAuth();
  return (
    <PageShell navigation={
      <button className="btn-secondary !min-h-10" onClick={logout} disabled={busy}>
        <LogOut size={15} />{pendingOperation === 'signOut' ? 'Signing out...' : 'Sign out'}
      </button>
    }>
      <div className="mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-16">
        <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">YOUR PERSONAL WORKSPACE</span>
            <h1 className="mt-4 font-editorial text-4xl tracking-tight sm:text-5xl">A fresh canvas, {user.name.split(' ')[0]}.</h1>
            <p className="mt-3 text-sm text-muted">A little space for the next thing you&apos;ll make.</p>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-white px-4 py-2 text-xs text-muted">
            <ShieldCheck size={15} className="text-green-800" />You&apos;re signed in
          </span>
        </div>
        <AuthFeedback error={error} notice={notice} />
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="flex min-h-96 flex-col items-center justify-center rounded-xl border border-line bg-white px-6 py-12 text-center" aria-labelledby="projects-title">
            <GeometricArt className="mb-8 w-56" />
            <div className="mb-3 flex items-center gap-2 text-xs text-muted"><FolderOpen size={15} /> A SPACE FOR YOUR IDEAS</div>
            <h2 id="projects-title" className="font-editorial text-3xl">Something good starts here.</h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
              Your account is ready. Website creation and live previews aren&apos;t available in this version yet.
            </p>
            <span className="mt-6 rounded-md bg-cream px-3 py-1.5 text-xs text-muted">Website builder · Coming later</span>
          </section>
          <aside className="self-start rounded-xl border border-line bg-white p-7" aria-labelledby="account-title">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-cream text-lg font-medium text-brand" aria-hidden="true">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <h2 id="account-title" className="font-editorial text-2xl">Your account</h2>
            <dl className="mt-6 space-y-5 text-sm">
              <div><dt className="mb-1 text-xs text-muted">Name</dt><dd className="break-words">{user.name}</dd></div>
              <div><dt className="mb-1 text-xs text-muted">Email address</dt><dd className="break-all">{user.email}</dd></div>
              <div><dt className="mb-1 text-xs text-muted">Member since</dt><dd>{new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</dd></div>
            </dl>
            <button className="btn-secondary mt-7 w-full text-xs" onClick={refreshProfile} disabled={busy}>
              <RefreshCw size={14} className={pendingOperation === 'loadProfile' ? 'animate-spin' : ''} />
              {pendingOperation === 'loadProfile' ? 'Refreshing...' : 'Refresh account'}
            </button>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
