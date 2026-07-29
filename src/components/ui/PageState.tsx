import React from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/utils';

type PageStateProps = {
  title: string;
  description?: string;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function LoadingState({ title = 'Cargando', description = 'Estamos preparando la informacion.' }: Partial<PageStateProps>) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-3xl border border-gray-100 bg-white p-10 text-center dark:border-white/5 dark:bg-[#16171b]">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-10)] text-[var(--primary)]">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
      <div>
        <p className="text-xs font-black uppercase tracking-widest text-gray-900 dark:text-white">{title}</p>
        <p className="mt-1 text-xs font-medium text-gray-400">{description}</p>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, className, actionLabel, onAction }: PageStateProps) {
  return (
    <div className={cn('flex min-h-[220px] flex-col items-center justify-center rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center dark:border-white/10 dark:bg-[#16171b]', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-50 text-gray-400 dark:bg-white/5 dark:text-gray-500">
        <Inbox className="h-7 w-7" />
      </div>
      <p className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">{title}</p>
      {description && <p className="mt-2 max-w-sm text-xs font-medium leading-relaxed text-gray-400">{description}</p>}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[10px] font-black uppercase tracking-wider text-black transition-transform hover:scale-[1.02]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({ title, description, className, actionLabel = 'Reintentar', onAction }: PageStateProps) {
  return (
    <div className={cn('flex min-h-[220px] flex-col items-center justify-center rounded-3xl border border-red-500/10 bg-red-50 p-10 text-center dark:bg-red-500/5', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
        <AlertCircle className="h-7 w-7" />
      </div>
      <p className="text-sm font-black uppercase tracking-wider text-red-700 dark:text-red-300">{title}</p>
      {description && <p className="mt-2 max-w-sm text-xs font-medium leading-relaxed text-red-500/80 dark:text-red-200/70">{description}</p>}
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-[10px] font-black uppercase tracking-wider text-white transition-transform hover:scale-[1.02]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
