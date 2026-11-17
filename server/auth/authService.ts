/**
 * Wallet login ("Sign in with Ethereum / Solana"), no passwords:
 *
 *   1. POST /api/auth/nonce  { chain, address }      → a one-time message (expires in 5 min)
 *   2. the wallet signs that exact message (free, no transaction)
 *   3. POST /api/auth/verify { chain, address, signature, walletName }
 *      → signature checked; first sign-in creates the account (sign up), later ones log in.
 *        A random session token goes into an HttpOnly cookie; only its SHA-256 hash is stored.
 *
 * The message names the site's domain, so a signature made for another site can't be replayed here.
 */
import { claimPendingPlan } from '../billing/stripe.js';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthChallenge, UserAccount } from '../../shared/types.js';
import type { JsonDb } from '../db/jsonDb.js';
import { isValidAddress, normalizeAddress, verifyEvm, verifySolana, type WalletChain } from './signatures.js';

const NONCE_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 30 * 24 * 3_600_000;
const MAX_PENDING = 5_000;

export const SESSION_COOKIE = 'hc_session';

interface Pending {
  chain: WalletChain;
  address: string;
  message: string;
  expiresAt: number;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export class AuthError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class AuthService {
  /** nonce challenges waiting for a signature, keyed by `${chain}:${address}` */
  private readonly pending = new Map<string, Pending>();

  constructor(private readonly db: JsonDb) {}

  createChallenge(chainRaw: unknown, addressRaw: unknown, origin: string): AuthChallenge {
    const chain = parseChain(chainRaw);
    const address = String(addressRaw ?? '').trim();
    if (!isValidAddress(chain, address)) throw new AuthError(400, 'That is not a valid wallet address.');

    const url = safeOrigin(origin);
    const nonce = randomBytes(16).toString('hex');
    const now = Date.now();
    const expiresAt = now + NONCE_TTL_MS;
    const message = [
      `${url.host} wants you to sign in with your ${chain === 'evm' ? 'Ethereum' : 'Solana'} account:`,
      address,
      '',
      'Sign in to HypedCoin Scanner. This only proves you own this wallet: it is free, sends no transaction and grants no spending permission.',
      '',
      `URI: ${url.origin}`,
      'Version: 1',
      ...(chain === 'evm' ? ['Chain ID: 1'] : []),
      `Nonce: ${nonce}`,
      `Issued At: ${new Date(now).toISOString()}`,
      `Expiration Time: ${new Date(expiresAt).toISOString()}`,
    ].join('\n');

    if (this.pending.size >= MAX_PENDING) this.prune();
    this.pending.set(`${chain}:${normalizeAddress(chain, address)}`, { chain, address, message, expiresAt });
    return { message, expiresAt: new Date(expiresAt).toISOString() };
  }

  /** Check the signature; returns the account and a fresh session token. */
  verify(chainRaw: unknown, addressRaw: unknown, signatureRaw: unknown, walletNameRaw: unknown): { user: UserAccount; isNew: boolean; token: string; expiresAt: number } {
    const chain = parseChain(chainRaw);
    const address = String(addressRaw ?? '').trim();
    const signature = String(signatureRaw ?? '').trim();
    const key = `${chain}:${normalizeAddress(chain, address)}`;
    const p = this.pending.get(key);
    // One attempt per challenge: a failed or replayed signature needs a fresh message.
    this.pending.delete(key);
    if (!p || p.expiresAt < Date.now()) throw new AuthError(401, 'The sign-in request expired. Please try again.');

    const ok = chain === 'evm' ? verifyEvm(p.message, signature, address) : verifySolana(p.message, signature, address);
    if (!ok) throw new AuthError(401, 'The signature did not match this wallet.');

    const now = new Date().toISOString();
    const existing = this.db.getUser(key);
    const walletName = typeof walletNameRaw === 'string' ? walletNameRaw.slice(0, 40) : null;
    const user: UserAccount = existing
      ? { ...existing, lastLoginAt: now }
      : { id: key, chain, address: normalizeAddress(chain, address), walletName, createdAt: now, lastLoginAt: now };
    // Paid on the website before ever logging in: unlock the plan now.
    if (!existing) claimPendingPlan(this.db, user);
    this.db.upsertUser(user);

    const token = randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + SESSION_TTL_MS;
    this.db.pruneSessions();
    this.db.putSession(hashToken(token), { userId: user.id, expiresAt: new Date(expiresAt).toISOString() });
    this.db.save();
    return { user, isNew: !existing, token, expiresAt };
  }

  userForToken(token: string | undefined): UserAccount | null {
    if (!token) return null;
    const s = this.db.getSession(hashToken(token));
    if (!s || Date.parse(s.expiresAt) < Date.now()) return null;
    return this.db.getUser(s.userId) ?? null;
  }

  logout(token: string | undefined): void {
    if (!token) return;
    this.db.deleteSession(hashToken(token));
    this.db.save();
  }

  private prune(): void {
    const now = Date.now();
    for (const [k, p] of this.pending) if (p.expiresAt < now) this.pending.delete(k);
  }
}

function parseChain(raw: unknown): WalletChain {
  if (raw === 'evm' || raw === 'solana') return raw;
  throw new AuthError(400, 'chain must be "evm" or "solana".');
}

function safeOrigin(origin: string): URL {
  try {
    return new URL(origin);
  } catch {
    return new URL('http://localhost');
  }
}

/** Read one cookie from a Cookie header. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function sessionCookie(token: string, expiresAt: number, secure: boolean): string {
  return [`${SESSION_COOKIE}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Expires=${new Date(expiresAt).toUTCString()}`, ...(secure ? ['Secure'] : [])].join('; ');
}

export const clearSessionCookie = (secure: boolean) =>
  [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT', ...(secure ? ['Secure'] : [])].join('; ');
