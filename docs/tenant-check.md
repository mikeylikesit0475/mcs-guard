# Copilot Studio Tenant Check — Sprint 0 Verdict

> Owner: architect
> Date: 2026-08-02

## Question
Is a free Copilot Studio environment obtainable for integration testing and live tenant demo features?

## Assessment
1. **Power Platform Developer Plan**: Available for free, provides a developer environment with Dataverse and Copilot Studio capabilities.
2. **Copilot Credits**: Metered pooled credits apply at tenant level. While initial trial credits are provisioned, credit volume is finite and subject to tenant expiration policies.

## Verdict
**Proceed with Offline-First Architecture (ADR-002).**

All primary capabilities of `mcs-guard`:
- YAML parsing & typed AST construction
- Agent Graph construction and traversal
- Static analysis and behavioural defect detection (7 rules)
- Semantic graph diffing & delta reporting
- Deterministic golden conversation transcript walking

operate **100% offline** without needing a live Copilot Studio tenant or credit pool.

Tenant-dependent publishing and live replay remain optional secondary tiers, tested via dry-run simulation in CI workflows.
