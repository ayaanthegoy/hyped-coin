/** @type {import('tailwindcss').Config} */
// Neutral dark greys with ONE accent (blue). `lime` / `indigo` / `blue` / `sky` all map to that accent so older
// classes follow the theme; green and red are kept for price change and safety state only.
export default {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          950: '#0b0c0f',
          900: '#111317',
          850: '#15171c',
          800: '#1a1d23',
          700: '#262a31',
          600: '#333842',
          400: '#8b909a',
          300: '#b4b9c2',
          100: '#e9ebee',
        },
        slate: {
          50: '#f5f6f7', 100: '#e9ebee', 200: '#d3d6db', 300: '#b4b9c2', 400: '#8b909a', 500: '#6b707a',
          600: '#4b505a', 700: '#30343c', 800: '#1d2026', 900: '#14161a', 950: '#0b0c0f',
        },
        // primary interactive accents → signal cyan
        blue: {
          50: '#eef4ff', 100: '#dbe6fe', 200: '#bfd3fe', 300: '#93b4fd', 400: '#6b95f8', 500: '#4c7cf0', 600: '#3b63d4', 700: '#3250aa', 800: '#2d4485', 900: '#283b6a', 950: '#192440',
        },
        sky: {
          50: '#eef4ff', 100: '#dbe6fe', 200: '#bfd3fe', 300: '#93b4fd', 400: '#6b95f8', 500: '#4c7cf0', 600: '#3b63d4', 700: '#3250aa', 800: '#2d4485', 900: '#283b6a', 950: '#192440',
        },
        // secondary accent → hype lime
        indigo: {
          50: '#eef4ff', 100: '#dbe6fe', 200: '#bfd3fe', 300: '#93b4fd', 400: '#6b95f8', 500: '#4c7cf0', 600: '#3b63d4', 700: '#3250aa', 800: '#2d4485', 900: '#283b6a', 950: '#192440',
        },
        lime: {
          50: '#eef4ff', 100: '#dbe6fe', 200: '#bfd3fe', 300: '#93b4fd', 400: '#6b95f8', 500: '#4c7cf0', 600: '#3b63d4', 700: '#3250aa', 800: '#2d4485', 900: '#283b6a', 950: '#192440',
        },
        emerald: {
          50: '#ecfdf3', 100: '#d1fadf', 200: '#a6f4c5', 300: '#6ce9a6', 400: '#32d583', 500: '#12b76a',
          600: '#039855', 700: '#027a48', 800: '#05603a', 900: '#054f31', 950: '#053321',
        },
        fuchsia: {
          300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed',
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
