/**
 * Regex patterns and extraction helpers for crypto signals inside tweet text:
 * contract addresses (Solana / EVM), $cashtags and #hashtags.
 */
import type { Chain } from '../../shared/types.js';

/** EVM (Ethereum, Base, …) address: 0x + 40 hex chars. */
export const EVM_ADDRESS_RE = /\b0x[a-fA-F0-9]{40}\b/g;

/**
 * Solana address: base58 (no 0, O, I, l), 32–44 chars. Base58 also matches
 * some long ordinary strings, so candidates are sanity-checked below.
 */
export const SOLANA_ADDRESS_RE = /(?<![A-Za-z0-9])[1-9A-HJ-NP-Za-km-z]{32,44}(?![A-Za-z0-9])/g;

/** $TICKER: must start with a letter so "$100" isn't a ticker. */
export const CASHTAG_RE = /\$([A-Za-z][A-Za-z0-9]{1,9})\b/g;

export const HASHTAG_RE = /#(\w{2,40})/g;

/** Tickers that are almost always noise when looking for *new* coins. */
const IGNORED_CASHTAGS = new Set(['BTC', 'ETH', 'SOL', 'USDT', 'USDC', 'USD', 'BNB', 'XRP', 'SPX', 'DXY']);

/**
 * Real Solana mints are random base58, so they mix upper case, lower case and
 * digits. Requiring all three removes nearly all false positives (hashes in
 * URLs, long words, etc).
 */
export function looksLikeSolanaAddress(candidate: string): boolean {
  return /[A-Z]/.test(candidate) && /[a-z]/.test(candidate) && /[1-9]/.test(candidate);
}

/**
 * A bare 0x address doesn't say which EVM chain it lives on. Use the tweet's
 * context as a first guess; metadata enrichment (DexScreener) corrects it later.
 */
export function inferEvmChain(text: string): Chain {
  if (/#base\b|\bon base\b|\bbase ?chain\b|@base\b|\bbase (?:gem|meme|token|coin)s?\b/i.test(text)) return 'base';
  return 'ethereum';
}

export interface ExtractedAddress {
  address: string;
  chain: Chain;
}

export interface ExtractedSignals {
  addresses: ExtractedAddress[];
  cashtags: string[];
  hashtags: string[];
}

/** Pull every crypto-relevant signal out of a tweet. Results are de-duplicated. */
export function extractSignals(text: string): ExtractedSignals {
  const addresses = new Map<string, ExtractedAddress>();

  for (const match of text.matchAll(EVM_ADDRESS_RE)) {
    const address = match[0].toLowerCase();
    addresses.set(address, { address, chain: inferEvmChain(text) });
  }

  // Strip URLs and EVM addresses first so their fragments aren't read as Solana mints.
  const withoutNoise = text.replace(/https?:\/\/\S+/g, ' ').replace(EVM_ADDRESS_RE, ' ');
  for (const match of withoutNoise.matchAll(SOLANA_ADDRESS_RE)) {
    if (looksLikeSolanaAddress(match[0])) addresses.set(match[0], { address: match[0], chain: 'solana' });
  }

  const cashtags = [...new Set([...text.matchAll(CASHTAG_RE)].map((m) => m[1].toUpperCase()))].filter(
    (t) => !IGNORED_CASHTAGS.has(t),
  );
  const hashtags = [...new Set([...text.matchAll(HASHTAG_RE)].map((m) => m[1].toLowerCase()))];

  return { addresses: [...addresses.values()], cashtags, hashtags };
}
