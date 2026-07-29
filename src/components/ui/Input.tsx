import React, { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
import { Calendar } from 'lucide-react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, icon, id, type, ...props }, ref) => {
    const inputId = id || Math.random().toString(36).substring(7);
    
    // Auto-añadir icono de calendario para tipo fecha si no hay uno
    const finalIcon = icon || (type === 'date' ? <Calendar className="w-4 h-4" /> : null);

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[var(--text-strong)] mb-1">
            {label}
          </label>
        )}
        <div className="relative">
          {finalIcon && (
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
              {finalIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            type={type}
            className={cn(
              "block w-full rounded-xl border border-[var(--border-soft)] shadow-sm transition-all focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)] sm:text-sm bg-[var(--surface-muted)] text-[var(--text-strong)] placeholder:text-[var(--text-muted)] px-4 py-3 disabled:opacity-60",
              error && "border-red-500 text-red-900 dark:text-red-200 focus:ring-red-500 focus:border-red-500",
              className,
              finalIcon && "pl-11"
            )}
            {...props}
          />
        </div>
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
