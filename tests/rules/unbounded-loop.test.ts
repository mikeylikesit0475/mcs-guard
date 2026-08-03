import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../../src/parse';
import { AgentGraphBuilder } from '../../src/graph/builder';
import { UnboundedLoopRule } from '../../src/rules/unbounded-loop';
import * as path from 'path';

describe('UnboundedLoopRule', () => {
  test('should detect unbounded loop', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/unbounded-loop/unbounded-loop-fail.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new UnboundedLoopRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(1);
    expect(findings[0].ruleId).toBe('unbounded-loop');
    expect(findings[0].severity).toBe('error');
  });

  test('should not detect unbounded loop when there is an exit', async () => {
    const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../../fixtures/unbounded-loop/unbounded-loop-pass.mcs.yml') });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);
    const rule = new UnboundedLoopRule();
    const findings = rule.run(graph);
    expect(findings.length).toBe(0);
  });
});