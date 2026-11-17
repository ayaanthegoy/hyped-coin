/**
 * Visual effects on/off. Always on unless the user turns them off with the
 * header button; the choice is remembered per browser.
 * Off = no particles, radar sweep, grain, animated borders or custom cursor.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'hc-effects';
type Saved = 'on' | 'off';

interface EffectsState {
  enabled: boolean;
  toggle: () => void;
}

const EffectsContext = createContext<EffectsState>({ enabled: true, toggle: () => undefined });

const read = (): Saved | null => {
  try {
    // Older versions could save 'auto-off'; only an explicit 'off' counts now.
    return localStorage.getItem(KEY) === 'off' ? 'off' : null;
  } catch {
    return null;
  }
};
const write = (v: Saved) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked */
  }
};

export function EffectsProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved | null>(read);
  const enabled = saved !== 'off';

  useEffect(() => {
    document.documentElement.classList.toggle('hc-lite', !enabled);
  }, [enabled]);

  const toggle = useCallback(() => {
    setSaved((s) => {
      const next: Saved = s === 'off' ? 'on' : 'off';
      write(next);
      return next;
    });
  }, []);

  return <EffectsContext.Provider value={{ enabled, toggle }}>{children}</EffectsContext.Provider>;
}

export const useEffects = () => useContext(EffectsContext);
