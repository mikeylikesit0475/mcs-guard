# Interview Story — Building the Gate, Not the Generator

## Scenario / Context
When Microsoft published `skills-for-copilot-studio` allowing LLMs to auto-generate Copilot Studio agent YAML from prompt specs, standard authoring became 20× faster. However, pull requests containing 800+ lines of regenerated YAML quickly became humanly unreviewable.

## Action Taken
Instead of building another agent authoring/generation tool, I built `mcs-guard` — an automated validation gate. It parses Copilot Studio YAML into an in-memory `AgentGraph`, runs graph-based behavioural rules (reachability, dataflow, routing ambiguities), and diffs agent behavior across PR revisions instead of textual YAML diffs.

## Outcome & Impact
- Enabled automated CI gating on Copilot Studio agent pull requests.
- Blocked invalid regressions (e.g. unreachable topics, read-before-assign variable defects) before deployment.
- Completely offline execution with zero metered credit consumption.
