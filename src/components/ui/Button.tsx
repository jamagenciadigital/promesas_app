import React, { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

const variantStyles = {
  primary: 'bg-[var(--club-button-bg)] text-[var(--club-button-text)] hover:bg-[var(--club-button-hover)] focus:ring-[var(--focus-ring)] shadow-sm border border-transparent',
  secondary: 'bg-[var(--surface-muted)] text-[var(--text-strong)] hover:bg-[var(--surface-elevated)] focus:ring-[var(--focus-ring)] border border-[var(--border-soft)]',
  danger: 'bg-[var(--danger)] text-white hover:bg-red-700 focus:ring-red-500 shadow-sm border border-transparent',
  ghost: 'bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-strong)] focus:ring-[var(--focus-ring)]',
  outline: 'bg-[var(--surface-card)] text-[var(--text-strong)] border border-[var(--border-soft)] hover:bg-[var(--surface-muted)] focus:ring-[var(--focus-ring)] shadow-sm',
};

const sizeStyles = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
  icon: 'p-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[var(--surface-page)] disabled:opacity-50 disabled:pointer-events-none',
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
