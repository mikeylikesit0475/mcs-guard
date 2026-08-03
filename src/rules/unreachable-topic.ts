import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class UnreachableTopicRule implements Rule {
  id = 'unreachable-topic';
  description = 'Detects topics that are unreachable via any conversation path';
  severity: Severity = Severity.ERROR;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // Find all topic nodes
    const topicNodes: Map<NodeId, { id: NodeId; metadata: Record<string, unknown> }> = new Map();
    for (const [id, node] of graph.nodes) {
      if (node.type === NodeType.TOPIC) {
        topicNodes.set(id, { id, metadata: node.metadata });
      }
    }

    if (topicNodes.size === 0) {
      return findings;
    }

    // Find entry topics: topics that have at least one trigger of kind 'OnRecognizedIntent'
    const entryTopics = new Set<NodeId>();
    for (const [id, node] of graph.nodes) {
      if (node.type === NodeType.TRIGGER && node.metadata.kind === 'OnRecognizedIntent') {
        // Find the topic that owns this trigger (edge from topic to trigger)
        const incomingEdge = graph.edges.find(e => e.to === id && e.type === 'trigger');
        if (incomingEdge) {
          entryTopics.add(incomingEdge.from);
        }
      }
    }

    // If no entry topics found, assume all topics are entry points (fallback)
    if (entryTopics.size === 0) {
      for (const [id] of topicNodes) {
        entryTopics.add(id);
      }
    }

    // Perform BFS from each entry topic to find all reachable topics
    const reachableTopics = new Set<NodeId>();
    const visited = new Set<NodeId>();
    const queue: NodeId[] = [];

    for (const entryTopic of entryTopics) {
      queue.push(entryTopic);
      visited.add(entryTopic);
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (topicNodes.has(current)) {
        reachableTopics.add(current);
      }

      // Find outgoing edges from current node
      const outgoingEdges = graph.edges.filter(e => e.from === current);
      for (const edge of outgoingEdges) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }

    // Check for unreachable topics
    for (const [id] of topicNodes) {
      if (!reachableTopics.has(id)) {
        findings.push({
          ruleId: this.id,
          severity: this.severity,
          message: `Topic '${id}' is unreachable`,
          nodeId: id,
        });
      }
    }
    return findings;
  }
}