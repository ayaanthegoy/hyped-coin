/** Coin logo: the token image the board sends; a neutral raised square when there is none or it fails. Silent for screen readers. */
import { useState } from 'react';

export function CoinLogo({ image, size = 34 }: { mint?: string; image: string | null; label?: string; size?: number }) {
  // Which image failed (so a new image for the same card gets its own try).
  const [broken, setBroken] = useState<string | null>(null);
  if (image && broken !== image)
    return <img src={image} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(image)} className="shrink-0 rounded-chip bg-raised object-cover" style={{ width: size, height: size }} />;
  return <span aria-hidden className="block shrink-0 rounded-chip bg-raised" style={{ width: size, height: size }} />;
}
