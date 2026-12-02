import { q, json, uid } from '../db';
import type { Passport, Preferences, WritingPrefs, Profile } from '../../shared/types';

export const DEFAULT_PREFS: Preferences = {
  roles: [], sectors: [], contracts: [], seniority: '', locations: [], remote: 'any', mobility: '', salaryMin: null, salaryCurrency: 'EUR',
  availabilityDate: '', languages: [], preferredCompanies: [], excludedCompanies: [], excludedSectors: [], companySizes: [], environments: [], growthSkills: [],
  mandatory: ['excludedCompanies'],
};
export const DEFAULT_WRITING: WritingPrefs = {
  style: 'corporate', samples: [], rules: [], cvLength: 1, cvTemplate: 'editorial', appLanguage: 'auto', personalization: 'balanced',
  coverLetter: 'when_required', vocabAdaptation: 'medium', neverShare: [], salaryRule: 'if_required', allowedDocs: ['cv', 'cover_letter'],
};

export function getProfile(userId: string): Profile {
  const p = q.get<any>('SELECT * FROM candidate_profiles WHERE user_id=?', [userId]) || {};
  return {
    firstName: p.first_name || '', lastName: p.last_name || '', email: p.email || '', phone: p.phone || '', headline: p.headline || '', summary: p.summary || '',
    city: p.city || '', country: p.country || '', links: json(p.links, []), mobility: p.mobility || '', availability: p.availability || '',
    workAuthorization: p.work_authorization || '', goal: p.goal || null, onboardingStep: p.onboarding_step || 0, onboardingDone: !!p.onboarding_done, agentPaused: !!p.agent_paused,
  };
}

export function getPassport(userId: string): Passport {
  const profile = getProfile(userId);
  const experiences = q.all<any>('SELECT * FROM experiences WHERE user_id=? ORDER BY sort, COALESCE("end", \'9999\') DESC, start DESC', [userId]).map((e) => ({
    id: e.id, title: e.title, company: e.company, location: e.location || '', start: e.start || '', end: e.end || '', current: !!e.current,
    description: e.description || '', achievements: json<string[]>(e.achievements, []), skills: json<string[]>(e.skills, []), sort: e.sort,
  }));
  const education = q.all<any>('SELECT * FROM education WHERE user_id=? ORDER BY COALESCE("end", \'9999\') DESC', [userId]).map((e) => ({
    id: e.id, school: e.school, degree: e.degree || '', field: e.field || '', start: e.start || '', end: e.end || '', description: e.description || '',
  }));
  const skills = q.all<any>('SELECT id,name,category,level FROM skills WHERE user_id=? ORDER BY category, name', [userId]);
  const languages = q.all<any>('SELECT id,name,level FROM languages WHERE user_id=?', [userId]);
  const items = q.all<any>('SELECT * FROM profile_items WHERE user_id=?', [userId]);
  const missing: string[] = [];
  if (!profile.headline) missing.push('headline');
  if (!profile.summary) missing.push('summary');
  if (!profile.phone) missing.push('phone');
  if (!profile.city) missing.push('city');
  if (!experiences.length) missing.push('experiences');
  if (!education.length) missing.push('education');
  if (skills.length < 5) missing.push('skills');
  if (!languages.length) missing.push('languages');
  if (experiences.length && !experiences.some((e) => e.achievements.length)) missing.push('achievements');
  if (!profile.workAuthorization) missing.push('workAuthorization');
  if (!profile.availability) missing.push('availability');
  const total = 11;
  return { profile, experiences, education, skills, languages, items, completeness: { score: Math.round(((total - missing.length) / total) * 100), missing } };
}

