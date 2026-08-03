import { parseAgentYaml, extractTopics } from '../parse';
import { AgentGraphBuilder } from '../graph/builder';
import { UnreachableTopicRule } from '../rules/unreachable-topic';
import { ReadBeforeAssignRule } from '../rules/read-before-assign';
import { UndefinedVariableRule } from '../rules/undefined-variable';
import { RuleEngine } from '../rules/engine';
import { NodeType } from '../graph/types';

interface BehaviouralMetrics {
  entryPoints: Set<string>; // topic IDs that have an OnRecognizedIntent trigger
  reachableFrom: Map<string, Set<string>>; // entryPoint -> set of reachable topic IDs
  definedVariables: Set<string>;
  referencedVariables: Set<string>;
  undefinedVariables: Set<string>;
  readBeforeAssignVariables: Set<string>;
  triggerPhrases: Map<string, Set<string>>; // topicID -> set of trigger phrases (intent values)
}

/**
 * Extract behavioural metrics from an agent file.
 */
async function extractMetrics(filePath: string): Promise<BehaviouralMetrics> {
  const agent = await parseAgentYaml({ filePath });
  const topics = extractTopics(agent);
  const builder = new AgentGraphBuilder();
  const graph = builder.build(topics);

  const metrics: BehaviouralMetrics = {
    entryPoints: new Set(),
    reachableFrom: new Map(),
    definedVariables: new Set(),
    referencedVariables: new Set(),
    undefinedVariables: new Set(),
    readBeforeAssignVariables: new Set(),
    triggerPhrases: new Map(),
  };

  // Identify entry points: look for triggers of kind OnRecognizedIntent, then find the topic that points to them
  for (const [nodeId, node] of graph.nodes) {
    if (node.type === NodeType.TRIGGER && node.metadata.kind === 'OnRecognizedIntent') {
      // Find the topic that has an edge to this trigger node (edge type 'trigger')
      const incomingEdges = [...graph.edges].filter(e => e.to === nodeId && e.type === 'trigger');
      if (incomingEdges.length > 0) {
        // There should be exactly one incoming edge from a topic
        const topicId = incomingEdges[0].from;
        metrics.entryPoints.add(topicId);
        
        // Extract the trigger phrase (intent value)
        const intent = node.metadata.intent;
        if (intent && typeof intent === 'object' && 'value' in intent) {
          const triggerPhrase = intent.value;
          // Add this trigger phrase to the topic's set
          let triggerSet = metrics.triggerPhrases.get(topicId);
          if (!triggerSet) {
            triggerSet = new Set<string>();
            metrics.triggerPhrases.set(topicId, triggerSet);
          }
          triggerSet.add(triggerPhrase);
        }
      }
    }
  }

  // Compute reachable topics from each entry point
  for (const entryPoint of metrics.entryPoints) {
    const visited = new Set<string>();
    const queue: string[] = [entryPoint];
    visited.add(entryPoint);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (graph.nodes.get(current)?.type === 'TOPIC') {
        // We found a topic, add it to the reachable set for this entry point
        const reachableSet = metrics.reachableFrom.get(entryPoint) || new Set<string>();
        reachableSet.add(current);
        metrics.reachableFrom.set(entryPoint, reachableSet);
      }

      // Traverse outgoing edges
      const outgoingEdges = [...graph.edges].filter(e => e.from === current);
      for (const edge of outgoingEdges) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }
  }

  // Collect defined and referenced variables
  for (const [, node] of graph.nodes) {
    if (node.type === NodeType.ACTION) {
      const action = node.metadata.action;
      if (action) {
        // Defined variables: SetVariable and Question actions
        if (action.kind === 'SetVariable' || action.kind === 'Question') {
          if (action.variableName) {
            metrics.definedVariables.add(action.variableName);
          }
        }

        // Referenced variables: in SendActivity.text, Question.text, Question.options
        if (action.kind === 'SendActivity' && typeof action.text === 'string') {
          const refs = extractVariableNames(action.text);
          refs.forEach(v => {
            metrics.referencedVariables.add(v);
          });
        }
        if (action.kind === 'Question' && typeof action.text === 'string') {
          const refs = extractVariableNames(action.text);
          refs.forEach(v => {
            metrics.referencedVariables.add(v);
          });
        }
        if (action.kind === 'Question' && Array.isArray(action.options)) {
          for (const option of action.options) {
            if (typeof option === 'string') {
              const refs = extractVariableNames(option);
              refs.forEach(v => {
                metrics.referencedVariables.add(v);
              });
            }
          }
        }
      }
    }
  }

  // Compute undefined variables: referenced but not defined
  for (const varName of metrics.referencedVariables) {
    if (!metrics.definedVariables.has(varName)) {
      metrics.undefinedVariables.add(varName);
    }
  }

  // Run rules to get read-before-assign and undefined variable findings
  // We'll reuse the rules we already have, but we need to run them on the graph.
  const engine = new RuleEngine();
  engine.addRule(new UnreachableTopicRule()); // we don't need this for metrics, but we have to add it to run the others? Actually, we can run only the ones we need.
  engine.addRule(new ReadBeforeAssignRule());
  engine.addRule(new UndefinedVariableRule());

  const findings = engine.runAll(graph);

  // Extract variables from findings
  for (const finding of findings) {
    if (finding.ruleId === 'read-before-assign') {
      // Extract variable name from message: "Variable 'userInput' is read before being assigned"
      const match = finding.message.match(/Variable '([^']+)' is read before being assigned/);
      if (match) {
        metrics.readBeforeAssignVariables.add(match[1]);
      }
    }
    if (finding.ruleId === 'undefined-variable') {
      // Extract variable name from message: "Variable 'undeclaredVar' is referenced but never declared"
      const match = finding.message.match(/Variable '([^']+)' is referenced but never declared/);
      if (match) {
        // We already computed undefinedVariables, but we can add it here too for consistency
        metrics.undefinedVariables.add(match[1]);
      }
    }
  }

  return metrics;
}

