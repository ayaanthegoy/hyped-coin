/**
 * Finds Solana addresses in a Telegram post. Calls put them in three places:
 *   - the text itself (bare addresses),
 *   - links: in the text, behind link text (entities) and in inline buttons
 *     (pump.fun/coin/<mint>, dexscreener.com/solana/<pair>, bot ?start=<prefix>_<mint>, …),
 * An address may be a token mint, a DEX pool or a pump.fun bonding curve: resolve.ts tells them apart.
 * Pure functions only, so every rule is unit-tested.
 */
import { looksLikeSolanaAddress } from '../ingestion/patterns.js';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
/** True when the string base58-decodes to exactly 32 bytes (a real Solana public key, not just address-shaped text). */
export function isPubkey(s: string): boolean {
  let n = 0n;
  for (const ch of s) {
    const v = B58.indexOf(ch);
    if (v < 0) return false;
    n = n * 58n + BigInt(v);
  }
  const lead = s.length - s.replace(/^1+/, '').length;
  const bytes = n === 0n ? 0 : Math.ceil(n.toString(16).length / 2);
  return lead + bytes === 32;
}

export type AddressSource = 'text' | 'link' | 'button';
export interface FoundAddress {
  address: string;
  via: AddressSource;
}
export interface PostParts {
  text: string;
  /** URLs from text entities (MessageEntityUrl / MessageEntityTextUrl). */
  linkUrls?: string[];
  /** URLs from inline keyboard buttons. */
  buttonUrls?: string[];
}

/** Well-known accounts that appear in posts but are never a call (SOL, stablecoins, programs). */
export const IGNORED_ADDRESSES = new Set([
  'So11111111111111111111111111111111111111112', // wrapped SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // SPL token program
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // Token-2022 program
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', // pump.fun program
  'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA', // PumpSwap program
]);

const B58_RUN = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/gi;

/** Base58 runs of address length that look like random keys (mixed case + digits). */
function candidates(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(B58_RUN)) {
    const before = m.index === 0 ? '' : s[m.index! - 1];
    const after = s[m.index! + m[0].length] ?? '';
    // A run glued to more base58 characters is part of a longer string (a hash, a tx signature).
    if (/[1-9A-HJ-NP-Za-km-z]/.test(before) || /[1-9A-HJ-NP-Za-km-z]/.test(after)) continue;
    if (looksLikeSolanaAddress(m[0]) && isPubkey(m[0]) && !IGNORED_ADDRESSES.has(m[0])) out.push(m[0]);
  }
  return out;
}

/** Address-length pieces of a URL: split on every non-base58 character (/ ? = & _ - . etc). */
export function addressesInUrl(url: string): string[] {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    /* keep raw */
  }
  return [...new Set(decoded.split(/[^1-9A-HJ-NP-Za-km-z]+/).filter((p) => p.length >= 32 && p.length <= 44 && looksLikeSolanaAddress(p) && isPubkey(p) && !IGNORED_ADDRESSES.has(p)))];
}

/** Every distinct address in a post, first place it was seen wins (text > link > button). */
export function addressesInPost(p: PostParts): FoundAddress[] {
  const seen = new Map<string, AddressSource>();
  const add = (a: string, via: AddressSource) => {
    if (!seen.has(a)) seen.set(a, via);
  };
  const urlsInText = [...(p.text.matchAll(URL_IN_TEXT) ?? [])].map((m) => m[0]);
  for (const a of candidates(p.text.replace(URL_IN_TEXT, ' '))) add(a, 'text');
  for (const u of [...urlsInText, ...(p.linkUrls ?? [])]) for (const a of addressesInUrl(u)) add(a, 'link');
  for (const u of p.buttonUrls ?? []) for (const a of addressesInUrl(u)) add(a, 'button');
  return [...seen.entries()].map(([address, via]) => ({ address, via }));
}
