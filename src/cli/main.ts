#!/usr/bin/env node

import { parseAgentYaml, extractTopics } from '../parse';
import { AgentGraphBuilder } from '../graph/builder';
import { UnreachableTopicRule } from '../rules/unreachable-topic';
import { ReadBeforeAssignRule } from '../rules/read-before-assign';
import { UndefinedVariableRule } from '../rules/undefined-variable';
import { UnboundedLoopRule } from '../rules/unbounded-loop';
import { RoutingAmbiguityRule } from '../rules/routing-ambiguity';
import { SecretLiteralRule } from '../rules/secret-literal';
import { DeadVariableRule } from '../rules/dead-variable';
import { computeBehaviouralDeltas } from '../diff/behaviouralDiffer';
import { formatMarkdown, formatJSON } from '../report/formatters';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error('Usage: mcs-guard <command> [args]');
    console.error('Commands:');
    console.error('  check <agent-file.yml> [--format json|markdown]');
    console.error('  diff <base-agent.yml> <head-agent.yml>');
    console.error('  explain [<agent-file.yml>] <topic-id>');
    process.exit(1);
  }

  const command = args[0];

  if (command === 'check') {
    if (args.length < 2) {
      console.error('Error: Missing agent file path for check command.');
      process.exit(1);
    }
    const filePath = args[1];
    let format: 'json' | 'markdown' = 'markdown';

    for (let i = 2; i < args.length; i++) {
      const arg = args[i];
      if (arg === '--format') {
        i++;
        if (i >= args.length) {
          console.error('Error: --format requires an argument (json or markdown)');
          process.exit(1);
        }
        const fmt = args[i];
        if (fmt !== 'json' && fmt !== 'markdown') {
          console.error('Error: Invalid format. Use "json" or "markdown"');
          process.exit(1);
        }
        format = fmt as 'json' | 'markdown';
      } else {
        console.error(`Error: Unexpected argument: ${arg}`);
        process.exit(1);
      }
    }

    const resolvedPath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
    const agent = await parseAgentYaml({ filePath: resolvedPath });
    const topics = extractTopics(agent);
    if (topics.length === 0) {
      console.error('Error: No topics found in the agent.');
      process.exit(1);
    }

    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);

    const rules = [
      new UnreachableTopicRule(),
      new ReadBeforeAssignRule(),
      new UndefinedVariableRule(),
      new UnboundedLoopRule(),
      new RoutingAmbiguityRule(),
      new SecretLiteralRule(),
      new DeadVariableRule(),
    ];

    let allFindings: any[] = [];
    for (const rule of rules) {
      const findings = rule.run(graph);
      allFindings = [...allFindings, ...findings];
    }

    let output: string;
    if (format === 'json') {
      output = formatJSON(allFindings);
    } else {
      output = formatMarkdown(allFindings);
    }

    process.stdout.write(output);
    if (!output.endsWith('\n')) {
      process.stdout.write('\n');
    }

    const hasBlockingFindings = allFindings.some(f => f.severity === 'error');
    process.exit(hasBlockingFindings ? 1 : 0);

  } else if (command === 'diff') {
    if (args.length < 3) {
      console.error('Usage: mcs-guard diff <base-agent.yml> <head-agent.yml>');
      process.exit(1);
    }
    const basePath = path.isAbsolute(args[1]) ? args[1] : path.resolve(process.cwd(), args[1]);
    const headPath = path.isAbsolute(args[2]) ? args[2] : path.resolve(process.cwd(), args[2]);

    const deltas = await computeBehaviouralDeltas(basePath, headPath);
    if (deltas.length === 0) {
      console.log('No behavioural deltas detected.');
      process.exit(0);
    }

    const blocking = deltas.filter(d => d.severity === 'blocking').length;
    const warning = deltas.filter(d => d.severity === 'warning').length;

    console.log(`mcs-guard diff: ${deltas.length} behavioural deltas (${blocking} blocking, ${warning} warning)\n`);
    for (const delta of deltas) {
      const icon = delta.severity === 'blocking' ? '✗ BLOCK' : '⚠ WARN ';
      console.log(`${icon}  [${delta.type}] ${delta.description}`);
    }

    const hasBlocking = deltas.some(d => d.severity === 'blocking');
    process.exit(hasBlocking ? 1 : 0);

  } else if (command === 'explain') {
    let filePath: string;
    let topicId: string;

    if (args.length >= 3) {
      filePath = args[1];
      topicId = args[2];
    } else if (args.length === 2) {
      // Default to demo agent if only topic provided
      filePath = 'examples/demo-agent.yml';
      topicId = args[1];
    } else {
      console.error('Usage: mcs-guard explain [<agent-file.yml>] <topic-id>');
      process.exit(1);
    }

    const resolvedPath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);

    if (!fs.existsSync(resolvedPath)) {
      console.error(`Error: File not found: ${resolvedPath}`);
      process.exit(1);
    }

    const agent = await parseAgentYaml({ filePath: resolvedPath });
    const topics = extractTopics(agent);
    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);

    const topicNodes = [...graph.nodes.entries()].filter(
      ([, node]) => node.type === 'TOPIC'
    );

    const targetNode = topicNodes.find(([id]) => id === topicId);
    if (!targetNode) {
      console.error(`Error: Topic "${topicId}" not found in the agent.`);
      process.exit(1);
    }

    const entryPoints = topicNodes.filter(([id]) => {
      return graph.edges.some(edge => edge.from === id && edge.type === 'trigger');
    });

    if (entryPoints.length === 0) {
      console.error('Error: No entry points found in the agent.');
      process.exit(1);
    }

    let foundPath = false;
    for (const [entryPointId] of entryPoints) {
      const paths = graph.findPathsTo(entryPointId, topicId, 10);
      if (paths.length > 0) {
        foundPath = true;
        console.log(`Paths from entry point '${entryPointId}' to topic '${topicId}':`);
        for (const p of paths) {
          console.log('  ' + p.nodes.map((n: string) => String(n)).join(' -> '));
        }
      }
    }

    if (!foundPath) {
      console.log(`No path found from any entry point to topic '${topicId}' (within depth limit).`);
    }

    process.exit(0);

  } else {
    console.error(`Error: Unknown command "${command}". Available commands: check, diff, explain`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error(`Unexpected error: ${err.message || err}`);
  process.exit(1);
});