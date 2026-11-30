import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function FormField({ label, name, type = 'text', error, hint, ...props }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const description = [error ? `${name}-error` : '', hint ? `${name}-hint` : ''].filter(Boolean).join(' ');
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          {...props}
          id={name}
          name={name}
          type={isPassword && visible ? 'text' : type}
          className={`input ${isPassword ? 'pr-12' : ''}`}
          aria-invalid={Boolean(error)}
          aria-describedby={description || undefined}
        />
        {isPassword && (
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-md text-muted hover:text-ink"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error && <p id={`${name}-error`} className="mt-2 text-xs text-red-800">{error}</p>}
      {hint && <p id={`${name}-hint`} className="mt-2 text-xs leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}
