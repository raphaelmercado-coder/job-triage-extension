# ICM Starter Kit

Drop this whole folder's contents into the root of any new project to give
Claude Code (or any agent reading `AGENTS.md`) the shape it needs to scaffold
a fully-structured ICM workspace.

## What this kit contains

```
CLAUDE.md                          ← always-loaded floor plan (slim)
AGENTS.md                          ← identical, for non-Claude agents
_config/
  bootstrap.md                     ← scaffolding protocol
  framework.md                     ← WAT + ICM philosophy
  constraints.md                   ← writing hard rules
  voice-and-tone.md                ← style description
  format-patterns.md               ← format rules (placeholder)
_starter-templates/                ← used during scaffolding, deleted after
  CONTEXT.md                       ← root stage map template
  README.md                        ← project README template
  _stage/CONTEXT.md                ← stage contract template
  skill-starters/STAGE.md          ← per-stage prompt template
  skill-starters/README.md         ← skill-starters index template
_brain-template/                   ← Brain-shape skeleton, deleted after
  README.md                        ← placeholders + how bootstrap uses it
  CLAUDE.template.md               ← becomes the Brain's root CLAUDE.md
  .claude/agents, .claude/commands ← 5 agents, 4 commands
  tools/md_to_pdf.sh               ← deterministic md -> PDF
  _skeleton/                       ← the brain/ + outputs/ tree
```

## Project shapes, plus the brain

Bootstrap (Step 0) makes two choices.

**Base shape** — from "what does done look like?":
- **Staged pipeline** (default) — produce X once through ordered steps with handoffs. `01_→02_→03_/output/`.
- **Flat WAT** (escape hatch) — a quick script or one-off. `workflows/ tools/ temp/`.

**A brain, if the build benefits from one** — a self-maintaining, interlinked knowledge base (`brain/raw → brain/wiki → outputs/`) plus five agents and `/ingest`, `/query`, `/lint`, `/pdf`. A brain is not only a standalone shape; it is also a component you embed:
- **Standalone Brain** — the brain *is* the product. (a GTM brain, a viral-LinkedIn brain, a copywriting brain)
- **Pipeline + brain** — a staged pipeline whose stages read from an embedded `brain/`. (a content pipeline whose draft stage pulls proven hooks from the brain)
- **WAT + brain** — a flat automation whose tool/workflow queries an embedded `brain/`.

**One brain per function**; separate domains are separate brains (separate projects, or separate `brain-<fn>/` subfolders), sharing this kit and `_config/`, never a single `brain/`. Template lives in `_brain-template/`.

## Usage workflow

1. **New project folder.** Create `~/projects/my-new-project/`.
2. **Copy this kit into it.** Copy everything in this folder (including
   `_starter-templates/`) to the project root.
3. **Tell Claude Code:** *"Prep the workspace. Read CLAUDE.md, then
   `_config/bootstrap.md`, and follow it."*
4. **Answer the bootstrap questions** Claude asks:
   - What does "done" look like?
   - What tools and inputs are available?
5. **Review the proposed stages.** Approve, edit, or reject.
6. **Claude scaffolds.** Stage folders, CONTEXT.md files, skill-starters,
   root CONTEXT.md, README.md — all populated. `_starter-templates/` is
   deleted at the end.
7. **First planning prompt.** Tell Claude what you want from Stage 01.

## When to skip ICM

If the project is one-off (a quick scraper, a single data transform), tell
Claude up front: *"This is one-off. Use flat WAT layout, skip stages."*
The bootstrap protocol will recommend this on its own if the project
clearly doesn't fit the stage pattern.

## Maintaining the kit

When you discover something that should be in every project — a new
constraint, a voice rule, a framework refinement — edit the file in your
**canonical kit folder** (this one). Future projects pick up the change.
Existing projects don't, by design. Don't auto-propagate.

---

*Based on Interpretable Context Methodology (eduba.io / Clief Notes)
combined with the WAT framework (Workflows, Agents, Tools).*
