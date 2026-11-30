import { Link } from 'react-router';
import { ArrowRight, MoveUpRight, Sparkles } from 'lucide-react';
import { useAuth } from '../../hook/useAuth.js';
import { PageShell } from '../../../../shared/ui/PageShell.jsx';
import { GeometricArt } from '../../../../shared/ui/GeometricArt.jsx';

export function LandingPage() {
  const { user } = useAuth();
  return (
    <PageShell navigation={user ? (
      <Link to="/workspace" className="btn-secondary">Your workspace <MoveUpRight size={15} /></Link>
    ) : (
      <><Link to="/login" className="text-sm font-medium hover:text-brand">Sign in</Link><Link to="/register" className="btn-primary !min-h-10 !px-4">Get started <ArrowRight size={15} /></Link></>
    )}>
      <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-6 pb-12 pt-12 text-center sm:pt-20">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-cream px-4 py-2 text-xs text-muted">
          <Sparkles size={14} className="text-brand" aria-hidden="true" /> A fresh start for your next big idea
        </span>
        <h1 className="mt-8 font-editorial text-5xl leading-[1.06] tracking-tight sm:text-7xl">
          Every great website<br />starts with <span className="italic text-brand">a little idea.</span>
        </h1>
        <p className="mt-7 max-w-lg text-base leading-7 text-muted">
          Give yours a place to grow. A simple, thoughtful workspace for what you want to build next.
        </p>
        <Link to={user ? '/workspace' : '/register'} className="btn-primary mt-8 px-7">
          {user ? 'Open your workspace' : 'Find your starting point'} <ArrowRight size={18} />
        </Link>
        <p className="mt-4 text-xs text-muted">Your imagination belongs here.</p>
        <div className="mt-14 w-full max-w-lg sm:mt-16">
          <GeometricArt />
        </div>
        <div className="mt-9 inline-flex items-center gap-2 text-xs text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" /> Account access is live. Website creation is coming later.
        </div>
      </section>
    </PageShell>
  );
}