/**
 * Extract variable names from a string using the pattern ${variableName}
 */
function extractVariableNames(text: string): string[] {
  const matches = text.match(/\$\{([^}]+)\}/g);
  if (!matches) return [];
  return matches.map(m => m.slice(2, -1)); // Remove ${ and }
}

/**
 * Compare two sets and return the added and removed items.
 */
function compareSets<T>(before: Set<T>, after: Set<T>): { added: T[]; removed: T[] } {
  const added: T[] = [];
  const removed: T[] = [];
  for (const item of after) {
    if (!before.has(item)) {
      added.push(item);
    }
  }
  for (const item of before) {
    if (!after.has(item)) {
      removed.push(item);
    }
  }
  return { added, removed };
}

/**
 * Compare two maps of sets (key -> set of values) and return changes.
 */
function compareMapOfSets<K>(before: Map<K, Set<string>>, after: Map<K, Set<string>>): {
  added: { key: K; values: string[] }[];
  removed: { key: K; values: string[] }[];
  changed: { key: K; added: string[]; removed: string[] }[];
} {
  const added: { key: K; values: string[] }[] = [];
  const removed: { key: K; values: string[] }[] = [];
  const changed: { key: K; added: string[]; removed: string[] }[] = [];

  // Check for added or changed keys in after
  for (const [key, afterSet] of after) {
    const beforeSet = before.get(key);
    if (beforeSet === undefined) {
      // Key is new
      added.push({ key, values: Array.from(afterSet) });
    } else {
      // Key exists in both, compare the sets
      const { added: addedVals, removed: removedVals } = compareSets(beforeSet, afterSet);
      if (addedVals.length > 0 || removedVals.length > 0) {
        changed.push({ key, added: addedVals, removed: removedVals });
      }
    }
  }

  // Check for removed keys (in before but not in after)
  for (const [key, beforeSet] of before) {
    if (!after.has(key)) {
      removed.push({ key, values: Array.from(beforeSet) });
    }
  }

  return { added, removed, changed };
}

/**
 * Compute behavioural deltas between two agents.
 */
