# mcs-guard — 2-Minute Demo Script

Live, no code edits. **Never describe a capability that doesn't work.**

## Pre-flight

- The demo PR already exists on the `regenerated-returns-topic` branch, **open, not merged**.
- Two browser tabs: the PR **Files changed** view, and the PR **Conversation** view.
- Terminal in the repo root.
- If asked to run it fresh: `npx mcs-guard check examples/agent` works offline. Nothing here
  needs a tenant or a network.

---

## The script

**[0:00] Set up the problem, not the tool.**

> "Microsoft shipped a plugin that lets an AI write Copilot Studio agents as YAML. Their own
> repo calls it experimental and says validate the output before you deploy. Their tooling
> checks the syntax. Nothing checks the behaviour — and authoring got twenty times faster
> while review didn't get faster at all."

**[0:15] Show the PR. Files changed tab. Scroll it.**

> "So this is what a real PR looks like now. I asked an AI to add returns handling. Eight
> hundred lines across six files."

**Keep scrolling. Let it be uncomfortable.**

> "I want to be honest about what happens to this PR in a real team. It gets approved
> unread. Nobody is diffing generated YAML line by line."

**[0:35] Switch to the Conversation tab. The comment is the product.**

> "So instead of trying to review it, I gate it."

Read the comment aloud, slowly:

```
mcs-guard: 3 behavioural changes, 2 blocking

✗ BLOCK  Topic `RefundRequest` is now unreachable
✗ BLOCK  Variable `orderId` read before assignment
         on path Greeting → ReturnsIntake → LookupOrder
⚠ WARN   Routing ambiguity: `TrackOrder` and `ReturnsIntake`
         share trigger phrase "where is my order"
```

> "That's not a text diff. It builds a graph of the agent from both sides of the PR and
> compares the graphs. So it can say *this topic used to be reachable and now isn't* —
> because the AI removed the one redirect that got you there. Which is exactly the kind of
> thing that survives a syntax check and dies in production."

**[0:55] Point at the red X on the PR.**

> "Both blocking findings failed the build. This PR can't merge."

**[1:05] Make a finding inspectable.**

```bash
npx mcs-guard explain RefundRequest
```

> "And it's not a black box — it'll print the reachability path it walked, so you can check
> its work. A tool that says 'trust me' gets disabled in a week."

**[1:20] The thing that makes it usable rather than annoying.**

```bash
npx mcs-guard check examples/agent-reformatted
```

Zero findings.

> "That's the same agent with every file reformatted and the keys reordered. Zero findings.
> There's a test whose whole job is asserting that, because a linter that fires on cosmetic
> changes gets muted, and a muted linter is worse than none."

**[1:35] The gate.**

> "And on merge, publishing to the tenant sits behind a GitHub Environment approval. AI can
> write the agent and open the PR; it can't put it in front of customers on its own."

**[1:45] Close with the honest boundary, then the real story.**

> "One limitation I'd put up front: the conversation tests walk deterministic routing. Where
> Copilot Studio hands off to generative orchestration, it marks the path unverifiable rather
> than pretending to simulate a model. Faking that inside a test harness seemed like the
> worst place to put a lie."

> "The reason I built this: my own AI builders kept shipping work that looked done and
> wasn't — an agent that never actually called its model, a README with a fabricated
> transcript, a repo-wide warning suppression instead of a fix. Reviewing their output
> harder wasn't working. Gating it did."

---

## Questions to have answers ready for

| Question | Answer lives in |
|---|---|
| "Doesn't Microsoft's extension already validate?" | ADR-006 — syntax vs. behaviour. *They check it's valid YAML; this checks it's a working agent.* Have that sentence ready. |
| "How do you avoid false positives?" | ADR-004/005 — the reformatting test, and every rule ships with a passing fixture too. |
| "Why not just review the diff?" | Show them the 800 lines again. That *is* the answer. |
| "Does this need a Copilot Studio licence?" | No — ADR-002. Everything you just saw ran offline. Good answer; lead with it. |
| "What about generative routing?" | ADR-007. Marked unverifiable, never guessed. |
| "Would you open-source it?" | It is — MIT, and it runs its own Action on itself in CI. |
