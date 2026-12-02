import { Hono } from 'hono';
import { requireAuth, type AuthEnv } from '../auth';
import { progress, recap, recapHistory, isoWeek } from '../engines/gamification';

export const progressRoutes = new Hono<AuthEnv>();
progressRoutes.use('/api/progress', requireAuth);
progressRoutes.use('/api/recap', requireAuth);
progressRoutes.use('/api/recap/*', requireAuth);

progressRoutes.get('/api/progress', (c) => c.json(progress(c.get('user').id)));

progressRoutes.get('/api/recap', (c) => {
  const week = c.req.query('week') || isoWeek();
  if (!/^\d{4}-W\d{2}$/.test(week)) return c.json({ error: 'invalid' }, 400);
  return c.json({ ...recap(c.get('user').id, week), current: isoWeek() });
});

progressRoutes.get('/api/recap/history', (c) => c.json({ weeks: recapHistory(c.get('user').id, 8) }));
