/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Brand (charte graphique v0.1): four colours only.
        vermillon: v('vermillon'),
        noir: v('noir'),
        'blanc-casse': v('blanc-casse'),
        blanc: v('blanc'),
        grey: { 50: v('blanc-casse'), 100: v('grey-100'), 200: v('grey-200'), 300: v('grey-300'), 400: v('grey-400'), 500: v('grey-500'), 600: v('grey-600'), 700: v('grey-700'), 800: v('grey-800'), 900: v('noir') },
        // Semantic roles (switch with the theme).
        bg: v('bg'),
        surface: v('surface'),
        raised: v('raised'),
        ink: v('ink'),
        muted: v('muted'),
        subtle: v('subtle'),
        disabled: v('disabled'), // used by disabled:text-disabled on buttons; missing before, so a disabled noir button kept its cream label on grey 100 (1.11:1)
        line: v('line'),
        'line-strong': v('line-strong'),
        accent: v('accent'),
        'accent-ink': v('accent-text'),
        'accent-text': v('accent-text'),
        'on-accent': v('on-accent'),
        'accent-tint': v('accent-tint'),
        'accent-edge': v('accent-edge'),
        success: v('success'),
        danger: v('danger'),
        warning: v('warning'),
        info: v('info'),
        // Legacy names, mapped onto the new palette in src/styles.css. Do not use in new code.
        oat: v('bg'),
        espresso: v('ink'),
        paprika: v('paprika'),
        cherry: v('cherry'),
        'on-cherry': v('on-cherry'),
        butter: v('butter'),
        'butter-ink': v('butter-text'),
        pistachio: v('pistachio'),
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
        // One family (charter § 4): Neue Montreal if a licence is bought, otherwise Inter (SIL OFL), self-hosted from
        // @fontsource-variable/inter (opsz axis: Inter Display is used automatically from 32 px). No serif, no mono.
        display: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        wordmark: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Only 400, 500 and 600 exist in the system (charter § 4: no fake bold). Heavier utilities fall back to 600.
      fontWeight: { thin: '400', extralight: '400', light: '400', normal: '400', medium: '500', semibold: '600', bold: '600', extrabold: '600', black: '600' },
      // Fine-grained opacities used for hairlines and paper tints (border-ink/12, bg-ink/8…).
      opacity: { 3: '0.03', 6: '0.06', 7: '0.07', 8: '0.08', 12: '0.12', 14: '0.14', 16: '0.16', 18: '0.18', 22: '0.22', 35: '0.35', 45: '0.45', 55: '0.55', 65: '0.65', 85: '0.85' },
      // Radii (charter § 5): 0 editorial · 4 fields and controls · 12 offer cards · full only for point-shaped elements.
      borderRadius: { sm: '4px', DEFAULT: '4px', md: '4px', lg: '4px', xl: '12px', '2xl': '12px', '3xl': '12px', xl2: '12px', xl3: '12px', field: '4px', card: '12px' },
      // No diffuse shadow (charter § 5): depth comes from a 1 px rule. Legacy names now draw a rule.
      boxShadow: {
        card: '0 0 0 1px rgb(var(--line))',
        lift: '0 0 0 1px rgb(var(--line))',
        stamp: '0 0 0 1px rgb(var(--ink))',
        sm: '0 0 0 1px rgb(var(--line))',
        DEFAULT: '0 0 0 1px rgb(var(--line))',
        md: '0 0 0 1px rgb(var(--line))',
        lg: '0 0 0 1px rgb(var(--line))',
        xl: '0 0 0 1px rgb(var(--line))',
        '2xl': '0 0 0 1px rgb(var(--line))',
      },
      transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)', 'in-out-soft': 'cubic-bezier(.6,0,.3,1)' },
      transitionDuration: { 120: '120ms', 180: '180ms', 280: '280ms', 420: '420ms' },
    },
  },
  plugins: [],
};