export function getPreferences(userId: string): Preferences {
  const r = q.get<any>('SELECT data FROM preferences WHERE user_id=?', [userId]);
  return { ...DEFAULT_PREFS, ...json(r?.data, {}) };
}
export function getLearned(userId: string): Record<string, number> {
  const r = q.get<any>('SELECT learned FROM preferences WHERE user_id=?', [userId]);
  return json(r?.learned, {});
}
export function getWriting(userId: string): WritingPrefs {
  const r = q.get<any>('SELECT data FROM writing_preferences WHERE user_id=?', [userId]);
  return { ...DEFAULT_WRITING, ...json(r?.data, {}) };
}
export function saveWriting(userId: string, patch: Partial<WritingPrefs>) {
  const next = { ...getWriting(userId), ...patch };
  q.run("UPDATE writing_preferences SET data=?, updated_at=datetime('now') WHERE user_id=?", [next, userId]);
  return next;
}
export function savePreferences(userId: string, patch: Partial<Preferences>) {
  const next = { ...getPreferences(userId), ...patch };
  q.run("UPDATE preferences SET data=?, updated_at=datetime('now') WHERE user_id=?", [next, userId]);
  return next;
}

/** Replace the passport's structured sections (used after CV import validation and passport edits). */
export function savePassportSections(userId: string, data: Partial<Passport>) {
  q.tx(() => {
    if (data.profile) {
      const p = data.profile;
      q.run(
        `UPDATE candidate_profiles SET first_name=COALESCE(?,first_name), last_name=COALESCE(?,last_name), email=COALESCE(?,email), phone=COALESCE(?,phone),
         headline=COALESCE(?,headline), summary=COALESCE(?,summary), city=COALESCE(?,city), country=COALESCE(?,country), links=COALESCE(?,links),
         mobility=COALESCE(?,mobility), availability=COALESCE(?,availability), work_authorization=COALESCE(?,work_authorization), updated_at=datetime('now') WHERE user_id=?`,
        [p.firstName, p.lastName, p.email, p.phone, p.headline, p.summary, p.city, p.country, p.links ? JSON.stringify(p.links) : null, p.mobility, p.availability, p.workAuthorization, userId],
      );
    }
    if (data.experiences) {
      q.run('DELETE FROM experiences WHERE user_id=?', [userId]);
      data.experiences.forEach((e, i) =>
        q.run('INSERT INTO experiences (id,user_id,title,company,location,start,"end",current,description,achievements,skills,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [
          e.id?.startsWith('ex_') ? e.id : uid('ex_'), userId, e.title || '', e.company || '', e.location || '', e.start || '', e.end || '', !!e.current, e.description || '', e.achievements || [], e.skills || [], i,
        ]),
      );
    }
    if (data.education) {
      q.run('DELETE FROM education WHERE user_id=?', [userId]);
      data.education.forEach((e) =>
        q.run('INSERT INTO education (id,user_id,school,degree,field,start,"end",description) VALUES (?,?,?,?,?,?,?,?)', [e.id?.startsWith('ed_') ? e.id : uid('ed_'), userId, e.school || '', e.degree || '', e.field || '', e.start || '', e.end || '', e.description || '']),
      );
    }
    if (data.skills) {
      q.run('DELETE FROM skills WHERE user_id=?', [userId]);
      const seen = new Set<string>();
      for (const s of data.skills) {
        const k = s.name.trim().toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        q.run('INSERT INTO skills (id,user_id,name,category,level) VALUES (?,?,?,?,?)', [uid('sk_'), userId, s.name.trim(), s.category || 'hard', s.level ?? null]);
      }
    }
    if (data.languages) {
      q.run('DELETE FROM languages WHERE user_id=?', [userId]);
      const seen = new Set<string>();
      for (const l of data.languages) {
        const k = l.name.trim().toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        q.run('INSERT INTO languages (id,user_id,name,level) VALUES (?,?,?,?)', [uid('lg_'), userId, l.name.trim(), l.level || '']);
      }
    }
    if (data.items) {
      q.run('DELETE FROM profile_items WHERE user_id=?', [userId]);
      for (const it of data.items) q.run('INSERT INTO profile_items (id,user_id,kind,title,org,date,url,description) VALUES (?,?,?,?,?,?,?,?)', [uid('pi_'), userId, it.kind, it.title, it.org || '', it.date || '', it.url || '', it.description || '']);
    }
  });
}

/** All skill names (canonical + raw) a candidate can legitimately claim. */
export function candidateSkillSet(p: Passport) {
  const s = new Set<string>();
  p.skills.forEach((x) => s.add(x.name));
  p.experiences.forEach((e) => e.skills.forEach((x) => s.add(x)));
  p.languages.forEach((l) => s.add(l.name));
  return [...s];
}
