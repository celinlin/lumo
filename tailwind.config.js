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
        // « Warm Intelligence » semantic names — prefer these in new code (docs/BRAND.md).
        oat: v('bg'),
        espresso: v('ink'),
        paprika: v('paprika'),
        accent: v('accent'),
        'accent-ink': v('accent-text'),
        'accent-text': v('accent-text'),
        'on-accent': v('on-accent'),
        'accent-tint': v('accent-tint'),
        'accent-edge': v('accent-edge'),
        cherry: v('cherry'),
        'on-cherry': v('on-cherry'),
        butter: v('butter'),
        'butter-ink': v('butter-text'),
        pistachio: v('pistachio'),
        success: v('success'),
        danger: v('danger'),
        // Legacy aliases (same palette): iris = accent, plum = cherry, lime = butter, sky/olive = pistachio, forest = success.
        iris: v('iris'),
        'iris-ink': v('iris-ink'),
        lavender: v('lavender'),
        lime: v('lime'),
        'lime-ink': v('lime-ink'),
        forest: v('forest'),
        coral: v('coral'),
        'coral-ink': v('coral-ink'),
        plum: v('plum'),
        'on-plum': v('on-plum'),
        olive: v('olive'),
        'olive-ink': v('forest'),
        clay: v('coral'),
        'clay-ink': v('coral-ink'),
        'clay-tint': v('lavender'),
        ochre: v('ochre'),
        sky: v('sky'),
        cream: v('bg'),
      },
      fontFamily: {
        // Antonio: condensed display face, often uppercase with tight leading for big titles. Also the wordmark.
        display: ['Antonio', '"Arial Narrow"', 'ui-sans-serif', 'sans-serif'],
        wordmark: ['Antonio', '"Arial Narrow"', 'ui-sans-serif', 'sans-serif'],
        // Jost: body and UI.
        sans: ['Jost', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Jost', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // JetBrains Mono: labels, kickers, numbers (uppercase, tracked).
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      // Fine-grained opacities used for hairlines and paper tints (border-ink/12, bg-ink/8…).
      opacity: { 3: '0.03', 6: '0.06', 7: '0.07', 8: '0.08', 12: '0.12', 14: '0.14', 16: '0.16', 18: '0.18', 22: '0.22', 35: '0.35', 45: '0.45', 55: '0.55', 65: '0.65', 85: '0.85' },
      borderRadius: { xl2: '1.25rem', xl3: '1.75rem' },
      boxShadow: {
        // Printed-paper shadows: a crisp offset edge rather than a generic blur.
        // No heavy blur shadows: a hairline edge, and a soft lift only for floating layers (sheets, menus).
        card: '0 1px 0 rgb(var(--ink) / 0.06)',
        lift: '0 18px 40px -24px rgb(var(--ink) / 0.28)',
        stamp: '3px 3px 0 0 rgb(var(--ink))',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)', 'in-out-soft': 'cubic-bezier(.6,0,.3,1)' },
      transitionDuration: { 120: '120ms', 180: '180ms', 280: '280ms', 420: '420ms' },
    },
  },
  plugins: [],
};
