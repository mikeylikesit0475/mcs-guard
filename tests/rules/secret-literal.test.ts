import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../../src/parse';
import { AgentGraphBuilder } from '../../src/graph/builder';
import { SecretLiteralRule } from '../../src/rules/secret-literal';
import * as path from 'path';

describe('SecretLiteralRule', () => {
  test('should detect secret literal in string', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/secret-literal/secret-literal-fail.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new SecretLiteralRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(1);
    expect(findings[0].ruleId).toBe('secret-literal');
    expect(findings[0].severity).toBe('error');
  });

  test('should not detect secret literal when no secret is present', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/secret-literal/secret-literal-pass.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new SecretLiteralRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(0);
  });
});