import { LEX, SOFT } from './lexicon.js';

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function matcher(term) {
  const n = term.trim().toLowerCase().replace(/\s+/g, ' ');
  const parts = n.split(' ');
  let rx;
  if (parts.length > 1) rx = parts.map(esc).join('\\s+');
  else { const root = n.length >= 6 ? n.slice(0, n.length - 2) : n; rx = esc(root) + (n.length >= 6 ? '[a-z]*' : ''); }
  return new RegExp('(^|[^a-z0-9])' + rx + '([^a-z0-9]|$)', 'i');
}
const present = (term, text) => matcher(term).test(text.toLowerCase());
const hits = (terms, text) => { const low = text.toLowerCase(); return terms.filter((t) => matcher(t).test(low)); };
const years = (text) => { const m = text.toLowerCase().match(/(\d+)\s*\+?\s*(?:years|yrs|year)/); return m ? parseInt(m[1], 10) : null; };

export async function keywordJudge(profile, job) {
  const resume = profile.resume || '';
  const declared = [
    ...profile.skills,
    ...profile.tools,
    ...(profile.certifications || []),
    ...(profile.roles || []),
    ...(profile.industries || []),
  ];
  const userText = (declared.join(' , ') + ' ' + resume).trim();
  let matched = declared.filter((s) => present(s, job.text));
  // Resume evidence: recognizable skills the job asks for AND the resume shows.
  if (resume) {
    matched = matched.concat(LEX.filter((l) => present(l, job.text) && present(l, resume)));
  }
  // Dedupe matched, case-insensitive.
  const seen = new Set();
  matched = matched.filter((m) => { const k = m.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });

  const lexInJob = hits(LEX, job.text);
  let gaps = lexInJob.filter((l) => !present(l, userText));
  gaps = gaps.filter((g) => !matched.some((m) => present(g, m) || present(m, g)));

  const allReq = matched.length + gaps.length;
  const base = allReq ? matched.length / allReq : 0.45;
  let score = base;
  const reasons = [];
  reasons.push(allReq
    ? `You cover ${matched.length} of ${allReq} recognizable requirements.`
    : 'Job lists few recognizable skills, scored as uncertain.');

  const jy = years(job.text);
  const low = job.text.toLowerCase();
  if (jy != null && profile.years != null) {
    if (profile.years >= jy) { score += 0.06; reasons.push(`Experience meets the ${jy}+ yr ask.`); }
    else { score -= 0.15; reasons.push(`Wants ${jy}+ yrs; profile shows ${profile.years}.`); }
  } else if (/\b(senior|lead|head of|director|principal)\b/.test(low) && (profile.years || 0) < 3) {
    score -= 0.10; reasons.push('Senior role; profile reads junior.');
  } else if (/\b(entry|junior|beginner|no experience|fresh)\b/.test(low)) {
    score += 0.05; reasons.push('Entry-level friendly.');
  }

  const soft = SOFT.filter((s) => low.includes(s));
  if (soft.length) { score -= 0.12; reasons.push(`Soft flag: "${soft[0]}".`); }

  score = Math.max(0, Math.min(1, score));
  const verdict = score >= 0.6 ? 'APPLY' : score >= 0.35 ? 'MAYBE' : 'SKIP';
  return { verdict, score, matched, gaps, reasons, gate: [], source: 'keyword' };
}
