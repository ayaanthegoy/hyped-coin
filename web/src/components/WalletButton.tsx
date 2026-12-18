/**
 * Header account control: "Log in / Sign up" opens the wallet picker; once
 * signed in it shows the wallet address with a menu (copy address, log out).
 */
import { useEffect, useRef, useState } from 'react';
import { LoginCancelled, type LoginStep, useAuth } from '../lib/auth';
import { AlertsModal } from './AlertsModal';
import { usePlan } from '../lib/plan';
import { PlanChip } from './Locked';
import { discoverWallets, isPendingRequest, walletErrorMessage, type WalletOption } from '../lib/wallets';

const short = (a: string) => `${a.slice(0, 5)}...${a.slice(-3)}`;

const STEP_TEXT: Record<LoginStep, (wallet: string) => string> = {
  connecting: (w) => `Approve the connection in ${w}…`,
  signing: (w) => `Sign the message in ${w}. It's free and sends no transaction.`,
  verifying: () => 'Checking the signature…',
};

function WalletIcon({ wallet }: { wallet: WalletOption }) {
  if (wallet.icon) return <img src={wallet.icon} alt="" className="h-8 w-8 rounded-lg" />;
  const tint = /phantom/i.test(wallet.name)
    ? 'from-[#ab9ff2] to-[#534bb1]'
    : /solflare/i.test(wallet.name)
      ? 'from-[#ffd166] to-[#fc7227]'
      : /metamask/i.test(wallet.name)
        ? 'from-[#f6851b] to-[#e2761b]'
        : /coinbase/i.test(wallet.name)
          ? 'from-[#2c5ff6] to-[#0052ff]'
          : 'from-slate-500 to-slate-700';
  return <span className={`grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br text-sm font-bold text-white ${tint}`}>{wallet.name[0]}</span>;
}

