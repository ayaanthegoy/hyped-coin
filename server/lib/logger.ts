/** Tiny leveled logger with timestamps and a component tag. */
type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = LEVELS[(process.env.LOG_LEVEL as Level) ?? 'info'] ?? LEVELS.info;

export function createLogger(tag: string) {
  const log = (level: Level, msg: string, extra?: unknown) => {
    if (LEVELS[level] < minLevel) return;
    const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${tag}] ${msg}`;
    const out = level === 'error' || level === 'warn' ? console.error : console.log;
    extra === undefined ? out(line) : out(line, extra);
  };
  return {
    debug: (m: string, e?: unknown) => log('debug', m, e),
    info: (m: string, e?: unknown) => log('info', m, e),
    warn: (m: string, e?: unknown) => log('warn', m, e),
    error: (m: string, e?: unknown) => log('error', m, e),
  };
}
