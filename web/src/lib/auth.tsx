/**
 * Signed-in account state. Login = connect a wallet, sign a one-time message,
 * and the server starts a session (HttpOnly cookie). First login creates the account.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthChallenge, AuthSession, UserAccount } from '../../../shared/types';
import type { WalletOption } from './wallets';

export type LoginStep = 'connecting' | 'signing' | 'verifying';

interface AuthState {
  user: UserAccount | null;
  loading: boolean;
  /** `cancelled()` is checked between steps: once the user closes the dialog, no further wallet prompts appear. */
  login: (wallet: WalletOption, onStep: (s: LoginStep) => void, cancelled?: () => boolean) => Promise<AuthSession>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  login: () => Promise.reject(new Error('no auth provider')),
  logout: async () => undefined,
});

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}), credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

/** Thrown when the user closed the dialog mid-login. */
export class LoginCancelled extends Error {
  constructor() {
    super('Sign-in cancelled.');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: AuthSession | null) => setUser(s?.user ?? null))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (wallet: WalletOption, onStep: (s: LoginStep) => void, cancelled: () => boolean = () => false) => {
    const stopIfCancelled = () => {
      if (cancelled()) throw new LoginCancelled();
    };
    onStep('connecting');
    const { address, sign } = await wallet.connect();
    stopIfCancelled();
    const challenge = await post<AuthChallenge>('/api/auth/nonce', { chain: wallet.chain, address });
    stopIfCancelled();
    onStep('signing');
    const signature = await sign(challenge.message);
    stopIfCancelled();
    onStep('verifying');
    const session = await post<AuthSession>('/api/auth/verify', { chain: wallet.chain, address, signature, walletName: wallet.name });
    setUser(session.user);
    return session;
  }, []);

  const logout = useCallback(async () => {
    await post('/api/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
