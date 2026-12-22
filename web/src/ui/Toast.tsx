/**
 * Toasts for short confirmations ("Address copied"). Announced through one polite live region; each toast can be
 * dismissed, and its timer pauses while it is hovered or focused.
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { IconClose } from './icons';

interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
const ToastContext = createContext<{ show: (text: string, action?: { label: string; run: () => void }) => void }>({ show: () => undefined });
const LIFE_MS = 5_000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, number>());
  const remove = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const arm = useCallback((id: number) => timers.current.set(id, window.setTimeout(() => remove(id), LIFE_MS)), [remove]);
  const show = useCallback((text: string, action?: { label: string; run: () => void }) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    arm(id);
  }, [arm]);
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-toast flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-center gap-2 rounded border border-line bg-surface py-1.5 pl-3 pr-1.5 text-sm text-fg shadow-float"
            onMouseEnter={() => window.clearTimeout(timers.current.get(t.id))} onMouseLeave={() => arm(t.id)}
            onFocus={() => window.clearTimeout(timers.current.get(t.id))} onBlur={() => arm(t.id)}>
            {t.text}
            {t.action && (
              <button type="button" onClick={() => { t.action!.run(); remove(t.id); }} className="tap h-7 rounded border border-line-strong px-2 text-xs text-fg-2 hover:text-fg">
                {t.action.label}
              </button>
            )}
            <IconButton size="sm" label="Dismiss" onClick={() => remove(t.id)}><IconClose className="h-3.5 w-3.5" /></IconButton>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
