/**
 * Browser wallet discovery and signing, with no wallet SDKs:
 *   - Ethereum-style wallets announce themselves via EIP-6963 (MetaMask,
 *     Coinbase Wallet, Rabby, Brave, Phantom-EVM…); window.ethereum is the fallback.
 *   - Solana wallets inject window.phantom.solana, window.solflare, window.backpack.
 * Wallets that aren't installed are listed with their official download page.
 */
import type { WalletChain } from '../../../shared/types';

export interface ConnectedWallet {
  address: string;
  /** Sign the login message; returns the signature in the server's expected encoding. */
  sign: (message: string) => Promise<string>;
}

export interface WalletOption {
  id: string;
  name: string;
  chain: WalletChain;
  /** Data-URI / URL icon when the wallet provides one. */
  icon: string | null;
  installed: boolean;
  installUrl: string;
  connect: () => Promise<ConnectedWallet>;
}

interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  isPhantom?: boolean;
  isRabby?: boolean;
  isBraveWallet?: boolean;
}

interface Eip6963Detail {
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: Eip1193;
}

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toString(): string } | null;
  connect(): Promise<{ publicKey?: { toString(): string } } | void>;
  signMessage(message: Uint8Array, encoding?: string): Promise<Uint8Array | { signature: Uint8Array }>;
}

type WalletWindow = Window & {
  ethereum?: Eip1193;
  phantom?: { solana?: SolanaProvider };
  solana?: SolanaProvider;
  solflare?: SolanaProvider;
  backpack?: SolanaProvider;
};

const w = () => window as WalletWindow;

const toHex = (s: string) => `0x${[...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

function evmWallet(id: string, name: string, icon: string | null, provider: Eip1193): WalletOption {
  return {
    id,
    name,
    chain: 'evm',
    icon,
    installed: true,
    installUrl: '',
    connect: async () => {
      // Already connected to this site? Use it without opening a connection prompt
      // (also avoids a second prompt colliding with one the wallet still has open).
      let accounts = (await provider.request({ method: 'eth_accounts' }).catch(() => [])) as string[];
      if (!accounts?.length) accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
      const address = accounts?.[0];
      if (!address) throw new Error('No account was shared by the wallet.');
      return {
        address,
        sign: async (message) => (await provider.request({ method: 'personal_sign', params: [toHex(message), address] })) as string,
      };
    },
  };
}

function solanaWallet(id: string, name: string, provider: SolanaProvider): WalletOption {
  return {
    id,
    name,
    chain: 'solana',
    icon: null,
    installed: true,
    installUrl: '',
    connect: async () => {
      const r = await provider.connect();
      const key = (r && 'publicKey' in r ? r.publicKey : null) ?? provider.publicKey;
      if (!key) throw new Error('No account was shared by the wallet.');
      const address = key.toString();
      return {
        address,
        sign: async (message) => {
          const out = await provider.signMessage(new TextEncoder().encode(message), 'utf8');
          return toBase64(out instanceof Uint8Array ? out : out.signature);
        },
      };
    },
  };
}

/** Popular wallets shown with an install link when they aren't detected. */
const SUGGESTED: { name: string; chain: WalletChain; installUrl: string; match: RegExp }[] = [
  { name: 'MetaMask', chain: 'evm', installUrl: 'https://metamask.io/download/', match: /metamask/i },
  { name: 'Coinbase Wallet', chain: 'evm', installUrl: 'https://www.coinbase.com/wallet/downloads', match: /coinbase/i },
  { name: 'Phantom', chain: 'solana', installUrl: 'https://phantom.com/download', match: /phantom/i },
  { name: 'Solflare', chain: 'solana', installUrl: 'https://solflare.com/download', match: /solflare/i },
];

/** Find every installed wallet (EIP-6963 needs a moment for wallets to answer). */
export async function discoverWallets(): Promise<WalletOption[]> {
  const found: WalletOption[] = [];

  // Ethereum-style wallets.
  const announced: Eip6963Detail[] = [];
  const onAnnounce = (e: Event) => announced.push((e as CustomEvent<Eip6963Detail>).detail);
  window.addEventListener('eip6963:announceProvider', onAnnounce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  await new Promise((r) => setTimeout(r, 300));
  window.removeEventListener('eip6963:announceProvider', onAnnounce);
  const seen = new Set<string>();
  for (const d of announced) {
    if (!d?.info || !d.provider || seen.has(d.info.rdns)) continue;
    seen.add(d.info.rdns);
    found.push(evmWallet(`evm:${d.info.rdns}`, d.info.name, d.info.icon, d.provider));
  }
  const eth = w().ethereum;
  if (!announced.length && eth) {
    const name = eth.isMetaMask ? 'MetaMask' : eth.isCoinbaseWallet ? 'Coinbase Wallet' : eth.isRabby ? 'Rabby' : eth.isBraveWallet ? 'Brave Wallet' : eth.isPhantom ? 'Phantom' : 'Browser wallet';
    found.push(evmWallet('evm:injected', name, null, eth));
  }

  // Solana wallets.
  const phantom = w().phantom?.solana ?? (w().solana?.isPhantom ? w().solana : undefined);
  if (phantom) found.push(solanaWallet('solana:phantom', 'Phantom', phantom));
  if (w().solflare?.isSolflare) found.push(solanaWallet('solana:solflare', 'Solflare', w().solflare!));
  if (w().backpack) found.push(solanaWallet('solana:backpack', 'Backpack', w().backpack!));
  if (!phantom && w().solana && !w().solana!.isPhantom) found.push(solanaWallet('solana:injected', 'Solana wallet', w().solana!));

  for (const s of SUGGESTED) {
    if (found.some((f) => f.chain === s.chain && s.match.test(f.name))) continue;
    found.push({
      id: `install:${s.chain}:${s.name}`,
      name: s.name,
      chain: s.chain,
      icon: null,
      installed: false,
      installUrl: s.installUrl,
      connect: () => Promise.reject(new Error('not installed')),
    });
  }
  return found;
}

/** Turn wallet errors into plain words. */
/** The wallet is still holding an earlier, unanswered request (MetaMask error -32002). */
export const isPendingRequest = (err: unknown) => {
  const e = err as { code?: number; message?: string };
  return e?.code === -32002 || /already pending|request.*pending/i.test(e?.message ?? '');
};

export function walletErrorMessage(err: unknown): string {
  const e = err as { code?: number; message?: string };
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? '')) return 'You cancelled the request in your wallet.';
  if (isPendingRequest(err)) return 'Your wallet is still holding an earlier request.';
  return e?.message || 'Something went wrong with the wallet.';
}
