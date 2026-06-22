import { keywordJudge } from './keyword-judge.js';
import { llmJudge } from './llm-judge.js';
import { SCAM } from './lexicon.js';

const JUDGES = {
  keyword: keywordJudge,
  'llm-byok': llmJudge,
  'llm-hosted': llmJudge, // same impl, different transport (see service-worker)
};

export async function judge(profile, job, settings) {
  const fn = JUDGES[settings.tier] || keywordJudge;
  let v;
  try {
    v = await fn(profile, job, settings);
  } catch (e) {
    // LLM failed (no key, network, bad JSON): fall back to keyword, never block the user
    v = await keywordJudge(profile, job, settings);
    v.reasons.unshift('LLM unavailable, used local scoring.');
  }
  return applyScamGate(v, job.text);
}

function applyScamGate(v, text) {
  const low = text.toLowerCase();
  const gate = SCAM.filter((s) => low.includes(s));
  v.gate = gate;
  if (gate.length) {
    v.verdict = 'SKIP';
    v.reasons = ['Hard stop: upfront-fee / scam signal ("' + gate[0] + '").', ...v.reasons];
  }
  return v;
}
