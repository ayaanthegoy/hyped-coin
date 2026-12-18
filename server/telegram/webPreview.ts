/**
 * Reads public Telegram channels through Telegram's own public web preview (https://t.me/s/<channel>), the page
 * anyone can open in a browser without an account. No login, no phone number, no session. It shows a channel's
 * latest ~20 posts; older posts are paged with ?before=<id>. A single post can be checked with
 * https://t.me/<channel>/<id>?embed=1, which answers "Post not found" once the channel deletes it.
 *
 * Parsing is pure (parsePreview / parseEmbedGone) so it is unit-tested on saved pages.
 */
import type { PostParts } from './extract.js';

export interface PreviewPost {
  id: number;
  /** ms since epoch */
  date: number;
  views: number | null;
  parts: PostParts;
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  // Invisible direction / joiner marks Telegram puts around names: dropped.
  lrm: '', rlm: '', zwj: '', zwnj: '', shy: '',
};
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  ).trim();
}

/** "1.2K" → 1200 */
export function parseViews(s: string | undefined): number | null {
  if (!s) return null;
  const m = s.trim().match(/^([\d.]+)\s*([KM]?)$/i);
  if (!m) return null;
  const n = parseFloat(m[1]) * (m[2].toUpperCase() === 'K' ? 1e3 : m[2].toUpperCase() === 'M' ? 1e6 : 1);
  return Math.round(n);
}

/** The text element's inner HTML: from its opening tag to the matching </div> (it may contain nested divs). */
function innerDiv(html: string, from: number): string {
  const open = html.indexOf('>', from) + 1;
  let depth = 1;
  const re = /<\/?div\b/gi;
  re.lastIndex = open;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index);
  }
  return html.slice(open);
}

/** Posts on a t.me/s/<channel> page, oldest first. Service messages (no data-post) are skipped. */
export function parsePreview(html: string, channel: string): PreviewPost[] {
  const out: PreviewPost[] = [];
  const blocks = html.split(/class="tgme_widget_message_wrap/).slice(1);
  for (const b of blocks) {
    const post = b.match(/data-post="([^"/]+)\/(\d+)"/);
    if (!post || post[1].toLowerCase() !== channel.toLowerCase()) continue;
    const time = b.match(/<time[^>]*datetime="([^"]+)"/);
    const ti = b.search(/class="tgme_widget_message_text[^"]*"/);
    const textHtml = ti >= 0 ? innerDiv(b, ti) : '';
    const linkUrls = [...textHtml.matchAll(/href="([^"]+)"/g)].map((m) => decodeEntities(m[1]));
    const buttonUrls = [...b.matchAll(/<a[^>]*class="[^"]*tgme_widget_message_inline_button[^"]*"[^>]*href="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*class="[^"]*tgme_widget_message_inline_button/g)].map((m) =>
      decodeEntities(m[1] ?? m[2]),
    );
    out.push({
      id: Number(post[2]),
      date: time ? Date.parse(time[1]) : NaN,
      views: parseViews(b.match(/tgme_widget_message_views">([^<]+)</)?.[1]),
      parts: { text: htmlToText(textHtml), linkUrls, buttonUrls },
    });
  }
  return out.sort((a, b) => a.id - b.id);
}

/** True when an embed page says the post no longer exists; false when the post is there; null when unclear. */
export function parseEmbedGone(html: string): boolean | null {
  if (/tgme_widget_message_error[^>]*>\s*Post not found/i.test(html)) return true;
  if (/data-post="[^"]+\/\d+"/.test(html)) return false;
  return null;
}

const UA = 'Mozilla/5.0 (compatible; HypedCoinReader/1.0)';

async function get(url: string): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: ctrl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

export class WebPreviewReader {
  /** Latest posts of a public channel (oldest first); `before` pages back. */
  async page(channel: string, before?: number): Promise<PreviewPost[]> {
    const html = await get(`https://t.me/s/${encodeURIComponent(channel)}${before ? `?before=${before}` : ''}`);
    return parsePreview(html, channel);
  }

  /** Whether a post was deleted (null if the page could not tell). */
  async gone(channel: string, id: number): Promise<boolean | null> {
    return parseEmbedGone(await get(`https://t.me/${encodeURIComponent(channel)}/${id}?embed=1`));
  }
}
