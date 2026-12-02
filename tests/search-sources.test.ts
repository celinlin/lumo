import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumo-src-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = path.join(dir, 't.db');
process.env.DEMO_MODE = 'false';

let m: any;
beforeAll(async () => {
  m = { src: await import('../server/sources/searchSources'), api: await import('../server/agents/apply/apiConnectors') };
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.LBA_API_KEY; delete process.env.ADZUNA_APP_ID; delete process.env.ADZUNA_APP_KEY; });

describe('La bonne alternance', () => {
  it('maps roles to ROME codes and cities to coordinates', () => {
    expect(m.src.romesFor(['Chef de projet digital'])).toContain('M1402');
    expect(m.src.romesFor(['Data Analyst'])).toContain('M1403');
    expect(m.src.geoFor(['Remote', 'Lyon'])?.label).toBe('Lyon');
  });
  it('is gated without a key', () => {
    expect(m.src.lba.status).toBe('needs_credentials');
    process.env.LBA_API_KEY = 'k';
    expect(m.src.lba.status).toBe('active');
  });
  it('normalises offers and never invents a salary', async () => {
    process.env.LBA_API_KEY = 'k';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ jobs: [{
      identifier: { id: 'abc', partner_job_id: 'p1', partner_label: 'offres_emploi_lba' },
      workplace: { name: 'DINUM', website: 'https://www.numerique.gouv.fr', location: { address: '20 avenue de Ségur 75007 Paris' } },
      apply: { url: 'https://labonnealternance.apprentissage.beta.gouv.fr/x', recipient_id: 'rcpt_1' },
      contract: { type: ['Apprentissage'], remote: 'hybrid' },
      offer: { title: 'Chef de projet numérique', description: 'Piloter des projets.', desired_skills: ['Rigueur'] },
    }], recruiters: [], warnings: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const out = await m.src.lba.search({ roles: ['Chef de projet'], locations: ['Paris'] });
    const url = String((fetchMock.mock.calls[0] as any[])[0]);
    expect(url).toContain('romes=');
    expect(url).toContain('latitude=48.85');
    expect(out[0]).toMatchObject({ source: 'lba', company: { name: 'DINUM', domain: 'numerique.gouv.fr' }, contract: 'apprenticeship', remote: 'hybrid', salary: null, atsType: 'lba' });
    expect(out[0].atsRef.recipientId).toBe('rcpt_1');
  });
});

describe('Adzuna', () => {
  it('drops predicted salaries and marks offers non-official', async () => {
    process.env.ADZUNA_APP_ID = 'a'; process.env.ADZUNA_APP_KEY = 'b';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ results: [
      { id: 1, title: 'Chef de projet', company: { display_name: 'Acme' }, location: { display_name: 'Paris' }, description: 'CDI…', redirect_url: 'https://adzuna/1', created: '2026-11-30T10:00:00Z', salary_min: 40000, salary_max: 50000, salary_is_predicted: '1', contract_type: 'permanent' },
      { id: 2, title: 'PM', company: { display_name: 'Beta' }, location: { display_name: 'Lyon' }, description: '…', redirect_url: 'https://adzuna/2', salary_min: 45000, salary_is_predicted: '0' },
    ] }), { status: 200 })));
    const out = await m.src.adzuna.search({ keywords: 'chef de projet', location: 'Paris' });
    expect(out[0].salary).toBeNull();
    expect(out[0].official).toBe(false);
    expect(out[0].contract).toBe('permanent');
    expect(out[1].salary?.min).toBe(45000);
  });
});

describe('La bonne alternance — official apply API', () => {
  it('sends contact details, CV and message, and returns the reference', async () => {
    const cv = path.join(dir, 'cv.pdf');
    fs.writeFileSync(cv, '%PDF-1.4 test');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'app_42' }), { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await m.api.lbaApi.submit({ recipientId: 'rcpt_1' }, 'key', { firstName: 'Léa', lastName: 'Martin', email: 'lea@example.com', phone: '0612345678', city: 'Paris', cvPath: cv, letterText: 'Bonjour', answers: [], answerFor: () => null });
    expect(r.reference).toBe('app_42');
    const body = JSON.parse((fetchMock.mock.calls[0] as any[])[1].body);
    expect(body).toMatchObject({ applicant_first_name: 'Léa', applicant_email: 'lea@example.com', recipient_id: 'rcpt_1', applicant_message: 'Bonjour', applicant_attachment_name: 'cv.pdf' });
    expect(Buffer.from(body.applicant_attachment_content, 'base64').toString()).toContain('%PDF');
  });
  it('stops honestly when the habilitation is missing', async () => {
    const cv = path.join(dir, 'cv2.pdf');
    fs.writeFileSync(cv, '%PDF');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
    await expect(m.api.lbaApi.submit({ recipientId: 'r' }, 'key', { firstName: 'A', lastName: 'B', email: 'a@b.c', phone: '06', city: '', cvPath: cv, answers: [], answerFor: () => null })).rejects.toMatchObject({ reason: 'auth_required' });
  });
});
