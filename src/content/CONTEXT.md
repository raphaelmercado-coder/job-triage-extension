# src/content — page reading

## Purpose
Read the job description off the page the user is currently viewing and hand it to the popup. Nothing more.

## What it is (and is not)
- It reads **only the active tab**, on demand, when the popup sends `GET_JOB_TEXT`.
- The user is logged in as themselves, so auth-walled sources (LinkedIn, OnlineJobs.ph, Upwork) work without credentials of ours.
- It is **not** a scraper. No background crawling, no fan-out, no rate of more than one page per user action. This is what keeps it allowed on auth-walled sites.

## Flow
1. Popup queries the active tab and sends `{ type: 'GET_JOB_TEXT' }`.
2. `content.js` calls `JobTriageExtractors.extract()` and replies with
   `{ text, company, role, url, adapter }`.
3. Popup pre-fills the fields. The paste box is the fallback when extraction is thin.

## Extraction strategy (`extractors.js`)
- **generic** — largest `<article>`/`<main>/[role=main]`, else the densest text
  block; `innerText`. Role guessed from `document.title`.
- **adapters** — keyed by hostname (`endsWith`), each returns `{ text, company, role }`
  best-effort. Currently: `linkedin.com`, `onlinejobs.ph`. Add more one at a time,
  test each on a live page, fall back to generic on any failure.
- `company` / `role` are **pre-fill only** — the popup lets the user correct them.

## Loading note (MV3)
Content scripts can't `import` ES modules from the manifest. So `extractors.js`
attaches `globalThis.JobTriageExtractors` and is listed **before** `content.js`
in the manifest `content_scripts.js` array; they share one isolated world.

## Rules
- Never auto-read without a user action.
- Always degrade to generic, then to the manual paste box. Never throw at the user.
