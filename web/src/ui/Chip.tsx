/**
 * Chip / badge. Colour is never the only signal: a chip always has text, and tones that carry meaning
 * (danger, warning, success) show an icon too.
 */
import type { ReactNode } from 'react';
import { cn } from './cn';
import { IconCheck, IconFlag, IconWarning } from './icons';

export type Tone = 'neutral' | 'accent' | 'danger' | 'warning' | 'success';
const TONE: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-fg',
  accent: 'bg-accent-soft text-accent-fg',
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  success: 'bg-success-soft text-success',
};
const DEFAULT_ICON: Partial<Record<Tone, ReactNode>> = {
  danger: <IconFlag className="h-3.5 w-3.5" />,
  warning: <IconWarning className="h-3.5 w-3.5" />,
  success: <IconCheck className="h-3.5 w-3.5" />,
};

export function Chip({ tone = 'neutral', icon, children, title, className }: { tone?: Tone; icon?: ReactNode | false; children: ReactNode; title?: string; className?: string }) {
  const shown = icon === false ? null : icon ?? DEFAULT_ICON[tone];
  return (
    <span title={title} className={cn('num inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium', TONE[tone], className)}>
      {shown}
      {children}
    </span>
  );
}
