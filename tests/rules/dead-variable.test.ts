import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../../src/parse';
import { AgentGraphBuilder } from '../../src/graph/builder';
import { DeadVariableRule } from '../../src/rules/dead-variable';
import * as path from 'path';

describe('DeadVariableRule', () => {
  test('should detect dead variable (assigned but never read)', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/dead-variable/dead-variable-fail.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new DeadVariableRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(1);
    expect(findings[0].ruleId).toBe('dead-variable');
    expect(findings[0].severity).toBe('warning');
  });

  test('should not detect dead variable when variable is read', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/dead-variable/dead-variable-pass.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new DeadVariableRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(0);
  });
});