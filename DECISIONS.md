# Architecture Decision Records — mcs-guard

Format: context → decision → consequence.

---

## ADR-001 — Build the gate, not the generator

**Context.** The source report describes using `skills-for-copilot-studio` to author agents
from natural language. Following that workflow produces a Copilot Studio agent.

**Decision.** Don't build that. Build what validates its output.

**Consequence.** Following Microsoft's documented workflow is a tutorial, and once the CAT
blog post circulates, thousands of people will have the same repo. Microsoft explicitly
declined this problem — the skills repo calls itself an experimental research project and
tells you to validate generated YAML before deploying. That disclaimer *is* the product
spec. Unglamorous, uncrowded, and it's the half of the workflow nobody is building.

---

## ADR-002 — No Copilot Studio tenant in the critical path

**Context.** Copilot Studio bills by Copilot Credits pooled at tenant level. The Power
Platform Developer Plan is free, but credits are finite and entitlement details shift.

**Decision.** Parse, graph, lint, semantic diff and deterministic conversation tests all
operate on YAML files alone. Live transcript replay and Dataverse publish are optional tiers,
demoed as a dry run.

**Consequence.** The demo cannot break because of licensing, credit exhaustion, or an expired
trial — which matters more than usual here, because under the publish-when-finished rule a
demo that fails in front of an interviewer is the only failure mode that counts. It also
means anyone can clone the repo and run the full demo offline, which is worth more than a
live cloud round trip.

---

## ADR-003 — Diff the graph, not the text

**Context.** `git diff` already shows what changed in the YAML. The problem isn't the absence
of a diff; it's that an 800-line generated diff carries no signal about behaviour.

**Decision.** Build an `AgentGraph` from each side and compare graphs. Report reachability,
dataflow, routing and coverage deltas. Explicitly ignore key reordering, reformatting, and
ID renames where the graph is isomorphic.

**Consequence.** This is the whole product and the thing to explain cold in an interview. It
also sets the priority order: if Sprint 1 overruns, rules get cut and the diff never does.

---

## ADR-004 — Silence on cosmetic change is a feature, and it's tested

**Context.** A linter that flags everything gets muted, and a muted tool is worse than no
tool.

**Decision.** A test asserts that reformatted-but-semantically-identical YAML produces
**zero** findings. It is a first-class test, not a nicety.

**Consequence.** The tool earns a place in someone's pipeline. This is also the single best
answer to "how do I know it isn't noisy?" — there's a test whose entire job is proving it
isn't.

---

## ADR-005 — Every rule ships with both fixtures

**Context.** It's easy to write a rule that fires and never check that it stays quiet when it
should.

**Decision.** Each rule requires a fixture that trips it **and** a fixture that doesn't. Both
asserted in CI. No exceptions.

**Consequence.** Roughly doubles the fixture work and caps how many rules ship. That cap is
correct: ten trustworthy rules beat thirty that people disable. A rule without a passing
fixture is an untested claim about false positives.

---

## ADR-006 — Don't duplicate Microsoft's schema validation

**Context.** The Copilot Studio extension and skills already validate unknown `kind` values,
duplicate IDs, missing required fields and Power Fx prefix errors.

**Decision.** `mcs-guard` implements none of those. Every rule is a behavioural defect that
schema validation structurally cannot see.

**Consequence.** The tool composes with Microsoft's rather than competing with it, and the
README can state the division cleanly: *they check that it's valid YAML, this checks that
it's a working agent.* Also keeps the scope honest — the schema is vendored for parsing, not
for re-validation.

---

## ADR-007 — The walker reports `unverifiable` rather than simulating generative routing

**Context.** Copilot Studio hands some routing to generative orchestration. A deterministic
walker cannot follow that.

**Decision.** Mark those paths `unverifiable` and report coverage honestly. Never guess.

**Consequence.** Coverage numbers are lower and more useful. Faking LLM behaviour inside a
test harness would put a lie in the one component whose entire value is being trustworthy —
and an interviewer who spots that has found a real defect in judgement, not a rough edge.

---

## ADR-008 — TypeScript

**Context.** Python would be faster to write and the portfolio already has Python.

**Decision.** TypeScript.

**Consequence.** It ships as a GitHub Action and an npm CLI, which is where this ecosystem
lives — a Python linter for a Microsoft YAML format would be adopted by nobody. It also
thickens the portfolio's thinnest coverage: TS currently appears only as UI work in two
repos, and this is TS as a real tool with a typed AST and a graph algorithm in it.
