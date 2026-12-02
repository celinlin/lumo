/** Standalone worker process (WORKER_INLINE=false on the API) — runs agent tasks independently of the UI. */
import './db';
import './agents/applications';
import './agents/apply/runner';
import './agents/scout';
import { startWorker } from './agents/queue';
startWorker();
console.log('[lumo] worker started');
