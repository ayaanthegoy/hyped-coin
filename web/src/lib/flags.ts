/**
 * Build-time switches. SHOW_BETA_TABS=true at build time shows Hype Feed, Upcoming Launches and Token Sales;
 * by default only Pump.fun is shown. (Vite exposes SHOW_BETA_TABS via envPrefix in vite.config.ts.)
 */
import type { ScanMode } from '../../../shared/types';

export const BETA_MODES: readonly ScanMode[] = ['hype', 'x-launches', 'token-sales'];

export function betaTabsOn(raw: string | boolean | undefined): boolean {
  return raw === true || (typeof raw === 'string' && raw.trim().toLowerCase() === 'true');
}

export const SHOW_BETA_TABS = betaTabsOn((import.meta.env?.SHOW_BETA_TABS as string | undefined) ?? undefined);

/** The tabs to show, in their usual order. */
export function visibleModes(all: readonly ScanMode[], showBeta: boolean = SHOW_BETA_TABS): ScanMode[] {
  return all.filter((m) => showBeta || !BETA_MODES.includes(m));
}

/**
 * Theme switching. Off for now: the redesign ships dark only (the light tokens stay in index.css for later).
 * index.html's pre-paint script must match: it sets dark too.
 */
export const THEME_SWITCH = false;
