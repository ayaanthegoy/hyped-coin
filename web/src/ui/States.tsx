/** Skeleton (static, no shimmer), empty state, error state and the skip link. */
import type { ReactNode } from 'react';
import { cn } from './cn';
import { IconWarning } from './icons';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded bg-surface-2', className)} />;
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <p className="text-sm font-medium text-fg">{title}</p>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action}
    </div>
  );
}

/** What failed and how to retry. */
export function ErrorState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded border border-line bg-danger-soft px-3 py-2 text-sm text-fg">
      <IconWarning className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {body && <p className="text-muted">{body}</p>}
      </div>
      {action}
    </div>
  );
}

/** First focusable element on the page; jumps to <main id="main">. */
export function SkipLink() {
  return (
    <a href="#main" className="sr-only-focusable fixed left-2 top-2 z-skip rounded bg-accent px-3 py-2 text-sm font-medium text-accent-on">
      Skip to main content
    </a>
  );
}
