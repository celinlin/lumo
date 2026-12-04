import { describe, it, expect, beforeAll } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { eligibilityRules, screenEligibility, workStatus } from '../server/engines/eligibility';

/** Right-to-work screen (quoted, never guessed) and company pacing (two sends per company per 24 h). */
describe('eligibility screen', () => {
  it('finds requirements and quotes the posting', () => {
    const r = eligibilityRules("Poste basé à Toulouse. La nationalité française est exigée pour ce poste. Une habilitation secret défense sera demandée.");
    expect(r.map((x) => x.kind).sort()).toEqual(['citizenship', 'clearance']);
    expect(r.find((x) => x.kind === 'citizenship')!.quote).toContain('nationalité française est exigée');
    expect(r.find((x) => x.kind === 'citizenship')!.region).toBe('FR');
  });

  it('a possibility is not a requirement', () => {
    expect(eligibilityRules('The work may involve export-controlled information under ITAR.')).toEqual([]);
    expect(eligibilityRules('Ce poste pourrait nécessiter une habilitation défense.')).toEqual([]);
  });

  it('reads the candidate answer', () => {
    expect(workStatus('Nationalité française')).toMatchObject({ known: true, authorized: true, needsSponsorship: false, citizen: ['FR', 'EU'] });
    expect(workStatus("Visa étudiant, j'aurai besoin d'un parrainage")).toMatchObject({ needsSponsorship: true, authorized: false });
    expect(workStatus('Oui')).toMatchObject({ known: true, authorized: false });
    expect(workStatus('')).toMatchObject({ known: false });
  });

  it('excludes only when the profile says so, otherwise asks to check', () => {
    const noSponsor = 'We are unable to provide visa sponsorship for this role.';
    expect(screenEligibility(noSponsor, 'Student visa, I will need sponsorship')[0].verdict).toBe('excluded');
    expect(screenEligibility(noSponsor, 'EU citizen (French passport)')[0].verdict).toBe('ok');
    expect(screenEligibility(noSponsor, '')[0].verdict).toBe('check');
    const us = 'Applicants must be a U.S. citizen to be considered.';
    expect(screenEligibility(us, 'Nationalité française')[0].verdict).toBe('excluded');
    expect(screenEligibility('Clearance required: active Secret clearance.', 'Nationalité française')[0].verdict).toBe('check');
  });
});

describe('matching uses the screen', () => {
  let m: typeof import('../server/engines/matching');
  beforeAll(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-elig-'));
    process.env.DATA_DIR = dir;
    process.env.DB_PATH = path.join(dir, 't.db');
    m = await import('../server/engines/matching');
  });
  const prefs: any = { contracts: [], locations: [], remote: 'any', excludedCompanies: [], mandatory: [], salaryMin: 0, roles: [], sectors: [] };
  const passport = (workAuthorization: string): any => ({
    profile: { workAuthorization, headline: '', summary: '', firstName: 'A', lastName: 'B' },
    experiences: [], education: [], skills: [], languages: [], items: [],
  });
  const job: any = { id: 'j', title: 'Data analyst', company: { id: 'c', name: 'Acme' }, location: 'Paris', descriptionText: 'Analyse de données. Nous ne pouvons pas sponsoriser de visa.', lastCheckedAt: '', status: 'active', applyUrl: '', atsType: '', sources: [], isDemo: false, skills: [] };

  it('blocks a stated mismatch with the quote', () => {
    const h = m.hardCheck(job, passport("Visa étudiant, besoin d'un parrainage"), prefs);
    expect(h.ok).toBe(false);
    expect(h.blockers[0].key).toBe('eligibility');
    expect(h.blockers[0].text).toContain('Nous ne pouvons pas sponsoriser');
  });

  it('never blocks on an unknown status', () => {
    expect(m.hardCheck(job, passport(''), prefs).ok).toBe(true);
    expect(m.hardCheck(job, passport('Nationalité française'), prefs).ok).toBe(true);
  });
});

describe('company pacing', () => {
  it('allows two sends per company per 24 h, then plans the next ones', async () => {
    const { nextSlot } = await import('../server/agents/applications');
    const now = Date.parse('2026-12-04T10:00:00Z');
    const H = 36e5;
    expect(nextSlot([], now)).toBeNull();
    expect(nextSlot([now - H], now)).toBeNull();
    expect(nextSlot([now - H, now - 2 * H], now)!.getTime()).toBe(now - 2 * H + 24 * H);
    // a third and fourth go the next day, a fifth the day after
    const planned = [now, now, now + 24 * H, now + 24 * H];
    expect(nextSlot(planned.slice(0, 2), now)!.getTime()).toBe(now + 24 * H);
    expect(nextSlot(planned, now)!.getTime()).toBe(now + 48 * H);
  });
});
