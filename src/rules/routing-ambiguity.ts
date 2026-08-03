import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class RoutingAmbiguityRule implements Rule {
  id = 'routing-ambiguity';
  description = 'Detects topics that share or near-share a trigger phrase';
  severity: Severity = Severity.WARNING;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // Map from trigger phrase to the list of (triggerId, topicId) pairs
    const phraseToPairs: Map<string, Array<{triggerId: NodeId, topicId: NodeId}>> = new Map();

    // Iterate over all nodes to find triggers of kind OnRecognizedIntent
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.TRIGGER && node.metadata.kind === 'OnRecognizedIntent') {
        // The trigger object is stored in node.metadata.trigger
        const trigger = node.metadata.trigger;
        // Extract the trigger phrase from the intent
        const intent = trigger?.intent;
        let phrase: string | null = null;
        if (typeof intent === 'object' && intent !== null && 'value' in intent && typeof intent.value === 'string') {
          phrase = intent.value;
        }
        if (phrase === null) {
          // Skip if we cannot extract a phrase
          continue;
        }

        // Find the topic that has an edge to this trigger (incoming edge of type 'trigger')
        const incomingEdges = [...graph.edges].filter(e => e.to === nodeId && e.type === 'trigger');
        if (incomingEdges.length > 0) {
          // There should be exactly one incoming edge from a topic
          const topicId = incomingEdges[0].from;
          // Verify that the source node is indeed a topic
          const sourceNode = graph.nodes.get(topicId);
          if (sourceNode && sourceNode.type === NodeType.TOPIC) {
            // Add this (triggerId, topicId) pair to the map for this phrase
            let pairs = phraseToPairs.get(phrase);
            if (!pairs) {
              pairs = [];
              phraseToPairs.set(phrase, pairs);
            }
            pairs.push({triggerId: nodeId, topicId: topicId});
          }
        }
      }
    }

    // Now, for each phrase, check if it is associated with more than one distinct topic
    for (const [phrase, pairs] of phraseToPairs) {
      // Get the set of distinct topic IDs for this phrase
      const topicSet = new Set<string>();
      for (const pair of pairs) {
        topicSet.add(pair.topicId);
      }
      if (topicSet.size > 1) {
        // We have an ambiguity: multiple topics share the same phrase
        const topics = Array.from(topicSet).sort().join(', ');
        const triggers = pairs.map(p => p.triggerId).sort().join(', ');
        findings.push({
          ruleId: this.id,
          severity: this.severity,
          message: `Trigger phrase "${phrase}" is shared by topics: ${topics} (triggers: ${triggers})`,
          nodeId: pairs[0].triggerId, // Report on the first trigger in the list
        });
      }
    }

    return findings;
  }
}