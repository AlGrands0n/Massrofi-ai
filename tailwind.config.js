/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          base: 'rgb(var(--c-base) / <alpha-value>)',
          card: 'rgb(var(--c-card) / <alpha-value>)',
          raised: 'rgb(var(--c-raised) / <alpha-value>)',
          border: 'rgb(var(--c-border) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)',
          muted: 'rgb(var(--c-ink-muted) / <alpha-value>)',
        },
        gain: 'rgb(var(--c-gain) / <alpha-value>)',
        loss: 'rgb(var(--c-loss) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        info: 'rgb(var(--c-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Tajawal', 'Cairo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
