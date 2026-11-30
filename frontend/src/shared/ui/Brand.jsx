import { Link } from 'react-router';

export function Brand({ to = '/' }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight" aria-label="Kodr home">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#c65d3b" />
        <path d="M9 8h5v7l8-7v6l-5 3 5 7h-6l-2-4v4H9z" fill="#fff" />
      </svg>
      kodr<span className="-ml-2 text-brand">.</span>
    </Link>
  );
}