function WalletModal({ onClose }: { onClose: () => void }) {
  const { login } = useAuth();
  const [wallets, setWallets] = useState<WalletOption[] | null>(null);
  const [busy, setBusy] = useState<{ wallet: WalletOption; step: LoginStep } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Wallet that reported a stuck earlier request: show how to clear it + Try again. */
  const [stuck, setStuck] = useState<WalletOption | null>(null);
  const [welcome, setWelcome] = useState<string | null>(null);
  /** Bumped on every new attempt, cancel and close: an older attempt stops before its next wallet prompt. */
  const attempt = useRef(0);

  // Closing always works, even while waiting on the wallet (its pop-up may be hidden or dismissed).
  const close = () => {
    attempt.current++;
    onClose();
  };

  useEffect(() => {
    discoverWallets().then(setWallets);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      attempt.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = () => {
    attempt.current++;
    setBusy(null);
    setError(null);
  };

  const pick = async (wallet: WalletOption) => {
    if (!wallet.installed) return void window.open(wallet.installUrl, '_blank', 'noopener');
    setError(null);
    setStuck(null);
    const mine = ++attempt.current;
    const isCancelled = () => attempt.current !== mine;
    try {
      const session = await login(wallet, (step) => !isCancelled() && setBusy({ wallet, step }), isCancelled);
      if (isCancelled()) return;
      setBusy(null);
      setWelcome(session.isNew ? 'Welcome! Your account has been created.' : 'Welcome back!');
      window.setTimeout(onClose, 1_200);
    } catch (err) {
      if (err instanceof LoginCancelled || isCancelled()) return;
      setBusy(null);
      if (isPendingRequest(err)) setStuck(wallet);
      else setError(walletErrorMessage(err));
    }
  };

  const groups: [string, WalletOption[]][] = [
    ['Ethereum & Base wallets', (wallets ?? []).filter((w) => w.chain === 'evm')],
    ['Solana wallets', (wallets ?? []).filter((w) => w.chain === 'solana')],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:pt-24" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-title"
        className="w-full max-w-md animate-fade-in rounded-2xl bg-slate-900 p-6 shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="wallet-title" className="text-lg font-bold tracking-tight text-slate-50">
              Log in or sign up
            </h2>
            <p className="mt-1 text-sm text-slate-400">Connect a wallet. New wallets get an account automatically, with no password needed.</p>
          </div>
          <button onClick={close} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100" aria-label="Close">
            ✕
          </button>
        </div>

        {welcome ? (
          <p className="mt-6 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">✓ {welcome}</p>
        ) : busy ? (
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-slate-800/60 px-4 py-4">
            <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-600 border-t-blue-400" aria-hidden />
            <p className="flex-1 text-sm text-slate-200" aria-live="polite">
              {STEP_TEXT[busy.step](busy.wallet.name)}
              <span className="mt-1 block text-xs text-slate-500">Don't see it? Click the {busy.wallet.name} icon in your browser toolbar.</span>
            </p>
            <button onClick={cancel} className="shrink-0 rounded-full bg-slate-700/60 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700">
              Cancel
            </button>
          </div>
        ) : !wallets ? (
          <p className="mt-6 text-sm text-slate-400">Looking for wallets in your browser…</p>
        ) : (
          <div className="mt-5 space-y-5">
            {groups.map(([title, list]) => (
              <section key={title}>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-500">{title}</h3>
                <ul className="space-y-1.5">
                  {list.map((w) => (
                    <li key={w.id}>
                      <button
                        type="button"
                        onClick={() => pick(w)}
                        className="flex w-full items-center gap-3 rounded-xl bg-slate-800/50 px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                      >
                        <WalletIcon wallet={w} />
                        <span className={`flex-1 text-sm font-medium ${w.installed ? 'text-slate-100' : 'text-slate-400'}`}>{w.name}</span>
                        {w.installed ? (
                          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">Detected</span>
                        ) : (
                          <span className="text-xs text-blue-300">Install ↗</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {error && <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{error}</p>}

        {stuck && (
          <div className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <p className="font-semibold text-amber-200">{stuck.name} is still holding an earlier request</p>
            <p className="mt-1 text-amber-100/80">
              A website can't open the wallet for you, and {stuck.name} won't accept a new request until that one is answered. Or just pick a different wallet above.
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-amber-100/80">
              <li>
                Open {stuck.name}:{' '}
                {/metamask/i.test(stuck.name) ? (
                  <>
                    press <b>Alt + Shift + M</b> (Mac: <b>Option + Shift + M</b>), or use
                  </>
                ) : (
                  'use'
                )}{' '}
                your browser menu (<b>⋮</b> / <b>⋯</b> / <b>≡</b>) → <b>Extensions</b> → <b>{stuck.name}</b>. Then approve or reject the waiting request.
              </li>
              <li>Nothing waiting there? Lock {stuck.name} (its menu → Lock) and unlock it again.</li>
              <li>Still stuck? Close every browser window and reopen the browser. That always clears it.</li>
            </ol>
            <button
              onClick={() => pick(stuck)}
              className="mt-3 rounded-full bg-amber-400/20 px-3.5 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/30"
            >
              Try again
            </button>
          </div>
        )}

        <p className="mt-5 text-[11px] leading-relaxed text-slate-500">
          Signing in only proves you own the wallet. It never moves funds or asks for spending permission. On mobile, open this site inside your wallet app's browser.
        </p>
      </div>
    </div>
  );
}

export function WalletButton() {
  const { user, loading, logout } = useAuth();
  const { info, upgradeLink } = usePlan();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [menu]);

  if (loading) return <span className="h-9 w-32 animate-pulse rounded-xl bg-slate-800/60" aria-hidden />;

  if (user) {
    return (
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          aria-haspopup="menu"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900/60 px-4 py-2 text-sm font-medium text-slate-100 shadow-sm transition-all duration-200 hover:bg-slate-800/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-40" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="num font-mono">{short(user.address)}</span>
        </button>
        {menu && (
          <div role="menu" className="absolute right-0 z-40 mt-2 w-64 animate-fade-in rounded-xl bg-slate-900 p-2 text-sm shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
            <div className="px-3 py-2">
              <div className="text-xs text-slate-500">Signed in {user.walletName ? `with ${user.walletName}` : ''}</div>
              <div className="mt-0.5 break-all font-mono text-xs text-slate-200">{user.address}</div>
              <div className="mt-1 text-[11px] text-slate-500">Member since {new Date(user.createdAt).toLocaleDateString()}</div>
            </div>
            <button
              role="menuitem"
              onClick={() => {
                setMenu(false);
                setAlertsOpen(true);
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-slate-200 hover:bg-slate-800 hover:text-slate-50"
            >
              <span className="flex items-center justify-between gap-2">
                Alerts {info && !info.alerts && <PlanChip plan="elite" />}
              </span>
            </button>
            <div className="mt-1 flex items-center justify-between rounded-lg bg-slate-800/50 px-3 py-2 text-xs text-slate-400">
              <span>
                Plan: <PlanChip plan={info?.plan ?? 'free'} />
              </span>
              {info && info.plan !== 'elite' && (
                <a href={upgradeLink(info.plan === 'free' ? 'pro' : 'elite')} className="font-semibold text-lime-300 hover:text-lime-200">
                  Upgrade →
                </a>
              )}
            </div>
            <button
              role="menuitem"
              onClick={async () => {
                await navigator.clipboard.writeText(user.address).catch(() => undefined);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1_500);
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-slate-300 hover:bg-slate-800 hover:text-slate-100"
            >
              {copied ? '✓ Copied' : 'Copy address'}
            </button>
            <button
              role="menuitem"
              onClick={async () => {
                setMenu(false);
                await logout();
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-red-300 hover:bg-red-500/10"
            >
              Log out
            </button>
          </div>
        )}
        {alertsOpen && <AlertsModal onClose={() => setAlertsOpen(false)} />}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="whitespace-nowrap rounded-md border border-ink-600 px-3 py-1.5 text-[12px] font-medium text-ink-100 hover:border-ink-400"
      >
        Log in
      </button>
      {open && <WalletModal onClose={() => setOpen(false)} />}
    </>
  );
}
