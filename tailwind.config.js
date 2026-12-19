/** @type {import('tailwindcss').Config} */
// Every colour reads a design token (CSS variable in web/src/index.css), so both themes work everywhere.
// Semantic names are for new code: bg-surface, text-fg, text-muted, text-subtle, border-line-strong, bg-danger-soft …
// The older palette names (ink, slate, blue/sky/indigo/lime, emerald/green, rose/red, amber/yellow) are mapped onto
// the same tokens so screens not yet rebuilt follow the theme; they are removed from in-scope files in Checkpoint 3.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const ramp = (light, mid, dark) => ({
  50: v(light), 100: v(light), 200: v(light), 300: v(light), 400: v(light),
  500: v(mid), 600: v(mid), 700: v(mid), 800: v(dark), 900: v(dark), 950: v(dark),
});
const accent = ramp('accent-fg', 'accent', 'accent-soft');

export default {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
        display: ['var(--font-sans)'],
      },
      fontSize: {
        // Type scale: 12 / 14 / 16 / 20 / 24.
        xs: ['12px', '16px'],
        sm: ['14px', '20px'],
        base: ['16px', '24px'],
        lg: ['20px', '28px'],
        xl: ['24px', '32px'],
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
      },
      boxShadow: {
        float: 'var(--shadow-float)',
      },
      zIndex: {
        sticky: 'var(--z-sticky)',
        drawer: 'var(--z-drawer)',
        menu: 'var(--z-menu)',
        dialog: 'var(--z-dialog)',
        toast: 'var(--z-toast)',
        skip: 'var(--z-skip)',
      },
      colors: {
        bg: v('bg'),
        surface: { DEFAULT: v('surface'), 2: v('surface-2'), 3: v('surface-3') },
        fg: v('fg'),
        muted: v('muted'),
        subtle: v('subtle'),
        accent: { DEFAULT: v('accent'), fg: v('accent-fg'), soft: v('accent-soft'), on: v('on-accent') },
        danger: { DEFAULT: v('danger'), soft: v('danger-soft'), line: v('danger-line'), dim: v('danger-dim') },
        warning: { DEFAULT: v('warning'), soft: v('warning-soft'), line: v('warn-line'), dim: v('warn-dim') },
        success: { DEFAULT: v('success'), soft: v('success-soft') },
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        focus: v('focus'),
        radar: { DEFAULT: v('radar'), ring: v('ring') },
        blip: { signal: v('blip-signal'), danger: v('blip-danger'), warn: v('blip-warn'), neutral: v('blip-neutral') },
        // Legacy names → tokens.
        ink: {
          950: v('bg'), 900: v('surface'), 850: v('surface'), 800: v('surface-2'), 700: v('surface-3'),
          600: v('line-strong'), 400: v('subtle'), 300: v('muted'), 100: v('fg'),
        },
        slate: {
          50: v('fg'), 100: v('fg'), 200: v('muted'), 300: v('muted'), 400: v('subtle'), 500: v('subtle'),
          600: v('line-strong'), 700: v('surface-3'), 800: v('surface-2'), 900: v('surface'), 950: v('bg'),
        },
        blue: accent,
        sky: accent,
        indigo: accent,
        lime: accent,
        emerald: ramp('success', 'success', 'success-soft'),
        green: ramp('success', 'success', 'success-soft'),
        rose: ramp('danger', 'danger', 'danger-soft'),
        red: ramp('danger', 'danger', 'danger-soft'),
        amber: ramp('warning', 'warning', 'warning-soft'),
        yellow: ramp('warning', 'warning', 'warning-soft'),
        orange: ramp('warning', 'warning', 'warning-soft'),
        fuchsia: accent,
        violet: accent,
        purple: accent,
      },
      animation: {
        // No decorative motion: pulsing and pinging dots are static. (spin stays for an in-progress action and
        // stops under prefers-reduced-motion.)
        ping: 'none',
        pulse: 'none',
      },
    },
  },
  plugins: [],
};
