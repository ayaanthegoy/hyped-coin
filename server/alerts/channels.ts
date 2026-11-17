/**
 * Alert delivery: Telegram (one bot for the whole service; each user links their
 * chat with a one-time code) and Discord (each user pastes a channel webhook).
 */
import { randomBytes } from 'node:crypto';
import { createLogger } from '../lib/logger.js';

const log = createLogger('alerts');

/** Only real Discord webhook URLs are accepted (the server POSTs to them). */
export const DISCORD_WEBHOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

export async function sendDiscord(webhook: string, text: string): Promise<void> {
  const res = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'HypedCoin Alerts', content: text.slice(0, 1_900), allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}`);
}

interface TgUpdate {
  update_id: number;
  message?: { chat: { id: number }; text?: string };
}

/**
 * Telegram bot: sends messages and long-polls for "/start <code>" to link a chat
 * to an account. "/stop" unlinks it.
 */
export class TelegramBot {
  private readonly api: string;
  private username: string | null = null;
  private offset = 0;
  private stopped = false;
  /** one-time link codes → user id */
  private readonly codes = new Map<string, { userId: string; expiresAt: number }>();

  constructor(
    token: string,
    private readonly onLink: (userId: string, chatId: string) => void,
    private readonly onUnlink: (chatId: string) => void,
  ) {
    this.api = `https://api.telegram.org/bot${token}`;
  }

  private async call<T>(method: string, body: unknown, timeoutMs = 15_000): Promise<T> {
    const res = await fetch(`${this.api}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) throw new Error(data.description ?? `Telegram ${res.status}`);
    return data.result as T;
  }

  async start(): Promise<void> {
    try {
      this.username = (await this.call<{ username: string }>('getMe', {})).username;
      log.info(`Telegram bot @${this.username} ready`);
    } catch (err) {
      log.error(`Telegram bot token rejected: ${(err as Error).message}`);
      return;
    }
    void this.poll();
  }

  stop(): void {
    this.stopped = true;
  }

  get ready(): boolean {
    return this.username !== null;
  }

  /** A t.me link that opens the bot with a one-time code for this user (valid 15 min). */
  linkFor(userId: string): string | null {
    if (!this.username) return null;
    const code = randomBytes(12).toString('hex');
    this.codes.set(code, { userId, expiresAt: Date.now() + 15 * 60_000 });
    return `https://t.me/${this.username}?start=${code}`;
  }

  async send(chatId: string, text: string): Promise<void> {
    await this.call('sendMessage', { chat_id: chatId, text: text.slice(0, 4_000), disable_web_page_preview: true });
  }

  private async poll(): Promise<void> {
    while (!this.stopped) {
      try {
        const updates = await this.call<TgUpdate[]>('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message'] }, 35_000);
        for (const u of updates) {
          this.offset = u.update_id + 1;
          await this.handle(u).catch((err) => log.warn(`telegram update: ${(err as Error).message}`));
        }
      } catch (err) {
        if (!this.stopped) {
          log.warn(`telegram polling: ${(err as Error).message}`);
          await new Promise((r) => setTimeout(r, 5_000));
        }
      }
    }
  }

  private async handle(u: TgUpdate): Promise<void> {
    const chatId = u.message ? String(u.message.chat.id) : null;
    const text = u.message?.text?.trim() ?? '';
    if (!chatId) return;
    const start = text.match(/^\/start(?:\s+(\w+))?/);
    if (start?.[1]) {
      const entry = this.codes.get(start[1]);
      this.codes.delete(start[1]);
      if (!entry || entry.expiresAt < Date.now()) {
        await this.send(chatId, 'That link has expired. Open 🔔 Alerts on the HypedCoin dashboard and press "Connect Telegram" again.');
        return;
      }
      this.onLink(entry.userId, chatId);
      await this.send(chatId, '✅ Connected! You will get HypedCoin alerts here for the coins on your ★ watchlist. Send /stop to turn them off.');
    } else if (text.startsWith('/stop')) {
      this.onUnlink(chatId);
      await this.send(chatId, 'Alerts turned off for this chat. Reconnect any time from 🔔 Alerts on the dashboard.');
    } else if (text.startsWith('/start')) {
      await this.send(chatId, 'Hi! To get alerts, open 🔔 Alerts on the HypedCoin dashboard and press "Connect Telegram".');
    }
  }
}
