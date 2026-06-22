# Job Triage

Resume-aware job triage that runs on the job posting you are already looking at.
It reads the page, scores it against your resume, and returns APPLY, MAYBE, or
SKIP with reasons. On qualifying jobs it drafts a cover letter, talking points,
or a recruiter message in your own experience.

## At a glance

- **Role:** Solo. Architecture, code, prompts, packaging, release.
- **Type:** Chrome extension, Manifest V3. No framework, no build step, plain ES modules.
- **AI:** OpenRouter, bring-your-own-key. Works fully offline without a key.
- **Status:** Public beta, in daily use.
- **Code:** MIT, on GitHub.

## The problem

Job seekers and VAs skim dozens of postings a day and still write generic
applications that get filtered out. The judgment ("is this worth my time, and
where do I actually fit") is the slow part, and the cover letter is the part
people fake. I wanted one tool that does both honestly, off the page you are
already on, including auth-walled sources like LinkedIn and OnlineJobs.ph where
scrapers cannot reach.

## What I built

A browser extension with two judging tiers behind one interface. A free, offline
keyword tier that needs zero setup, and an optional LLM tier that uses your own
API key for sharper, resume-aware verdicts plus drafting. The same verdict card
that shows APPLY/MAYBE/SKIP also offers one-click drafts: cover letter, "why I
fit" points, and a recruiter DM, each grounded in the resume and tuned to the
channel (Upwork reads differently from a direct email).

## Engineering decisions that mattered

- **One pluggable contract.** Every judge is `judge(profile, job, settings)`.
  The keyword scorer and the LLM both implement it, so the tier is a setting, not
  a rewrite. The keyword tier doubles as the fallback whenever an LLM call fails,
  so the tool never leaves the user stuck.
- **A scam gate the model cannot override.** Pay-to-apply and upfront-fee posts
  are forced to SKIP by deterministic code in the router, on top of whatever any
  judge returns. Safety lives outside the probabilistic layer.
- **Made a cheap model judge like an expensive one.** Instead of asking the model
  to "evaluate fit," the prompt hands over the full rubric as arithmetic: a
  stepwise method, defined terms, named failure modes, an explicit exit for vague
  posts, and one worked example. On a bounded, scored task that closes most of the
  gap between a small model and a large one.
- **Cut token cost with prompt caching.** The resume and rules sit in a stable
  system prefix and only the job text changes per call, so the resume is cached
  and repeat judgments bill a fraction of the input cost.
- **Key isolation.** The API key is read only in the background service worker.
  It never enters the page or content script, and is never logged.
- **Resume becomes a structured profile, once.** The first AI judge extracts
  skills, tools, certifications, industries, roles, seniority, and years from the
  resume and stores them. After that it never re-runs.
- **Editable voice, locked honesty.** The drafting voice is a default the user can
  rewrite (banned phrases, no filler, lead with the client's need). The honesty
  rules (never claim a skill the resume does not show) are appended separately and
  cannot be edited away.

## Stack

Manifest V3, vanilla JavaScript ES modules, `chrome.storage` for local state,
OpenRouter (OpenAI-compatible) for the LLM transport with provider switching.
No bundler. A one-line script packages a clean shareable zip.

## Status and what is next

Shipped as a public beta and used daily. Distributed as a load-unpacked zip via
GitHub Releases under MIT. The next step before a Chrome Web Store listing is
narrowing the page-access permission from always-on to read-on-click.

## Links

- Repository: https://github.com/raphaelmercado-coder/job-triage-extension
- Release: https://github.com/raphaelmercado-coder/job-triage-extension/releases/tag/v0.2.0
