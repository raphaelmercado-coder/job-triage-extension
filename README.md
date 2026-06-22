# Job Triage

**Should you apply to this job? Click one button and find out.**

Job Triage looks at the job posting you're viewing and tells you **APPLY**,
**MAYBE**, or **SKIP** — based on your résumé. It can also write you a cover
letter in seconds.

Free. Works offline. Your résumé stays on your computer.

---

## 1. Install it (one time, ~2 minutes)

1. **Download** the latest `job-triage-vX.X.X.zip` from the
   [**Releases**](https://github.com/raphaelmercado-coder/job-triage-extension/releases/latest)
   page, then **unzip** it. Keep the folder somewhere safe — don't delete it,
   Chrome runs it from there.
2. In Chrome, type **`chrome://extensions`** in the address bar and press Enter.
3. Turn on **Developer mode** — the switch in the **top-right** corner.
4. Click **Load unpacked** (top-left) and pick the **`job-triage`** folder you
   just unzipped.
5. Click the puzzle-piece icon 🧩 in your toolbar and **pin** Job Triage so it's
   always one click away.

> Works in Chrome and Edge.

## 2. Add your résumé (one time, ~1 minute)

1. Click the **Job Triage** icon → **Profile**.
2. **Paste your résumé** into the box.
3. That's it — it saves automatically.

## 3. Use it

1. Open any job posting.
2. Click the **Job Triage** icon.
3. Click **Judge this job**.

You get **APPLY / MAYBE / SKIP** with the reasons why. Done.

---

## Optional: smarter answers + auto cover letters

Out of the box it works offline with simple keyword matching. If you want
sharper, résumé-aware verdicts **and** auto-written cover letters, add your own
AI key (this part assumes you're comfortable getting an API key):

1. Grab a key at **[openrouter.ai/keys](https://openrouter.ai/keys)**.
2. In **Profile → Judge engine**: choose **LLM (your API key)**, paste the key,
   and type a model name like `anthropic/claude-3.5-sonnet` (cheaper options end
   in `-haiku`, `-mini`, or `-flash`).
3. Save. Now **APPLY/MAYBE** results show buttons to draft a **cover letter**,
   **"why I fit" points**, or a **recruiter message** — all in your résumé's
   real experience, with a voice you can edit.

**Cost:** you pay your own usage — usually a fraction of a cent per job with a
cheap model.

## Your privacy

- Your résumé, settings, and history stay **on your computer**.
- Only if you turn on the AI option: your résumé and the job text are sent to the
  AI provider to write the answer. The free mode sends nothing.
- Scam posts (upfront fees, "pay to apply") are always flagged **SKIP**.

---

## How it works (for the curious / developers)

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
- It's a Manifest V3 extension, no build step. Package a shareable zip with
  `./package.sh`. Design notes live in `*-SCAFFOLD.md` and the voice/prompt `.md`
  guides.

## Troubleshooting

- **"No response from the background worker"** → reload the extension at
  `chrome://extensions` (the ↻ icon) and try again.
- **A draft times out** → switch to a faster model (a `-haiku`/`-mini` one).

## License

MIT — see [LICENSE](LICENSE).
