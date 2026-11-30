import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { useAuth } from '../../hook/useAuth.js';
import { FormField } from './FormField.jsx';
import { AuthFeedback } from './AuthFeedback.jsx';

export function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { user, login, register, busy, error, notice, clearFeedback } = useAuth();
  useEffect(() => {
    return () => clearFeedback();
  }, [mode, clearFeedback]);
  if (user) return <Navigate to="/workspace" replace />;
  const fieldErrors = Object.fromEntries((error?.errors || []).map(({ field, message }) => [field, message]));

  function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (isRegister) register(data);
    else login(data);
  }

  return (
    <section className="w-full rounded-xl border border-line bg-white p-7 sm:p-10" aria-labelledby="auth-title">
      <span className="eyebrow">{isRegister ? 'LET’S GET YOU STARTED' : 'GOOD TO SEE YOU AGAIN'}</span>
      <h2 id="auth-title" className="mt-4 font-editorial text-4xl tracking-tight">
        {isRegister ? 'Make room for your ideas.' : 'Welcome back.'}
      </h2>
      <p className="mb-8 mt-3 text-sm leading-relaxed text-muted">
        {isRegister ? 'Create your account. Your next chapter starts here.' : 'Sign in to pick up where you left off.'}
      </p>
      <AuthFeedback error={error} notice={notice} />
      <form onSubmit={handleSubmit} className="space-y-5" aria-busy={busy}>
        <fieldset disabled={busy} className="space-y-5">
          {isRegister && (
            <FormField label="Your name" name="name" autoComplete="name" placeholder="Alex Morgan" required minLength={2} maxLength={50} error={fieldErrors.name} />
          )}
          <FormField label="Email address" name="email" type="email" autoComplete="email" placeholder="you@example.com" required error={fieldErrors.email} />
          <FormField
            label="Password" name="password" type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder={isRegister ? 'Create a strong password' : 'Enter your password'}
            required minLength={isRegister ? 8 : undefined} maxLength={72}
            pattern={isRegister ? '(?=.*[a-zA-Z])(?=.*[0-9]).{8,72}' : undefined}
            title={isRegister ? 'Use 8-72 characters, including a letter and a number.' : undefined}
            error={fieldErrors.password}
            hint={isRegister ? '8-72 characters, with at least one letter and one number.' : undefined}
          />
        </fieldset>
        <button type="submit" className="btn-primary mt-2 w-full" disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> : null}
          {busy ? (isRegister ? 'Creating account...' : 'Signing in...') : (isRegister ? 'Create account' : 'Sign in')}
          {!busy && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
      <p className="mt-7 text-center text-sm text-muted">
        {isRegister ? 'Already have an account? ' : 'New to Kodr? '}
        <Link className="font-medium text-brand underline-offset-4 hover:underline" to={isRegister ? '/login' : '/register'}>
          {isRegister ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </section>
  );
}
