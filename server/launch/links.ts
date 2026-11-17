/**
 * Helpers that turn raw URLs into labelled links: socials, websites and
 * "where to buy" (launchpads, DEXes, trading terminals).
 */
import type { LaunchLink } from '../../shared/types.js';

export interface SortedLinks {
  whereToBuy: LaunchLink[];
  links: LaunchLink[];
  /** Contract address found in a buy link (e.g. pump.fun/coin/<mint>). */
  ca: string | null;
  /** Project X handle from an x.com/<handle> profile link. */
  xHandle: string | null;
  /** x.com/<someone>/status/… link: a post by some account, not a profile. */
  xPost: string | null;
}

const BUY_SITES: [RegExp, string][] = [
  [/pump\.fun/i, 'pump.fun'],
  [/(?:^|\.)letsbonk\.fun|bonk\.fun/i, 'letsbonk.fun'],
  [/raydium\.io/i, 'Raydium'],
  [/jup\.ag/i, 'Jupiter'],
  [/dexscreener\.com/i, 'DexScreener'],
  [/(?:app\.)?uniswap\.org/i, 'Uniswap'],
  [/four\.meme/i, 'four.meme'],
  [/pancakeswap\.finance/i, 'PancakeSwap'],
  [/birdeye\.so/i, 'Birdeye'],
  [/photon-sol\.tinyastro\.io|photon/i, 'Photon'],
  [/axiom\.trade/i, 'Axiom'],
  [/gmgn\.ai/i, 'GMGN'],
  [/bullx\.io/i, 'BullX'],
  [/moonshot\.(?:money|cc)/i, 'Moonshot'],
  [/believe\.app/i, 'Believe'],
  [/clanker\.world/i, 'Clanker'],
  [/zora\.co/i, 'Zora'],
  [/pinksale\.finance/i, 'PinkSale (presale)'],
];

const SKIP_HOSTS = /(?:^|\.)(?:t\.co|youtube\.com|youtu\.be|instagram\.com|tiktok\.com|linktr\.ee|imgur\.com|giphy\.com|tenor\.com|ipfs\.io|pbs\.twimg\.com)$/i;

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function sortLinks(urls: Iterable<string>): SortedLinks {
  const out: SortedLinks = { whereToBuy: [], links: [], ca: null, xHandle: null, xPost: null };
  const seen = new Set<string>();
  const add = (list: LaunchLink[], label: string, url: string) => {
    if (seen.has(url)) return;
    seen.add(url);
    list.push({ label, url });
  };

  for (const raw of urls) {
    const url = raw.replace(/[).,!?]+$/, '');
    const h = host(url);
    if (!h) continue;

    const x = url.match(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(\/status\/\d+)?/i);
    if (x) {
      if (['i', 'home', 'search', 'intent', 'share', 'hashtag'].includes(x[1].toLowerCase())) continue;
      if (x[2]) out.xPost ??= url;
      else {
        out.xHandle ??= x[1];
        add(out.links, `X @${x[1]}`, url);
      }
      continue;
    }
    if (/^t\.me$|telegram\.(?:me|org)$/i.test(h)) {
      add(out.links, 'Telegram', url);
      continue;
    }
    if (/discord\.(?:gg|com)$/i.test(h)) {
      add(out.links, 'Discord', url);
      continue;
    }
    const buy = BUY_SITES.find(([re]) => re.test(h));
    if (buy) {
      const mint = url.match(/pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/)?.[1] ?? url.match(/(0x[a-fA-F0-9]{40})/)?.[1] ?? null;
      if (mint) out.ca ??= mint;
      add(out.whereToBuy, buy[1], url);
      continue;
    }
    if (SKIP_HOSTS.test(h)) continue;
    add(out.links, out.links.some((l) => l.label === 'Website') ? h : 'Website', url);
  }
  return out;
}

/** Buy links once the contract address is known. */
export function buyLinksFor(chain: string | null, ca: string, platform: string | null): LaunchLink[] {
  if (chain === 'solana' || (!chain && !ca.startsWith('0x'))) {
    return [
      ...(platform === 'pump.fun' || ca.endsWith('pump') ? [{ label: 'pump.fun', url: `https://pump.fun/coin/${ca}` }] : []),
      { label: 'Jupiter', url: `https://jup.ag/swap/SOL-${ca}` },
      { label: 'DexScreener', url: `https://dexscreener.com/solana/${ca}` },
    ];
  }
  const net = chain === 'base' ? 'base' : chain === 'bnb' ? 'bsc' : 'ethereum';
  return [
    net === 'bsc'
      ? { label: 'PancakeSwap', url: `https://pancakeswap.finance/swap?outputCurrency=${ca}` }
      : { label: 'Uniswap', url: `https://app.uniswap.org/swap?chain=${net === 'ethereum' ? 'mainnet' : net}&outputCurrency=${ca}` },
    { label: 'DexScreener', url: `https://dexscreener.com/${net}/${ca}` },
  ];
}

/** Platform home pages, used before the contract address is posted. */
export const PLATFORM_HOME: Record<string, string> = {
  'pump.fun': 'https://pump.fun',
  'letsbonk.fun': 'https://letsbonk.fun',
  Raydium: 'https://raydium.io/launchpad/',
  Believe: 'https://believe.app',
  Moonshot: 'https://moonshot.money',
  'four.meme': 'https://four.meme',
  Clanker: 'https://clanker.world',
  Zora: 'https://zora.co',
  Virtuals: 'https://app.virtuals.io',
  Meteora: 'https://app.meteora.ag',
  Uniswap: 'https://app.uniswap.org',
};
