/** @type {import('tailwindcss').Config} */
// FINOVA design tokens.
// Clean off-white canvas, deep navy ink, one signature yellow, semantic green/red.
// Legacy names (forest, moss, gold, cream, paper, sand, clay) are remapped so
// older screens inherit the new system without per-file rewrites.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#12161f', soft: '#2a3140', muted: '#5b6474', faint: '#8a93a3' },
        sun: { DEFAULT: '#f5c518', deep: '#e0a800', soft: '#fff6cc', ink: '#7a5a00' },
        canvas: '#fafaf9',
        line: { DEFAULT: '#ebebe8', strong: '#dcdcd7' },
        good: { DEFAULT: '#12a150', soft: '#e7f7ee', ink: '#0b5e30' },
        bad: { DEFAULT: '#dc2626', soft: '#fdecec', ink: '#8f1919' },
        warn: { DEFAULT: '#d97706', soft: '#fff4e0', ink: '#8a4b00' },
        // legacy aliases
        forest: '#12161f',
        moss: '#12a150',
        gold: '#b7860b',
        cream: '#fafaf9',
        paper: '#ffffff',
        sand: '#ebebe8',
        clay: '#dc2626',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'ui-sans-serif', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(18,22,31,0.04), 0 8px 24px -16px rgba(18,22,31,0.18)',
        lift: '0 2px 4px rgba(18,22,31,0.04), 0 24px 48px -24px rgba(18,22,31,0.28)',
        btn: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 2px rgba(18,22,31,0.2)',
        sun: '0 10px 24px -12px rgba(224,168,0,0.65)',
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        rise: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
      },
      animation: {
        rise: 'rise .45s cubic-bezier(.2,.7,.2,1) both',
        marquee: 'marquee 40s linear infinite',
      },
    },
  },
  plugins: [],
};
