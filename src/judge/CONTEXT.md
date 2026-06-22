# src/judge — the judge contract

## Purpose
Decide APPLY / MAYBE / SKIP for a job against the user's profile. One contract, swappable implementations, one deterministic safety rule on top.

## The contract
Every judge is a `JudgeFn` (see `contract.js`):

```
judge(profile, job, settings) -> Promise<Verdict>
```

- `Profile` — `{ skills:string[], tools:string[], years:number|null }`
- `Job` — `{ text, url, company, role }` (text is the only required signal)
- `Verdict` — `{ verdict, score(0..1), matched[], gaps[], reasons[], gate[], source }`

## Tiers (picked by `settings.tier`)

| tier | impl | key | notes |
|------|------|-----|-------|
| `keyword` | `keyword-judge.js` | none | **default**, free, offline. Pure functions. Also the universal fallback. |
| `llm-byok` | `llm-judge.js` | user's own | Calls the service worker, which holds the key. OpenRouter transport. |
| `llm-hosted` | `llm-judge.js` | server's | **Deferred.** Same impl, different transport. Interface stubbed only. |

## The scam gate — router law
`index.js` is the router. It picks the tier, runs that judge, then applies
`applyScamGate()` as a hard post-filter:

- The gate is **router-level and deterministic**. No judge sets it; the LLM is
  explicitly told *not* to reason about fee/scam language.
- If any `SCAM` phrase (`lexicon.js`) appears in the job text, the verdict is
  forced to `SKIP` regardless of what the judge returned.
- If the chosen judge throws (no key, network, bad JSON), the router falls back
  to `keywordJudge` and never blocks the user.

## Files
- `contract.js` — typedefs only. Everything conforms to it.
- `index.js` — router + scam gate. The one place tier selection and the gate live.
- `keyword-judge.js` — tier 1, complete. No DOM, no storage.
- `llm-judge.js` — tier 2/3. Messages the service worker; never fetches directly.
- `lexicon.js` — `LEX` / `SCAM` / `SOFT`. Extend freely.

## Rules
- The free keyword tier must always work with zero setup and as the LLM fallback.
- The scam gate is never delegated to a judge.
- Keep judges pure where possible — no DOM, no `chrome.*` except the LLM judge's single `sendMessage`.
