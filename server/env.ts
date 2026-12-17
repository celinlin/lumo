import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const root = process.cwd();
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
fs.mkdirSync(path.join(dataDir, 'files'), { recursive: true });

function secret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  const f = path.join(dataDir, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

export const env = {
  port: Number(process.env.PORT || 8787),
  isProd: process.env.NODE_ENV === 'production',
  dataDir,
  filesDir: path.join(dataDir, 'files'),
  dbPath: process.env.DB_PATH || path.join(dataDir, 'lumo.db'),
  secret: secret(),
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:5173',
  /**
   * The product runs on real offers only. Demo mode (fictional offers + sandbox ATS + demo account) exists
   * solely for automated tests and must be switched on explicitly: DEMO_MODE=true. Never in production.
   */
  demoMode: process.env.DEMO_MODE === 'true' && process.env.NODE_ENV !== 'production',
  ai: {
    provider: process.env.AI_PROVIDER || (process.env.LUMO_ANTHROPIC_API_KEY ? 'anthropic' : 'local'),
    apiKey: process.env.LUMO_ANTHROPIC_API_KEY || '',
    model: process.env.AI_MODEL || 'claude-opus-5-5',
  },
  apply: {
    /**
     * Real submissions on employers' official application forms, always after the user's explicit authorization.
     * ON by default. APPLY_LIVE_SUBMISSIONS=false forces "rehearsal": forms are filled but never submitted.
     */
    liveSubmissions: process.env.APPLY_LIVE_SUBMISSIONS !== 'false',
    headless: process.env.APPLY_HEADLESS !== 'false',
    maxAttempts: Number(process.env.APPLY_MAX_ATTEMPTS || 3),
  },
  workerInline: process.env.WORKER_INLINE !== 'false',
  scoutIntervalMin: Number(process.env.SCOUT_INTERVAL_MIN || 180),
  oauth: {
    google: !!process.env.GOOGLE_CLIENT_ID,
    apple: !!process.env.APPLE_CLIENT_ID,
    /** LinkedIn « Sign In with LinkedIn using OpenID Connect »: both values are needed, the secret never leaves the server. */
    linkedin: !!(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
  },
};
