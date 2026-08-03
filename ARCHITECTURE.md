# mcs-guard — Architecture

> Owner: architect. Nothing gets built that isn't described here first.
> Portfolio archetype: **Microsoft / Power Platform / DevOps** — an archetype nothing else
> in the portfolio covers. Language: **TypeScript** (also thickens the thin TS coverage).
> Source concept: `Innovative Copilot Studio Agent Creation via VS Code.md`.

## 0. The gap this fills, in one paragraph

Microsoft's `skills-for-copilot-studio` lets an AI generate Copilot Studio agents as YAML.
The repo describes itself as *"an experimental research project, not an officially supported
Microsoft product"* and tells you to validate the output before deploying. Their tooling
validates **syntax** — unknown `kind` values, duplicate IDs, missing required fields, Power
Fx prefix errors.

Nothing validates **behaviour**. And that's now the bottleneck:

> Authoring got 20× faster. Review didn't. A pull request containing 800 lines of
> regenerated YAML is not reviewable by a human, so in practice it gets approved unread.

`mcs-guard` makes that PR reviewable. It parses the agent into a graph, finds behavioural
defects that schema validation can't see, and — the actual product — tells you **what
changed about the agent's behaviour**, not what changed about the text.

**Building the generator is following a tutorial. Building the gate is the job.**

## 1. The one demo everything serves

1. A repo holds a Copilot Studio agent as `.mcs.yml`. CI is green.
2. Simulate the real workflow: ask an AI coding tool to add a returns-handling topic. It
   regenerates several files. **Open the PR — the diff is ~800 lines.**
3. Scroll it. Say out loud: *"Nobody reviews this."*
4. `mcs-guard` posts a PR comment. Not a diff — **a behavioural summary:**

   ```
   mcs-guard: 3 behavioural changes, 2 blocking

   ✗ BLOCK  Topic `RefundRequest` is now unreachable
            (its only inbound redirect was removed from `OrderStatus`)
   ✗ BLOCK  Variable `orderId` is read before assignment
            on path Greeting → ReturnsIntake → LookupOrder
   ⚠ WARN   New routing ambiguity: `TrackOrder` and `ReturnsIntake`
            share trigger phrase "where is my order"
   ✓        1 golden conversation still passing, 1 new path uncovered
   ```

5. **CI is red.** The two blocking findings failed the build.
6. Fix them. Push. CI goes green and the comment updates.
7. Merge → the publish job runs, but pauses on a **GitHub Environment approval gate**
   before it touches the tenant.
8. `npx mcs-guard explain RefundRequest` prints the reachability path so the finding is
   inspectable, not a black box.

**The interview line:** *"AI made authoring free and moved the bottleneck to review. An
eight-hundred-line generated diff gets rubber-stamped, so I stopped trying to review
generated output and built something that gates it instead — it diffs the agent's
behaviour graph rather than its text."*

**The personal version of the same story, which is true and better:** *"My own AI builders
kept shipping work that looked done and wasn't — an agent that never invoked its model, a
fabricated README transcript, a repo-wide warning suppression instead of a fix. This is what
I built after the third time."*

## 2. Why this needs no Copilot Studio tenant

Deliberate, and the reason the project is finishable. Copilot Studio bills by Copilot
Credits pooled at tenant level; the Power Platform Developer Plan is free but the credits
aren't unlimited. **A project whose demo depends on a metered cloud tenant is a project that
breaks in front of an interviewer.**

| Capability | Needs a tenant? |
|---|---|
| Parse, graph, lint, reachability, dataflow | **No** — YAML files only |
| Semantic diff + PR comment | **No** |
| Golden conversation tests (deterministic paths) | **No** — local graph walker |
| Golden conversation tests (generative orchestration) | Yes — **optional tier** |
| Gated publish to Dataverse | Yes — **optional tier**, demoed as a dry run |

Everything in the §1 demo runs offline against fixture YAML. The tenant tiers are built only
if a free environment survives Sprint 0's check, and their absence costs the demo nothing.

## 3. Component map

```
  .mcs.yml files
       │
       ▼
  parse/      YAML → typed AST  (schema from skills-for-copilot-studio, vendored + pinned)
       │
       ▼
  graph/      AgentGraph: topics, triggers, actions, variables, knowledge,
              edges (redirect, condition branch, fallback)
       │
       ├──▶ rules/     static analysis  ──┐
       ├──▶ diff/      graph A vs graph B ─┼──▶ report/  findings (JSON + markdown)
       └──▶ convo/     deterministic walker┘              │
                       + golden transcripts               │
                                                          ▼
                            cli/  `mcs-guard check | diff | test | explain`
                                                          │
                            action/  GitHub Action: PR comment, exit code,
                                     gated publish job
```

## 4. The rule set

Schema validation is Microsoft's job and we do not duplicate it. Every rule here is a
**behavioural** defect their validator cannot see.

