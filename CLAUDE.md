# Working agreement for AI assistants in this repo

Read [`ARCHITECTURE.md`](ARCHITECTURE.md) before writing code. It is the contract.
[`DECISIONS.md`](DECISIONS.md) explains *why*. Supersede an ADR in writing rather than
diverging from it quietly.

## Non-negotiables

1. **This repo is the gate, not the generator.** Do not add agent-authoring features. If you
   find yourself generating `.mcs.yml` instead of validating it, you've built the wrong
   project. ADR-001.
2. **Nothing in the critical path requires a Copilot Studio tenant.** Parse, graph, lint,
   diff and deterministic conversation tests are offline. Tenant features are optional tiers
   only. ADR-002.
3. **The semantic diff is the product.** If a sprint overruns, cut rules — never the diff.
   ADR-003.
4. **Reformatted-equivalent YAML must produce zero findings**, and the test asserting it
   stays green. ADR-004.
5. **Every rule ships with two fixtures** — one that trips it, one that doesn't. A rule
   without a passing fixture does not merge. ADR-005.
6. **Do not reimplement Microsoft's schema validation.** Unknown `kind`, duplicate IDs,
   missing required fields, Power Fx prefixes — all theirs. Every rule here is behavioural.
   ADR-006.
7. **The walker never simulates generative routing.** Mark it `unverifiable`. ADR-007.

## Conventions

- The vendored schema lives in one place and only `src/parse/` touches it. Record its source
  commit hash. An unknown `kind` degrades to a warning — **never crash on unfamiliar input**,
  because the format will move.
- Findings are structured objects rendered late. Never build markdown inside a rule.
- Path enumeration over the graph needs a visited set and a depth cap from the first commit,
  not after the first infinite loop.
- This repo runs its own GitHub Action against `examples/` in its own CI. If the Action
  breaks, this repo's CI goes red — keep it that way, it's the best integration test there is.
- Exit codes are part of the contract: non-zero on any blocking finding.
- eslint + `tsc --noEmit` are gates.

## Scope

Two sprints, ~66h. **No solution/ALM packaging, no environment management, no admin APIs, no
auto-fix.** See the parking lot in `BACKLOG.md`. This is the portfolio's smallest program on
purpose — under the publish-when-finished rule, crossing the finish line is the whole point.

## Environment notes

- Nothing here needs the GPU, ROCm, or the NPU. It's a TypeScript static-analysis tool. Do
  not add an ML dependency.
- The `examples/` demo agent matters as much as the code. An unconvincing demo agent makes
  an 800-line diff look reviewable and the entire premise collapses. Budget for it (0.4).

## Working rhythm

Sprints and timeboxes are in `BACKLOG.md`. The overrun risk is 0.5 (path enumeration) and
the cut order for Sprint 1 is written down — follow it rather than improvising. **Say when an
item is going to blow its box; don't absorb it.** Each sprint ends with an interview story in
`docs/interview-stories/`.