export async function computeBehaviouralDeltas(
  beforePath: string,
  afterPath: string
): Promise<Array<{ type: string; description: string; severity: 'blocking' | 'warning' }>> {
  const [beforeMetrics, afterMetrics] = await Promise.all([
    extractMetrics(beforePath),
    extractMetrics(afterPath),
  ]);

  const deltas: Array<{ type: string; description: string; severity: 'blocking' | 'warning' }> = [];

  // 1. Entry point changes (new/removed entry point)
  const { added: addedEntryPoints, removed: removedEntryPoints } = compareSets(
    beforeMetrics.entryPoints,
    afterMetrics.entryPoints
  );
  for (const ep of addedEntryPoints) {
    deltas.push({
      type: 'entry-point-change',
      description: `New entry point: topic '${ep}'`,
      severity: 'warning', // New entry point is not necessarily blocking, but could be a change in behaviour
    });
  }
  for (const ep of removedEntryPoints) {
    deltas.push({
      type: 'entry-point-change',
      description: `Removed entry point: topic '${ep}'`,
      severity: 'warning',
    });
  }

  // 2. Reachability changes
  // For each entry point that exists in both, compare the reachable sets
  for (const ep of beforeMetrics.entryPoints) {
    if (afterMetrics.entryPoints.has(ep)) {
      const beforeReachable = beforeMetrics.reachableFrom.get(ep) || new Set();
      const afterReachable = afterMetrics.reachableFrom.get(ep) || new Set();
      const { added: addedReachable, removed: removedReachable } = compareSets(beforeReachable, afterReachable);
      if (addedReachable.length > 0 || removedReachable.length > 0) {
        const addedStr = addedReachable.length > 0 ? `+${addedReachable.join(', ')}` : '';
        const removedStr = removedReachable.length > 0 ? `-${removedReachable.join(', ')}` : '';
        const changeStr = [addedStr, removedStr].filter(s => s.length > 0).join(' ');
        deltas.push({
          type: 'reachability-change',
          description: `Reachability change from entry point '${ep}': ${changeStr}`,
          severity: 'blocking', // Reachability changes are often blocking
        });
      }
    }
  }
  // Also consider entry points that were added or removed (their reachability is implicitly changed)
  // For a new entry point, we now have reachability from that point
  for (const ep of addedEntryPoints) {
    const afterReachable = afterMetrics.reachableFrom.get(ep) || new Set();
    if (afterReachable.size > 0) {
      deltas.push({
        type: 'reachability-change',
        description: `New entry point '${ep}' can reach: ${Array.from(afterReachable).join(', ')}`,
        severity: 'warning',
      });
    }
  }
  for (const ep of removedEntryPoints) {
    const beforeReachable = beforeMetrics.reachableFrom.get(ep) || new Set();
    if (beforeReachable.size > 0) {
      deltas.push({
        type: 'reachability-change',
        description: `Removed entry point '${ep}' could reach: ${Array.from(beforeReachable).join(', ')}`,
        severity: 'warning',
      });
    }
  }

  // 3. Dataflow changes: undefined variables
  const { added: addedUndefined, removed: removedUndefined } = compareSets(
    beforeMetrics.undefinedVariables,
    afterMetrics.undefinedVariables
  );
  for (const v of addedUndefined) {
    deltas.push({
      type: 'dataflow-change',
      description: `New undefined variable: '${v}'`,
      severity: 'blocking', // Undefined variables are blocking
    });
  }
  for (const v of removedUndefined) {
    deltas.push({
      type: 'dataflow-change',
      description: `Variable '${v}' is no longer undefined`,
      severity: 'warning', // Fixed an undefined variable is good, but still a change
    });
  }

  // 4. Dataflow changes: read-before-assign variables
  const { added: addedRBA, removed: removedRBA } = compareSets(
    beforeMetrics.readBeforeAssignVariables,
    afterMetrics.readBeforeAssignVariables
  );
  for (const v of addedRBA) {
    deltas.push({
      type: 'dataflow-change',
      description: `Variable '${v}' is now read before being assigned`,
      severity: 'blocking',
    });
  }
  for (const v of removedRBA) {
    deltas.push({
      type: 'dataflow-change',
      description: `Variable '${v}' is no longer read before being assigned`,
      severity: 'warning',
    });
  }

  // 5. Routing changes: trigger phrases per topic
  const { added: addedTopicPhrases, removed: removedTopicPhrases, changed: changedTopicPhrases } =
    compareMapOfSets(beforeMetrics.triggerPhrases, afterMetrics.triggerPhrases);
  for (const { key, values } of addedTopicPhrases) {
    deltas.push({
      type: 'routing-change',
      description: `Topic '${key}' gained trigger phrases: ${values.join(', ')}`,
      severity: 'warning',
    });
  }
  for (const { key, values } of removedTopicPhrases) {
    deltas.push({
      type: 'routing-change',
      description: `Topic '${key}' lost trigger phrases: ${values.join(', ')}`,
      severity: 'warning',
    });
  }
  for (const { key, added: addedVals, removed: removedVals } of changedTopicPhrases) {
    const addedStr = addedVals.length > 0 ? `+${addedVals.join(', ')}` : '';
    const removedStr = removedVals.length > 0 ? `-${removedVals.join(', ')}` : '';
    const changeStr = [addedStr, removedStr].filter(s => s.length > 0).join(' ');
    deltas.push({
      type: 'reachability-change',
      description: `Trigger phrases for topic '${key}' changed: ${changeStr}`,
      severity: 'warning',
    });
  }

  return deltas;
}