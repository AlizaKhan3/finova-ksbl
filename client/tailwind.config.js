/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1a2e24',
        forest: '#1b4332',
        moss: '#2d6a4f',
        gold: '#a67c2d',
        cream: '#f3efe6',
        paper: '#fbf8f1',
        sand: '#e4dccb',
        clay: '#8c3a32',
      },
      fontFamily: {
        sans: ['Outfit', 'ui-sans-serif', 'system-ui'],
        display: ['Fraunces', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
