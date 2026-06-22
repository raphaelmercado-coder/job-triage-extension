// Tier 2/3 judge. Same contract as the keyword judge.
// It does NOT fetch directly. It asks the service worker to make the call,
// so the API key never enters page or content-script context.

import { sendToWorker } from '../lib/messaging.js';

export async function llmJudge(profile, job, settings) {
  const payload = { profile, job, model: settings.model, tier: settings.tier };
  const res = await sendToWorker({ type: 'LLM_JUDGE', payload });
  if (!res || res.error) throw new Error(res?.error || 'LLM call failed');
  // res.data is strict JSON from the model, validated below
  return normalize(res.data);
}

function normalize(d) {
  const verdict = ['APPLY', 'MAYBE', 'SKIP'].includes(d.verdict) ? d.verdict : 'MAYBE';
  return {
    verdict,
    score: Math.max(0, Math.min(1, Number(d.score) || 0)),
    matched: Array.isArray(d.matched) ? d.matched : [],
    gaps: Array.isArray(d.gaps) ? d.gaps : [],
    reasons: Array.isArray(d.reasons) ? d.reasons : [],
    gate: [],
    source: 'llm',
  };
}
