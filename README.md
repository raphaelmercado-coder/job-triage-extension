# Job Triage

A Chrome extension that reads the job posting you're looking at and tells you
whether to **APPLY / MAYBE / SKIP** based on your résumé — then drafts a tailored
cover letter, "why I fit" talking points, or a recruiter DM on request.

It works fully offline and free out of the box. Add your own AI key for sharper,
résumé-aware verdicts and the drafting features.

---

## How it works

One pluggable judge behind a single contract — `judge(profile, job, settings)` —
with a deterministic scam gate the model can't override, and the API key isolated
in the background worker.

```mermaid
flowchart TD
    JOB[Job posting page] -->|reads text on request| CS[Content script extractors]
    CS --> POP[Popup]
    OPT[Options: resume, profile, key, voice] --> ST[(chrome.storage local)]
    ST --> POP

    POP -->|profile + job| RT{Judge router}
    RT -->|tier: keyword| KW[Keyword judge - offline, free, default]
    RT -->|tier: llm-byok| LL[LLM judge]
    LL -->|message| SW[Service worker - holds the API key]
    SW -->|OpenAI-compatible + cache| OR[(OpenRouter)]

    KW --> GATE[Scam gate - deterministic, router-level]
    LL --> GATE
    GATE --> V[Verdict: APPLY / MAYBE / SKIP]

    V -->|APPLY or MAYBE| DR[Draft buttons: cover letter, why-fit, DM]
    DR -->|message| SW
```

- **Keyword tier** runs fully offline and is the always-on fallback.
- **LLM tier** sends the résumé + job to your model via the worker; the résumé is
  cached as a stable prefix so repeat judgments are cheap.
- The **scam gate** forces SKIP on pay-to-apply / fee signals regardless of fit.

---

## Install (beta — load unpacked)

1. Download and **unzip** the `job-triage-vX.Y.Z.zip` somewhere permanent
   (don't delete the folder afterward — Chrome loads it from there).
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped **`job-triage`** folder
   (the one containing `manifest.json`).
5. Pin the extension to your toolbar (puzzle icon → pin).

Works in Chrome and Edge. No build step.

---

## First-time setup

Click the toolbar icon → **Profile**, then:

1. **Paste your résumé** into the Résumé box (or upload a `.txt`/`.md`). This is
   the main signal — the richer it is, the better the verdicts.
2. Optionally add skills, tools, certifications, industries, roles, seniority,
   and years. (On the AI tier these auto-fill from your résumé — see below.)
3. Click **Save** (it also auto-saves as you type).

That's enough to start. Open any job posting, click the icon, and hit
**Judge this job**.

---

## Turning on AI (optional, bring your own key)

The free tier uses offline keyword matching. For résumé-aware AI verdicts plus
the cover-letter / why-fit / recruiter-DM drafts, add your own key:

1. Get an API key from **[OpenRouter](https://openrouter.ai/keys)** (it brokers
   most models — Claude, GPT, Gemini, etc.).
2. In **Profile → Judge engine**: set the tier to **LLM (your API key)**,
   keep **Provider = OpenRouter**, paste your key, and enter a **model slug**
   (e.g. `anthropic/claude-3.5-sonnet` or a cheaper `...-haiku` / `...-mini`
   model). Browse models at [openrouter.ai/models](https://openrouter.ai/models).
3. Save. Now judging uses your résumé, and **APPLY/MAYBE** verdicts show buttons
   to draft a cover letter, talking points, or a recruiter DM.

The first AI judge will auto-fill your structured profile from the résumé (once).
You can also tune the drafting **voice** under **Profile → Drafting voice**.

---

## What it costs you

- **Free tier:** nothing. Fully offline.
- **AI tier:** you pay your own OpenRouter usage (typically a fraction of a cent
  per judge with a cheap model). Pick a `haiku`/`mini`/`flash`-class model to
  keep it cheap; the résumé is cached between judgments to reduce cost.

---

## Privacy

- Your résumé, settings, API key, and judged-job history are stored **locally on
  your device** (Chrome local storage) and are not sent anywhere by us.
- On the **AI tier only**, your résumé and the job text are sent to your chosen
  model provider (via OpenRouter) to produce the verdict/draft. The free keyword
  tier sends nothing.
- Your API key is read only by the extension's background worker and is never
  logged or exposed to web pages. Note it is stored unencrypted on your device.

### Permissions

This beta reads the job text on the page you're viewing. It requests access to
the page content so it can pull the posting automatically. It only reads a page
when you ask it to (by opening the popup / judging), never in the background, and
never scrapes at scale. A future release will narrow this to a tighter,
click-to-read permission.

---

## Tips

- **⌘/Ctrl+Enter** in the job box judges immediately.
- The verdict card has a copy-summary button; the history table exports to CSV
  and rows open the original posting.
- If a judge or draft ever says "no response from the background worker," reload
  the extension at `chrome://extensions` and try again.
- Scam postings (upfront fees, pay-to-apply) are force-flagged **SKIP**
  regardless of fit.
