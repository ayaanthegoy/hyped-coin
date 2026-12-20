/**
 * Theme: System (follows prefers-color-scheme), Dark or Light. The choice is saved per browser under "hc-theme";
 * "system" is stored as no value. index.html applies the same rule before React starts, so there is no flash.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { THEME_SWITCH } from './flags';

export type ThemeChoice = 'system' | 'dark' | 'light';
export type Theme = 'dark' | 'light';
export const THEME_KEY = 'hc-theme';

/** What a stored value means ("system" when missing or unknown). */
export function parseChoice(saved: string | null | undefined): ThemeChoice {
  return saved === 'dark' || saved === 'light' ? saved : 'system';
}
/** The theme actually shown. */
export function resolveTheme(choice: ThemeChoice, systemPrefersLight: boolean): Theme {
  return choice === 'system' ? (systemPrefersLight ? 'light' : 'dark') : choice;
}
/** Value to store: nothing for "system", so a later change of the system setting is followed. */
export function storedValue(choice: ThemeChoice): string | null {
  return choice === 'system' ? null : choice;
}

interface ThemeState {
  choice: ThemeChoice;
  theme: Theme;
  setChoice: (c: ThemeChoice) => void;
}
const ThemeContext = createContext<ThemeState>({ choice: 'system', theme: 'dark', setChoice: () => undefined });

const query = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null);
const readSaved = (): ThemeChoice => {
  try {
    return parseChoice(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(readSaved);
  const [systemLight, setSystemLight] = useState(() => query()?.matches ?? false);
  const theme: Theme = THEME_SWITCH ? resolveTheme(choice, systemLight) : 'dark';

  useEffect(() => {
    const q = query();
    if (!q) return;
    const on = (e: MediaQueryListEvent) => setSystemLight(e.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f3f7f5' : '#04080a');
  }, [theme]);

  const setChoice = useCallback((c: ThemeChoice) => {
    setChoiceState(c);
    try {
      const v = storedValue(c);
      if (v) localStorage.setItem(THEME_KEY, v);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }, []);

  return <ThemeContext.Provider value={{ choice, theme, setChoice }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
