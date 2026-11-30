import { Brand } from './Brand.jsx';

export function PageShell({ children, navigation }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-7 sm:px-10">
        <Brand />
        <nav aria-label="Main navigation" className="flex items-center gap-5">{navigation}</nav>
      </header>
      <main id="main-content" className="flex flex-1 flex-col">{children}</main>
      <footer className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-3 px-6 py-7 text-xs text-muted sm:flex-row sm:px-10">
        <span>A little idea. A world of possibilities.</span>
        <span>Made for the things you haven&apos;t built yet.</span>
      </footer>
    </div>
  );
}
