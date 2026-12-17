/**
 * Brand constants — change them here and they change everywhere (UI, emails, PDFs, manifest via build script).
 * « Lumo » is validated internally; its legal availability is NOT yet checked (docs/brand/decision-log.md D-001).
 * Do not hardcode the name anywhere else.
 */
export const BRAND = {
  name: 'Lumo',
  agentName: 'Lumo',
  /** Validated signature (docs/brand/decision-log.md D-002). */
  tagline: { en: 'Your future. Your way.', fr: 'Ton avenir. À ta façon.' },
  baseline: 'DISCOVER. CONNECT. GROW.',
  /** Mascot direction, pending validation: 'evolution' (matured octopus) or 'point' (head = the logo point). */
  mascot: 'evolution' as 'evolution' | 'point',
  supportEmail: 'support@example.com',
} as const;
