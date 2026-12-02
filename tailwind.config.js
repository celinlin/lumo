/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        raised: v('raised'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        iris: v('iris'),
        'iris-ink': v('iris-ink'),
        lavender: v('lavender'),
        lime: v('lime'),
        'lime-ink': v('lime-ink'),
        forest: v('forest'),
        coral: v('coral'),
        'coral-ink': v('coral-ink'),
      },
      fontFamily: {
        display: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'ui-serif', 'Georgia', 'serif'],
      },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      boxShadow: {
        card: '0 1px 0 rgb(var(--ink) / 0.04), 0 12px 32px -12px rgb(var(--ink) / 0.18)',
        lift: '0 24px 60px -24px rgb(var(--ink) / 0.35)',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
};
