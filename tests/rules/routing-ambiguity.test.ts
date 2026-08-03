import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../../src/parse';
import { AgentGraphBuilder } from '../../src/graph/builder';
import { RoutingAmbiguityRule } from '../../src/rules/routing-ambiguity';
import * as path from 'path';

describe('RoutingAmbiguityRule', () => {
  test('should detect routing ambiguity when two topics share the same trigger phrase', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/routing-ambiguity/routing-ambiguity-fail.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new RoutingAmbiguityRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(1);
    expect(findings[0].ruleId).toBe('routing-ambiguity');
    expect(findings[0].severity).toBe('warning');
  });

  test('should not detect routing ambiguity when topics have different trigger phrases', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/routing-ambiguity/routing-ambiguity-pass.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new RoutingAmbiguityRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(0);
  });
});