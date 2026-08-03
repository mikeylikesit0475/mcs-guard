# mcs-guard — Backlog & Sprint Plan

Scrum master's file. **If an item blows its box it gets cut or split, not extended.**

**Two sprints, ~44h — the smallest program in the portfolio, on purpose.** Under the
publish-when-finished rule, time-to-finished is the binding constraint. This one is built to
cross the line.

## Definition of done (every sprint)

- [ ] Working demo of the sprint goal, no code edits
- [ ] Tests green in CI
- [ ] `DEMO_SCRIPT.md` updated to match reality
- [ ] One interview story in `docs/interview-stories/`

## Definition of done (whole repo)

README leading with **the PR-comment screenshot** · rule reference · architecture sketch ·
tests · GitHub Actions CI (this repo runs its own Action on itself) · published as a
reusable Action · 2-minute demo performable live.

---

## Sprint 0 — Parse, graph, lint · goal: *"it finds a real defect in a real agent"*

| # | Item | Box | Done when |
|---|------|-----|-----------|
| 0.0 | **Check:** is a free Copilot Studio environment obtainable? Record the answer | 2h | Written verdict in `docs/tenant-check.md`. **Either answer is fine** — core value needs no tenant (ARCH §2). Do not let this block anything |
| 0.1 | Repo init: TS, tsup, vitest, eslint, GitHub Actions CI | 2h | Green CI on an empty suite |
| 0.2 | Vendor + pin the `.mcs.yml` schema from `skills-for-copilot-studio`; document the version | 2h | Schema committed with its source commit hash |
| 0.3 | `parse/`: YAML → typed AST, every `kind` handled; unknown `kind` warns, never crashes | 5h | Round-trips the demo agent without loss |
| 0.4 | **`examples/`: build a realistic demo agent** (order status, returns, escalation — 6–8 topics, 2 connectors, variables) | 4h | Non-trivial enough that its 800-line diff is genuinely unreviewable |
| 0.5 | `graph/`: AgentGraph — nodes, edges, path enumeration with cycle handling | 5h | Can enumerate paths to any topic |
| 0.6 | First three rules: `unreachable-topic`, `read-before-assign`, `undefined-variable` | 5h | Each has **both** fixtures; both asserted |
| 0.7 | `cli/`: `mcs-guard check` with markdown + JSON output, correct exit codes | 3h | Non-zero exit on a blocking finding |

**Demo:** run `mcs-guard check` on the demo agent with a deliberately broken topic; it names
the unreachable topic and the read-before-assign path. **Total ~28h.**

> **Watch item:** 0.5 is where this overruns. Path enumeration over a cyclic graph needs a
> visited set and a depth cap from the start — don't discover that at hour four.

---

## Sprint 1 — Diff, gate, ship · goal: *the money demo*

| # | Item | Box | Done when |
|---|------|-----|-----------|
| 1.1 | **`diff/`: graph comparison → behavioural deltas** (ARCH §5) | 6h | Known graph pairs produce the expected delta set |
| 1.2 | **Noise suppression:** reformatted-equivalent YAML → **zero findings** | 3h | Test asserts it. This is the credibility test — do not skip |
| 1.3 | Remaining rules: `unbounded-loop`, `routing-ambiguity`, `secret-literal`, `dead-variable` | 5h | Each with both fixtures. **Cut the warn-level ones before cutting 1.1** |
| 1.4 | `convo/`: deterministic walker + transcript format; `unverifiable` for generative paths | 5h | Golden transcript passes; a generative path is marked, not guessed |
| 1.5 | `mcs-guard explain <topic>` — prints the reachability path behind a finding | 2h | Findings are inspectable, not oracular |
| 1.6 | GitHub Action: PR comment, sticky/updating, correct exit codes | 5h | Comment appears and updates on re-push |
| 1.7 | **`examples/` regenerated branch** — the realistic 800-line AI-generated PR | 3h | The demo PR exists and is genuinely ugly |
| 1.8 | Reference workflow incl. **gated publish job** behind a GitHub Environment approval | 3h | Publish pauses for approval; dry-run mode if no tenant |
| 1.9 | README (PR-comment screenshot first), rule reference, demo GIF | 4h | A stranger gets it in 30 seconds |
| 1.10 | **"Explain it back to me"** — explain graph diff vs. text diff cold, no LLM | 2h | Done without notes |

**Demo:** the full ARCH §1 scenario. **Total ~38h.**

**If Sprint 1 overruns, the cut order is:** warn-level rules (1.3) → `explain` (1.5) →
live-tenant publish (1.8, keep the dry run). **Never cut 1.1, 1.2, 1.6 or 1.7** — those four
are the demo.

**Program total ≈ 66h.** (Sprint 0 came in heavier than the original ~44h estimate once
`examples/` was scoped honestly — an unconvincing demo agent makes the whole project
unconvincing, and it isn't free.)

---

## Parking lot

- VS Code extension surfacing findings inline
- Live-tenant transcript replay
- Auto-fix for mechanical findings (dead variables, orphaned knowledge)
- Rule authoring API so teams can add house rules
- Support for Copilot Studio solution/ALM packaging
- Publish to the GitHub Marketplace
