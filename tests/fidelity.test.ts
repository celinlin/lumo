import { describe, it, expect, beforeAll } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-fid-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 't.db');
process.env.DEMO_MODE = 'false';

let q: any;
let cv: any;
beforeAll(async () => {
  q = await import('../server/engines/quality');
  cv = await import('../shared/cv');
});

const ach = [
  'Participé à la refonte du site e-commerce avec une équipe de 8 personnes',
  'Suivi des KPI hebdomadaires en SQL pour le comité de direction',
  'Helped build the onboarding flow of the mobile app',
  'Rédaction des spécifications fonctionnelles avec les équipes produit',
];
const passport = (achievements = ach) => ({
  profile: { firstName: 'Ada', lastName: 'L', email: 'a@x.io', phone: '0600', headline: 'Chef de projet', summary: '', city: 'Paris', country: 'France', links: [], mobility: '', availability: '', workAuthorization: 'Oui', goal: null, onboardingStep: 7, onboardingDone: true, agentPaused: false },
  experiences: [{ id: 'e1', title: 'Chef de projet', company: 'Acme', start: '2021-01', end: '', current: true, achievements, skills: [] }],
  education: [], skills: [{ id: 's', name: 'SQL', category: 'hard' }], languages: [], items: [], completeness: { score: 90, missing: [] },
});
const change = (value: string[], prev = ach) => ({ id: 'c', kind: 'rephrased', section: 's', path: 'exp.e1.bullets', value, prev, reason: '', status: 'pending' });

describe('bullet source tracing', () => {
  it('classifies unchanged, reworded, merged and no_source', () => {
    expect(q.traceBullet(ach[1], ach).verdict).toBe('unchanged');
    expect(q.traceBullet('Suivi en SQL des KPI hebdomadaires présentés au comité de direction', ach).verdict).toBe('reworded');
    expect(q.traceBullet('Refonte du site e-commerce avec 8 personnes et suivi des KPI hebdomadaires en SQL', ach).verdict).toBe('merged');
    expect(q.traceBullet('Négociation des contrats fournisseurs à l\'international', ach).verdict).toBe('no_source');
  });

  it('keeps reworded and merged bullets, drops one with no source', () => {
    const p = passport();
    const ok = q.guardChanges([change(['Suivi en SQL des KPI hebdomadaires présentés au comité de direction', ach[0]])], p, 'fr');
    expect(ok.changes).toHaveLength(1);
    const merged = q.guardChanges([change(['Refonte du site e-commerce avec 8 personnes et suivi des KPI hebdomadaires en SQL'])], p, 'fr');
    expect(merged.changes).toHaveLength(1);
    const bad = q.guardChanges([change([ach[0], 'Négociation des contrats fournisseurs à l\'international'])], p, 'fr');
    expect(bad.changes).toHaveLength(0);
    expect(bad.rejected[0]).toMatch(/rien dans ton profil ne correspond/);
  });

  it('drops scope upgrades, in French and English', () => {
    const p = passport();
    const fr = q.guardChanges([change(['Piloté la refonte du site e-commerce avec une équipe de 8 personnes'])], p, 'fr');
    expect(fr.changes).toHaveLength(0);
    expect(fr.rejected[0]).toMatch(/ton rôle était « particip\w* », pas « pilot\w* »/);
    const en = q.guardChanges([change(['Led the onboarding flow of the mobile app'])], p, 'en');
    expect(en.changes).toHaveLength(0);
    expect(en.rejected[0]).toMatch(/your role was "helped", not "led"/);
  });

  it('reports the word-for-word share and lone bullets', () => {
    const p = passport();
    const base = { header: { name: 'Ada', headline: '', email: 'a@x.io', phone: '0600', city: '', links: [] }, summary: '', experiences: [{ id: 'e1', title: 'Chef de projet', company: 'Acme', bullets: ach }], education: [], skills: ['SQL'], languages: [], projects: [] };
    const r = q.qualityReport({ cv: base, settings: cv.DEFAULT_CV_SETTINGS, letter: null, letterRequired: false, answers: [], p, loc: 'fr', cvLengthPref: 1 });
    const t = r.checks.find((c: any) => c.key === 'tailored');
    expect(t.ok).toBe(false);
    expect(t.detail).toMatch(/100 %/);
    const lone = q.qualityReport({ cv: { ...base, experiences: [{ ...base.experiences[0], bullets: [ach[1]] }] }, settings: cv.DEFAULT_CV_SETTINGS, letter: null, letterRequired: false, answers: [], p, loc: 'fr', cvLengthPref: 1 });
    expect(lone.checks.find((c: any) => c.key === 'lone')?.ok).toBe(false);
  });
});
