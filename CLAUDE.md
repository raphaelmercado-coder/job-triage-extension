# Job Triage Extension

MV3 browser extension. Resume-aware job triage: APPLY / MAYBE / SKIP + CSV.

## Architecture
Pluggable judge behind one contract: `judge(profile, job, settings) -> Verdict`.
Tiers: keyword (default, free, offline) | llm-byok | llm-hosted (deferred).
Scam gate is enforced by the router, never by a judge.

## Where things live
- Judge contract + tiers: `src/judge/CONTEXT.md`
- Agent outputs (cover letter, why-fit, recruiter DM): `src/agent/CONTEXT.md`
- Page reading: `src/content/CONTEXT.md`
- All LLM fetches: `src/background/service-worker.js` (key isolation, never in content)
- Storage shape: `src/lib/storage.js` (profile now includes `resume`)
- UI (popup + options): `src/ui/`

## LLM transport
Tier 2 (`llm-byok`) calls go through the service worker to **OpenRouter**
(`https://openrouter.ai/api/v1/chat/completions`, OpenAI-compatible, Bearer key).
Provider is switchable (openrouter default; openai + anthropic also wired).
The model is a user-set field in options — no hardcoded default.

## Rules
- Free keyword tier must always work with zero setup and as LLM fallback.
- API key lives only in the service worker. Never log it, never message it to content.
- Build in stages (see `job-triage-extension-SCAFFOLD.md`). Do not skip ahead.

## Install (dev)
`chrome://extensions` → Developer mode → Load unpacked → select this folder.