| Rule | Severity | What it catches |
|---|---|---|
| `unreachable-topic` | block | No trigger and no inbound redirect. The classic regeneration casualty. |
| `read-before-assign` | block | A variable is read on some path where nothing assigned it. Path-sensitive, reported with the path. |
| `undefined-variable` | block | Referenced, never declared anywhere. |
| `missing-connector-input` | block | Action omits a required input for its connector. |
| `unbounded-loop` | block | A redirect cycle with no exit condition. |
| `secret-literal` | block | API key / connection string shaped literal committed in YAML. |
| `routing-ambiguity` | warn | Two topics share or near-share a trigger phrase. |
| `dead-variable` | warn | Assigned, never read. Usually a half-finished regeneration. |
| `unhandled-branch` | warn | A condition with no else and no fallback. |
| `orphaned-knowledge` | warn | Knowledge source referenced by nothing. |

Severity is configurable in `mcs-guard.config.yml`. **Every rule ships with a fixture pair —
one YAML that trips it, one that doesn't — and both are asserted in CI.** A rule with no
failing fixture is not a rule; it's a claim.

## 5. Semantic diff — the actual product

Everything above is a linter, and linters are unremarkable. This is the part worth building.

Input: two `AgentGraph`s (base and head). Output: **behavioural deltas**.

| Delta | Example |
|---|---|
| Reachability change | `RefundRequest` was reachable, now isn't |
| New/removed entry point | A trigger phrase was added to a topic |
| Dataflow change | `orderId` newly read before assignment on a specific path |
| Routing change | Two topics now collide on a phrase |
| Coverage change | A golden conversation's path no longer exists |
| Surface change | A connector action's inputs changed |

Explicitly **not** reported: reordered keys, reformatted YAML, renamed internal IDs where
the graph is isomorphic. Suppressing noise is half the value — a tool that flags everything
gets muted, and a muted tool is worse than none.

The comparison is on the graph, not the text. That's the whole idea, and it's the thing to
be able to explain cold.

## 6. Golden conversation tests

Declarative transcripts:

```yaml
name: refund happy path
turns:
  - user: "I want to return my order"
    expect_topic: ReturnsIntake
  - user: "12345"
    expect_variable: { orderId: "12345" }
    expect_topic: LookupOrder
```

Run by a **deterministic graph walker** — no LLM, no tenant, no network. Trigger phrases are
matched by the configured strategy; the walker follows edges and evaluates conditions over
the variable state it's tracking.

> **The honest boundary, stated in the README and in the demo:** this covers *deterministic*
> routing. Where Copilot Studio hands control to generative orchestration, the walker marks
> the path `unverifiable` rather than guessing. Reporting a known-unknown is the correct
> behaviour; pretending to simulate an LLM would be a lie in a test harness, which is the
> worst possible place for one.

Optional live tier replays the same transcripts against a real agent, if a tenant exists.

## 7. Repository layout

```
src/parse/       YAML → typed AST; vendored + pinned schema
src/graph/       AgentGraph construction, traversal, path enumeration
src/rules/       one file per rule, each with its fixture pair
src/diff/        graph comparison, delta classification, noise suppression
src/convo/       deterministic walker, transcript runner
src/report/      finding model, markdown + JSON renderers, PR comment format
src/cli/         check | diff | test | explain
action/          GitHub Action wrapper (composite + dist)
fixtures/        agent fixtures: clean, plus one per rule
examples/        a realistic demo agent + the "AI regenerated it" branch
.github/         this repo's own CI, and the reference workflow users copy
docs/            ADRs, interview stories, rule reference
```

## 8. Testing

| Layer | What | CI |
|---|---|---|
| Unit | Parser handles every `kind` in the vendored schema | yes |
| **Rule** | Each rule: fixture that trips it, fixture that doesn't. **Both required.** | yes |
| **Diff** | Known graph pairs → expected delta set | yes |
| **Noise** | Reformatted-but-equivalent YAML → **zero findings** | yes |
| Walker | Transcripts over fixture agents, incl. an `unverifiable` case | yes |
| Action | The Action runs against `examples/` in this repo's own CI | yes |

Row 4 is the credibility test. If cosmetic reformatting produces findings, the tool is
noise and nobody will keep it in their pipeline.

## 9. Known risks

| Risk | Mitigation |
|---|---|
| The `.mcs.yml` schema shifts under us | Vendor and pin it; `parse/` is the only package that touches it. An unknown `kind` degrades to a warning, never a crash. |
| Rules produce false positives and the tool gets muted | Every rule needs a passing fixture too. Severity configurable. Ship few good rules, not many mediocre ones. |
| No accessible Copilot Studio tenant | Sprint 0 checks this. Core value needs none (§2); tenant tiers are optional by design. |
| It's "just a linter" | The semantic diff is the answer, and it's what the demo leads with. If Sprint 1 has to be cut, cut rules, not the diff. |
| Scope creep toward a Power Platform ALM product | No solution packaging, no environment management, no admin APIs. Two sprints. |
