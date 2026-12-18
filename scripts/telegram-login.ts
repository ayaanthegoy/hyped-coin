/**
 * One-time Telegram login for the read-only reader. Two steps, because Telegram sends the
 * code to your Telegram app:
 *
 *   npm run telegram:login -- send +64221234567     → Telegram sends a login code to your app
 *   npm run telegram:login -- code 12345            → signs in, saves TELEGRAM_SESSION to .env
 *
 * If your account has a two-step verification password, put it in .env as
 * TELEGRAM_2FA_PASSWORD=... before the `code` step (it is removed from .env afterwards),
 * so it never appears in the terminal or chat.
 *
 * Add --server to make a SEPARATE session for the live listener on the server (saved as TELEGRAM_SESSION_SERVER),
 * so the laptop and the server never share one session (Telegram can end a session used from two places at once).
 *
 * The session string equals access to the account: it is written only to .env.
 * To revoke it: Telegram → Settings → Devices → end the "HypedCoin Reader" session.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const apiId = Number(process.env.TELEGRAM_API_ID);
const apiHash = process.env.TELEGRAM_API_HASH?.trim() ?? '';
if (!apiId || !apiHash) {
  console.error('Set TELEGRAM_API_ID and TELEGRAM_API_HASH in .env first (from my.telegram.org).');
  process.exit(1);
}

const PENDING = path.resolve('data/telegram/login-pending.json');
const ENV = path.resolve('.env');
const SERVER = process.argv.includes('--server');
const [step, arg] = process.argv.slice(2).filter((a) => a !== '--server');
const SESSION_KEY = SERVER ? 'TELEGRAM_SESSION_SERVER' : 'TELEGRAM_SESSION';

const client = (session = '') =>
  new TelegramClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 3,
    deviceModel: SERVER ? 'HypedCoin Listener (server)' : 'HypedCoin Reader',
    appVersion: '1.0',
    systemVersion: 'server',
  });

/** Replace or add KEY=value in .env (and optionally drop other keys). */
function setEnv(key: string, value: string | null, drop: string[] = []) {
  const lines = (fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : '').split(/\r?\n/).filter((l) => !l.startsWith(`${key}=`) && !drop.some((d) => l.startsWith(`${d}=`)));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (value !== null) lines.push(`${key}=${value}`);
  fs.writeFileSync(ENV, `${lines.join('\n')}\n`);
}

if (step === 'send') {
  const phone = (arg ?? '').replace(/[\s-]/g, '');
  if (!/^\+\d{8,15}$/.test(phone)) {
    console.error('Give the number in international format, e.g. +64221234567');
    process.exit(1);
  }
  const c = client();
  await c.connect();
  const { phoneCodeHash, isCodeViaApp } = await c.sendCode({ apiId, apiHash }, phone);
  fs.mkdirSync(path.dirname(PENDING), { recursive: true });
  fs.writeFileSync(PENDING, JSON.stringify({ phone, phoneCodeHash, session: c.session.save() as unknown as string, at: Date.now() }));
  await c.disconnect();
  console.log(`Code sent ${isCodeViaApp ? 'to your Telegram app (check the "Telegram" chat)' : 'by SMS'}.`);
  console.log(`Next: npm run telegram:login -- code <the code>${SERVER ? ' --server' : ''}`);
  process.exit(0);
}

if (step === 'code') {
  if (!fs.existsSync(PENDING)) {
    console.error('Run the "send" step first.');
    process.exit(1);
  }
  const pending = JSON.parse(fs.readFileSync(PENDING, 'utf8')) as { phone: string; phoneCodeHash: string; session: string };
  const code = (arg ?? '').replace(/\D/g, '');
  if (!code) {
    console.error('Give the code: npm run telegram:login -- code 12345');
    process.exit(1);
  }
  const c = client(pending.session);
  await c.connect();
  try {
    await c.invoke(new Api.auth.SignIn({ phoneNumber: pending.phone, phoneCodeHash: pending.phoneCodeHash, phoneCode: code }));
  } catch (err) {
    if ((err as { errorMessage?: string }).errorMessage !== 'SESSION_PASSWORD_NEEDED') throw err;
    const password = process.env.TELEGRAM_2FA_PASSWORD?.trim();
    if (!password) {
      console.error('Your account has a two-step verification password. Add TELEGRAM_2FA_PASSWORD=... to .env, then run this step again with a NEW code (send step first).');
      await c.disconnect();
      process.exit(2);
    }
    await c.signInWithPassword({ apiId, apiHash }, { password: async () => password, onError: async (e) => { throw e; } });
  }
  const me = (await c.getMe()) as Api.User;
  setEnv(SESSION_KEY, c.session.save() as unknown as string, ['TELEGRAM_2FA_PASSWORD']);
  fs.rmSync(PENDING, { force: true });
  await c.disconnect();
  console.log(`Signed in as ${me.firstName ?? ''}${me.username ? ` (@${me.username})` : ''}. ${SESSION_KEY} saved to .env${process.env.TELEGRAM_2FA_PASSWORD ? '; TELEGRAM_2FA_PASSWORD removed from .env' : ''}.`);
  process.exit(0);
}

console.error('Usage: npm run telegram:login -- send +64221234567   |   npm run telegram:login -- code 12345');
process.exit(1);
