import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChoice, resolveTheme, storedValue } from '../web/src/lib/theme.js';
import { betaTabsOn, visibleModes } from '../web/src/lib/flags.js';
import { moveIndex, trapIndex } from '../web/src/ui/keys.js';
import { readFileSync } from 'node:fs';

test('theme: saved value, system default and what gets stored', () => {
  assert.equal(parseChoice(null), 'system');
  assert.equal(parseChoice('light'), 'light');
  assert.equal(parseChoice('neon'), 'system');
  assert.equal(resolveTheme('system', true), 'light');
  assert.equal(resolveTheme('system', false), 'dark');
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(storedValue('system'), null, 'system is stored as nothing so later system changes are followed');
  assert.equal(storedValue('light'), 'light');
  // The pre-paint script in index.html must use the same key and rule.
  const html = readFileSync('web/index.html', 'utf8');
  assert.match(html, /localStorage\.getItem\('hc-theme'\)/);
  assert.match(html, /prefers-color-scheme: light/);
});

test('SHOW_BETA_TABS: off by default hides Hype Feed, Upcoming Launches and Token Sales', () => {
  const all = ['hype', 'x-launches', 'pumpfun', 'token-sales'] as const;
  assert.equal(betaTabsOn(undefined), false);
  assert.equal(betaTabsOn('false'), false);
  assert.equal(betaTabsOn(' TRUE '), true);
  assert.deepEqual(visibleModes(all, false), ['pumpfun']);
  assert.deepEqual(visibleModes(all, true), [...all]);
});

test('menu and tab keys: arrows wrap, Home/End jump, other keys ignored', () => {
  assert.equal(moveIndex('ArrowDown', 2, 3), 0);
  assert.equal(moveIndex('ArrowUp', 0, 3), 2);
  assert.equal(moveIndex('Home', 2, 3), 0);
  assert.equal(moveIndex('End', 0, 3), 2);
  assert.equal(moveIndex('ArrowRight', 0, 3), null, 'vertical menus ignore left/right');
  assert.equal(moveIndex('ArrowRight', 1, 3, 'horizontal'), 2);
  assert.equal(moveIndex('a', 0, 3), null);
  assert.equal(moveIndex('ArrowDown', 0, 0), null);
});

test('focus trap: Tab wraps last to first, Shift+Tab first to last, no focusables keeps focus on the dialog', () => {
  assert.equal(trapIndex(4, 5, false), 0);
  assert.equal(trapIndex(0, 5, true), 4);
  assert.equal(trapIndex(2, 5, false), null, 'middle: the browser moves focus normally');
  assert.equal(trapIndex(-1, 5, false), 0, 'focus on the container: first element');
  assert.equal(trapIndex(-1, 5, true), 4);
  assert.equal(trapIndex(-1, 0, false), -1);
});

test('foundations: no Google Fonts, no effect code, axe-core is a dev dependency only', () => {
  const html = readFileSync('web/index.html', 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/);
  const css = readFileSync('web/src/index.css', 'utf8');
  assert.doesNotMatch(css, /hc-glow|hc-sweep|hc-reticle|hc-grain|radial-gradient/);
  // The only gradient is the approved radar sweep (Sonar design), and it stops with reduced motion.
  assert.equal((css.match(/conic-gradient/g) ?? []).length, 1);
  assert.match(css, /\.sonar-sweep \{\s*background: conic-gradient/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.sonar-sweep, \.sonar-ping, \.sonar-tape/);
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.ok(pkg.devDependencies['axe-core'], 'axe-core in devDependencies');
  assert.equal(pkg.dependencies['axe-core'], undefined, 'axe-core not a runtime dependency');
});
