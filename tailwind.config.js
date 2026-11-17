/** @type {import('tailwindcss').Config} */
// Colours match the HypedCoin website: near-black ink, hype lime, signal cyan, pump magenta.
// `slate` / `blue` / `indigo` / `sky` / `emerald` are re-tinted so existing classes pick up the theme.
export default {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        display: ['Unbounded', 'Inter', 'ui-sans-serif', 'sans-serif'],
      },
      colors: {
        ink: {
          950: '#05060a',
          900: '#0b0e16',
          850: '#0f1320',
          800: '#141927',
          700: '#222a3a',
          600: '#2f3849',
          400: '#7d8699',
          300: '#a6afbf',
          100: '#eef2f8',
        },
        slate: {
          50: '#f4f6fa', 100: '#eef2f8', 200: '#d5dbe6', 300: '#b4bccb', 400: '#8b93a7', 500: '#646c80',
          600: '#454c5e', 700: '#2a3142', 800: '#171c2a', 900: '#0d1019', 950: '#070910',
        },
        // primary interactive accents → signal cyan
        blue: {
          50: '#ecfeff', 100: '#cffafe', 200: '#a5f6fd', 300: '#7cf4ff', 400: '#3df0ff', 500: '#16d6e8',
          600: '#0eaec2', 700: '#0e8a9b', 800: '#12707d', 900: '#145c67', 950: '#063a42',
        },
        sky: {
          50: '#ecfeff', 100: '#cffafe', 200: '#a5f6fd', 300: '#7cf4ff', 400: '#3df0ff', 500: '#16d6e8',
          600: '#0eaec2', 700: '#0e8a9b', 800: '#12707d', 900: '#145c67', 950: '#063a42',
        },
        // secondary accent → hype lime
        indigo: {
          50: '#f8ffe6', 100: '#efffc4', 200: '#e2ff94', 300: '#d6ff6b', 400: '#c6ff3d', 500: '#a8e61f',
          600: '#86c013', 700: '#66930f', 800: '#4f7210', 900: '#425f12', 950: '#223505',
        },
        lime: {
          50: '#f8ffe6', 100: '#efffc4', 200: '#e2ff94', 300: '#d6ff6b', 400: '#c6ff3d', 500: '#a8e61f',
          600: '#86c013', 700: '#66930f', 800: '#4f7210', 900: '#425f12', 950: '#223505',
        },
        emerald: {
          50: '#eafff2', 100: '#cffde1', 200: '#bdfbd3', 300: '#8cf8b4', 400: '#5cf596', 500: '#2ee06f',
          600: '#1fb859', 700: '#188f46', 800: '#17713a', 900: '#145d32', 950: '#04341a',
        },
        fuchsia: {
          300: '#ff8be3', 400: '#ff5fd6', 500: '#ff3dcb', 600: '#d81ea7',
        },
      },
      keyframes: {
        'pulse-dot': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(.985)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'pulse-dot': 'pulse-dot 1.6s ease-in-out infinite',
        'fade-in': 'fade-in 520ms cubic-bezier(.16,1,.3,1) both',
      },
    },
  },
  plugins: [],
};
