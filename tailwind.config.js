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
        // Terminal type scale (brief section 2): 13 px base; 11-11.5 meta; 10.5 uppercase labels; 13.5 names and
        // market caps; 15 card signal numbers; 44 the pop-up signal number. Larger steps only for page titles.
        label: ['10.5px', '14px'],
        '2xs': ['11px', '15px'],
        xs: ['11.5px', '16px'],
        sm: ['13px', '18px'],
        name: ['13.5px', '18px'],
        base: ['13.5px', '20px'],
        sig: ['15px', '18px'],
        lg: ['16px', '22px'],
        xl: ['20px', '26px'],
        '2xl': ['24px', '30px'],
        '3xl': ['28px', '34px'],
        '4xl': ['32px', '38px'],
        '5xl': ['44px', '44px'],
        signal: ['44px', '44px'],
      },
      // Flat: 3 px for cards, inputs and buttons, 2 px for tags and chips, nothing bigger. (Circles stay round.)
      borderRadius: {
        none: '0',
        chip: 'var(--radius-chip)',
        sm: 'var(--radius-chip)',
        DEFAULT: 'var(--radius)',
        md: 'var(--radius)',
        lg: 'var(--radius)',
        xl: 'var(--radius)',
        '2xl': 'var(--radius)',
        '3xl': 'var(--radius)',
        full: '9999px',
      },
      // No shadows or glows anywhere: depth comes from the surface levels and 1 px lines.
      boxShadow: {
        sm: 'none', DEFAULT: 'none', md: 'none', lg: 'none', xl: 'none', '2xl': 'none', inner: 'none',
        float: 'var(--shadow-float)',
      },
      backdropBlur: { none: '0', sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0' },
      zIndex: {
        sticky: 'var(--z-sticky)',
        drawer: 'var(--z-drawer)',
        menu: 'var(--z-menu)',
        dialog: 'var(--z-dialog)',
        toast: 'var(--z-toast)',
        skip: 'var(--z-skip)',
      },
      colors: {
        bg: { DEFAULT: v('bg'), 2: v('bg-2') },
        surface: { DEFAULT: v('surface'), 2: v('surface-2'), 3: v('surface-3') },
        raised: v('surface-3'),
        fg: { DEFAULT: v('fg'), 2: v('fg-2') },
        faint: v('subtle'),
        up: v('up'),
        down: v('down'),
        muted: v('muted'),
        subtle: v('subtle'),
        accent: { DEFAULT: v('accent'), fg: v('accent-fg'), soft: v('accent-soft'), on: v('on-accent') },
        danger: { DEFAULT: v('danger'), soft: v('danger-soft'), line: v('danger-line'), dim: v('danger-dim') },
        warning: { DEFAULT: v('warning'), soft: v('warning-soft'), line: v('warn-line'), dim: v('warn-dim') },
        info: v('info'),
        success: { DEFAULT: v('success'), soft: v('success-soft') },
        line: { DEFAULT: v('line'), strong: v('line-strong'), input: v('line-input') },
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
        emerald: ramp('up', 'up', 'success-soft'),
        green: ramp('up', 'up', 'success-soft'),
        rose: ramp('down', 'down', 'danger-soft'),
        red: ramp('down', 'down', 'danger-soft'),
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
