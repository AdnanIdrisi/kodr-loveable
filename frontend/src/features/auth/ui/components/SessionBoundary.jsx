import { LoaderCircle } from 'lucide-react';
import { useAuth } from '../../hook/useAuth.js';
import { PageShell } from '../../../../shared/ui/PageShell.jsx';
import { AuthFeedback } from './AuthFeedback.jsx';

export function SessionBoundary({ children }) {
  const { sessionStatus, error, restore, continueWithoutSession } = useAuth();
  if (['idle', 'loading'].includes(sessionStatus)) {
    return <PageShell><div role="status" className="flex flex-1 items-center justify-center gap-3 text-sm text-muted"><LoaderCircle className="animate-spin" size={18} />Opening your space...</div></PageShell>;
  }
  if (sessionStatus === 'error') {
    return (
      <PageShell>
        <section className="mx-auto my-auto w-full max-w-md p-6">
          <h1 className="mb-5 font-editorial text-3xl">We couldn&apos;t restore your session.</h1>
          <AuthFeedback error={error} />
          <button className="btn-primary w-full" onClick={restore}>Try again</button>
          <button className="btn-secondary mt-3 w-full" onClick={continueWithoutSession}>Continue to sign in</button>
        </section>
      </PageShell>
    );
  }
  return children;
}
