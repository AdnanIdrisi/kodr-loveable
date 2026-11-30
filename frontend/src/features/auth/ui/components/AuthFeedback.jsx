import { AlertCircle, CheckCircle2 } from 'lucide-react';

export function AuthFeedback({ error, notice }) {
  if (error) {
    return (
      <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        <p>{error.message}</p>
      </div>
    );
  }
  if (notice) {
    return (
      <div role="status" className="mb-5 flex items-center gap-2.5 rounded-lg border border-sage bg-cream px-4 py-3 text-sm text-green-900">
        <CheckCircle2 size={18} aria-hidden="true" />{notice}
      </div>
    );
  }
  return null;
}
