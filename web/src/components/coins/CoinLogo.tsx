/** Coin logo from the image the board already sends; a coloured initials square when there is none or it fails. Silent for screen readers. */
import { useState } from 'react';

const TINTS = ['#1f6f54', '#6b4fb3', '#9a5b13', '#2a6597', '#8c3a5b', '#4d6b1f', '#7a4a2a', '#2f6f73'];

export function CoinLogo({ mint, image, label, size = 40 }: { mint: string; image: string | null; label: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (image && !broken)
    return <img src={image} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} className="shrink-0 rounded-md bg-surface-2 object-cover" style={{ width: size, height: size }} />;
  let h = 0;
  for (let i = 0; i < mint.length; i++) h = (h * 31 + mint.charCodeAt(i)) >>> 0;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-md font-mono text-xs font-bold text-white" style={{ width: size, height: size, background: TINTS[h % TINTS.length] }}>
      {label.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '?'}
    </span>
  );
}
