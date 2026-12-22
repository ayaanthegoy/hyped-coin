/**
 * Starred launches / tokens. Signed in: saved to the account (and merged with
 * anything starred before logging in). Signed out: kept in this browser.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';

const STORAGE_KEY = 'hc-watchlist';

const readLocal = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const writeLocal = (ids: string[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    /* per-viewer convenience only */
  }
};

const WatchlistContext = createContext<{ ids: Set<string>; toggle: (id: string) => void }>({ ids: new Set(), toggle: () => undefined });

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<string>>(() => new Set(readLocal()));
  const signedIn = useRef(false);

  const save = useCallback((next: Set<string>) => {
    const list = [...next];
    if (signedIn.current) {
      fetch('/api/watchlist', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: list }) }).catch(() => undefined);
    } else writeLocal(list);
  }, []);

  // On login: merge stars made while signed out into the account, then use the account's list.
  useEffect(() => {
    signedIn.current = Boolean(user);
    if (!user) {
      setIds(new Set(readLocal()));
      return;
    }
    const local = readLocal();
    const merged = new Set([...(user.watchlist ?? []), ...local]);
    setIds(merged);
    if (local.length) {
      save(merged);
      writeLocal([]);
    }
  }, [user, save]);

  const toggle = useCallback(
    (id: string) =>
      setIds((prev) => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        save(next);
        return next;
      }),
    [save],
  );

  return <WatchlistContext.Provider value={{ ids, toggle }}>{children}</WatchlistContext.Provider>;
}

export const useWatchlist = () => useContext(WatchlistContext);

/** ☆ / ★ button for a card (doesn't open the card). */
export function StarButton({ id, name }: { id: string; name: string }) {
  const { ids, toggle } = useWatchlist();
  const on = ids.has(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from watchlist` : `Add ${name} to watchlist`}
      title={on ? 'Remove from watchlist' : 'Add to watchlist'}
      onClick={(e) => {
        e.stopPropagation();
        toggle(id);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-base transition-all duration-200  ${
        on ? 'bg-amber-400/15 text-amber-300' : 'text-slate-500 hover:bg-slate-800 hover:text-amber-200'
      }`}
    >
      {on ? '★' : '☆'}
    </button>
  );
}

/**
 * Coins in the watchlist, as bare addresses. The old app saved pump.fun coins as `pumpfun:<mint>` and the terminal
 * board saves the bare mint; both mean the same coin (round 4: the pop-up's Watch and the cards now agree).
 */
export const watchedMints = (ids: ReadonlySet<string>): Set<string> => new Set([...ids].map((id) => (id.startsWith('pumpfun:') ? id.slice(8) : id)));

/** Watch or unwatch a coin, whichever form it was saved in (both forms removed when unwatching). */
export function toggleCoin(ids: ReadonlySet<string>, toggle: (id: string) => void, mint: string): void {
  const forms = [mint, `pumpfun:${mint}`].filter((f) => ids.has(f));
  if (forms.length) forms.forEach(toggle);
  else toggle(mint);
}
