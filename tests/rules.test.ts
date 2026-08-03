import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../src/parse';
import { AgentGraphBuilder } from '../src/graph/builder';
import { UnreachableTopicRule } from '../src/rules/unreachable-topic';
import { ReadBeforeAssignRule } from '../src/rules/read-before-assign';
import { UndefinedVariableRule } from '../src/rules/undefined-variable';
import * as path from 'path';

describe('Rules', () => {
  describe('unreachable-topic', () => {
    test('should detect unreachable topic', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/unreachable-topic/unreachable-topic-fail.mcs.yml') });
      const topics = extractTopics(agent);
      console.log('DEBUG: Extracted topics:', topics);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      console.log('DEBUG: Nodes in graph:', Array.from(graph.nodes.keys()));
      console.log('DEBUG: Node types:', Array.from(graph.nodes.values()).map(n => n.type));
      const rule = new UnreachableTopicRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(1);
      expect(findings[0].ruleId).toBe('unreachable-topic');
    });

    test('should not detect unreachable topic when it is reachable', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/unreachable-topic/unreachable-topic-pass.mcs.yml') });
      const topics = extractTopics(agent);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      const rule = new UnreachableTopicRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(0);
    });
  });

  describe('read-before-assign', () => {
    test('should detect read-before-assign', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/read-before-assign/read-before-assign-fail.mcs.yml') });
      const topics = extractTopics(agent);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      const rule = new ReadBeforeAssignRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(1);
      expect(findings[0].ruleId).toBe('read-before-assign');
    });

    test('should not detect read-before-assign when variable is assigned before read', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/read-before-assign/read-before-assign-pass.mcs.yml') });
      const topics = extractTopics(agent);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      const rule = new ReadBeforeAssignRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(0);
    });
  });

  describe('undefined-variable', () => {
    test('should detect undefined variable', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/undefined-variable/undefined-variable-fail.mcs.yml') });
      const topics = extractTopics(agent);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      const rule = new UndefinedVariableRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(1);
      expect(findings[0].ruleId).toBe('undefined-variable');
    });

    test('should not detect undefined variable when all variables are declared', async () => {
      const agent = await parseAgentYaml({ filePath: path.join(__dirname, '../fixtures/undefined-variable/undefined-variable-pass.mcs.yml') });
      const topics = extractTopics(agent);
      const builder = new AgentGraphBuilder();
      const graph = builder.build(topics);
      const rule = new UndefinedVariableRule();
      const findings = rule.run(graph);
      expect(findings.length).toBe(0);
    });
  });
});