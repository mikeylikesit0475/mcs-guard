# mcs-guard

Behavioural validation for Copilot Studio agents.

![PR comment example](docs/pr-comment-example.png) <!-- TODO: add actual screenshot -->

## Overview

mcs-guard parses Copilot Studio agent YAML, builds a behavioural graph, and runs rules to detect issues like unreachable topics, reads-before-assignment, and undefined variables. It also provides a semantic diff to show behavioural changes between versions.

## Features

- **Parsing**: Converts `.mcs.yml` into a typed AST.
- **Graph building**: Constructs an agent graph with topics, triggers, actions, and variables.
- **Rules**: Detects behavioural defects (unreachable topics, read-before-assign, etc.).
- **Diff**: Compares two agent versions and reports behavioural changes.
- **Transcript testing**: Validates the agent against conversation transcripts.
- **CLI**: `mcs-guard check` and `mcs-guard explain`.
- **GitHub Action**: Automatically comments on PRs and can gate publishing.

## Installation

```bash
npm install -g mcs-guard
```

Or use npx:

```bash
npx mcs-guard check agent.yml
```

## Usage

### Check an agent

```bash
mcs-guard check agent.yml
```

Outputs a markdown report of findings. Use `--format json` for JSON output.

### Explain a finding

```bash
mcs-guard explain agent.yml <topic-id>
```

Shows the reachability path(s) to a topic from entry points.

## Rules

| Rule | Severity | Description |
|------|----------|-------------|
| unreachable-topic | error | No trigger and no inbound redirect. |
| read-before-assign | error | Variable read before assignment on a path. |
| undefined-variable | error | Variable referenced but never declared. |
| unbounded-loop | error | A redirect cycle with no exit condition. |
| secret-literal | error | API key/connection string literal in YAML. |
| routing-ambiguity | warning | Two topics share or near-share a trigger phrase. |
| dead-variable | warning | Assigned but never read. |
| unhandled-branch | warning | A condition with no else and no fallback. |
| orphaned-knowledge | warning | Knowledge source referenced by nothing. |

## Development

- `npm run build` - compile TypeScript
- `npm test` - run tests
- `npm run lint` - lint source
- `npm run fix` - fix lint errors

## CI / GitHub Action

This repository includes a GitHub Action that runs `mcs-guard check` on pull requests and posts a comment with the results.

See `action/` for the action metadata and `.github/workflows/` for the example workflow.

To use in your own repository, copy the workflow file and adjust as needed.

## License

MIT