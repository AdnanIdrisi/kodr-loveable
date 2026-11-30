import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { PageShell } from '../../../../shared/ui/PageShell.jsx';
import { GeometricArt } from '../../../../shared/ui/GeometricArt.jsx';
import { AuthForm } from '../components/AuthForm.jsx';

export function AuthPage({ mode }) {
  return (
    <PageShell navigation={<Link to="/" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={15} />Back to home</Link>}>
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-10 sm:px-10 lg:grid-cols-2 lg:gap-24 lg:py-16">
        <section className="hidden lg:block">
          <span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
          <h1 className="mt-6 max-w-lg font-editorial text-6xl leading-[1.08] tracking-tight">
            From an idea to<br /><span className="italic text-brand">something real.</span>
          </h1>
          <p className="mt-6 max-w-sm text-base leading-7 text-muted">
            A dedicated, calm space for your website ideas to take shape. Less noise. More possibility.
          </p>
          <GeometricArt className="mt-12 max-w-sm" />
        </section>
        <AuthForm key={mode} mode={mode} />
      </div>
    </PageShell>
  );
}
