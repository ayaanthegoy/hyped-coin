/**
 * Wallet signature checks for "Sign in with Ethereum / Solana".
 *
 *   EVM (MetaMask, Coinbase Wallet, Rabby, Phantom-EVM…)  personal_sign (EIP-191):
 *     recover the signer from keccak256("\x19Ethereum Signed Message:\n" + len + message)
 *   Solana (Phantom, Solflare, Backpack…)  signMessage: ed25519 over the UTF-8 message,
 *     checked against the base58 public key (which is the address)
 */
import { ed25519 } from '@noble/curves/ed25519';
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { base58, base64 } from '@scure/base';

export type WalletChain = 'evm' | 'solana';

export const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
export const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidAddress(chain: WalletChain, address: string): boolean {
  if (chain === 'evm') return EVM_ADDRESS.test(address);
  if (!SOLANA_ADDRESS.test(address)) return false;
  try {
    return base58.decode(address).length === 32;
  } catch {
    return false;
  }
}

/** Canonical form used as the account key (EVM addresses are case-insensitive). */
export const normalizeAddress = (chain: WalletChain, address: string) => (chain === 'evm' ? address.toLowerCase() : address);

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/** EIP-191 personal_sign: does `signature` (0x + 65 bytes) over `message` come from `address`? */
export function verifyEvm(message: string, signature: string, address: string): boolean {
  try {
    const sig = hexToBytes(signature.replace(/^0x/, ''));
    if (sig.length !== 65) return false;
    let v = sig[64];
    if (v >= 27) v -= 27;
    if (v !== 0 && v !== 1) return false;
    const msg = utf8ToBytes(message);
    const digest = keccak_256(concat(utf8ToBytes(`\x19Ethereum Signed Message:\n${msg.length}`), msg));
    const pub = secp256k1.Signature.fromCompact(sig.slice(0, 64)).addRecoveryBit(v).recoverPublicKey(digest).toRawBytes(false);
    const recovered = `0x${bytesToHex(keccak_256(pub.slice(1)).slice(-20))}`;
    return recovered === address.toLowerCase();
  } catch {
    return false;
  }
}

/** Solana signMessage: ed25519 `signature` (base64) over the UTF-8 `message` by `address` (base58 public key). */
export function verifySolana(message: string, signature: string, address: string): boolean {
  try {
    const sig = base64.decode(signature);
    const pub = base58.decode(address);
    if (sig.length !== 64 || pub.length !== 32) return false;
    return ed25519.verify(sig, utf8ToBytes(message), pub);
  } catch {
    return false;
  }
}
