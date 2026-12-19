/**
 * Dialog, drawer and sheet. On open, focus moves into it (the `initialFocus` element, else the first focusable);
 * Tab is kept inside; Escape and the close button close it; focus returns to whatever opened it.
 * The page behind can't scroll. Variants: centred dialog, right-hand drawer, bottom sheet; all full-screen on phones.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { focusableIn, trapIndex } from './keys';
import { IconButton } from './Button';
import { IconClose } from './icons';

export function useFocusTrap(ref: RefObject<HTMLElement>, active: boolean, onEscape: () => void, initialFocus?: RefObject<HTMLElement>) {
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const opener = document.activeElement as HTMLElement | null;
    (initialFocus?.current ?? focusableIn(root)[0] ?? root).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscape();
        return;
      }
      if (e.key !== 'Tab') return;
      const els = focusableIn(root);
      const next = trapIndex(els.indexOf(document.activeElement as HTMLElement), els.length, e.shiftKey);
      if (next === null) return;
      e.preventDefault();
      (next === -1 ? root : els[next]).focus();
    };
    root.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      root.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [active, ref, onEscape, initialFocus]);
}

const PANEL = {
  dialog: 'm-auto max-h-[calc(100dvh-2rem)] w-full max-w-lg rounded max-sm:m-0 max-sm:h-full max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none',
  drawer: 'ml-auto h-full w-full max-w-[460px] border-l',
  sheet: 'mt-auto max-h-[85dvh] w-full rounded-t sm:m-auto sm:max-w-lg sm:rounded',
} as const;

export function Dialog({ title, description, onClose, children, footer, variant = 'dialog', initialFocus, titleAs: TitleTag = 'h2' }: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: keyof typeof PANEL;
  initialFocus?: RefObject<HTMLElement>;
  titleAs?: 'h1' | 'h2';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useFocusTrap(ref, true, onClose, initialFocus);
  return createPortal(
    <div className="fixed inset-0 z-dialog flex bg-black/60 p-0 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined} tabIndex={-1}
        className={cn('flex flex-col border-line bg-surface text-fg shadow-float', variant === 'dialog' && 'border', PANEL[variant])}>
        <div className="flex items-start gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <TitleTag id={`${id}-t`} className="text-base font-semibold">{title}</TitleTag>
            {description && <p id={`${id}-d`} className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}><IconClose /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
