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
        // Brand names (prefer these in new code; legacy names above are aliases of the same palette)
        accent: v('iris'),
        'accent-ink': v('iris-ink'),
        'on-accent': v('on-accent'),
        plum: v('plum'),
        'on-plum': v('on-plum'),
        butter: v('lime'),
        'butter-ink': v('lime-ink'),
        olive: v('olive'),
        'olive-ink': v('forest'),
        clay: v('coral'),
        'clay-ink': v('coral-ink'),
        'clay-tint': v('lavender'),
        'accent-tint': v('lavender'),
        ochre: v('ochre'),
        sky: v('sky'),
        cream: v('bg'),
      },
      fontFamily: {
        // Bricolage Grotesque: warm, slightly quirky grotesque for headlines (the brand voice).
        // Bagel Fat One: the soft, chunky lettering of the wordmark and a few big brand words. Never for UI text.
        wordmark: ['"Bagel Fat One"', '"Bricolage Grotesque"', 'ui-sans-serif', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Fraunces italic: the magazine accent, used sparingly for one word per headline.
        serif: ['Fraunces', 'ui-serif', 'Georgia', 'serif'],
      },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      boxShadow: {
        // Printed-paper shadows: a crisp offset edge rather than a generic blur.
        card: '0 1px 0 rgb(var(--ink) / 0.06), 0 10px 28px -16px rgb(var(--ink) / 0.22)',
        lift: '0 28px 60px -28px rgb(var(--ink) / 0.4)',
        stamp: '3px 3px 0 0 rgb(var(--ink))',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
};
