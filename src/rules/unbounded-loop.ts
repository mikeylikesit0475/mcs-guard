import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class UnboundedLoopRule implements Rule {
  id = 'unbounded-loop';
  description = 'Detects unbounded loops (redirect cycles with no exit condition)';
  severity: Severity = Severity.ERROR;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // Build a mapping from action nodes to their topic
    const actionToTopic = new Map<NodeId, NodeId>();
    
    // For each action node, find its topic by traversing backwards
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        let current: NodeId | null = nodeId;
        const visited = new Set<NodeId>();
        
        while (current !== null && !visited.has(current)) {
          visited.add(current);
          
          // Look for incoming edges of type 'sequence' or 'trigger'
          const incomingEdges = [...graph.edges].filter(
            e => e.to === current && (e.type === 'sequence' || e.type === 'trigger')
          );
          
          if (incomingEdges.length === 0) {
            // No incoming edge - this shouldn't happen for a valid action
            break;
          }
          
          // Take the first incoming edge (there should be exactly one)
          const prev = incomingEdges[0].from;
          const prevNode = graph.nodes.get(prev);
          
          if (prevNode?.type === NodeType.TOPIC) {
            // Found the topic
            actionToTopic.set(nodeId, prev);
            break;
          } else if (prevNode?.type === NodeType.TRIGGER) {
            // We're at a trigger, need to go to the topic that points to this trigger
            const triggerIncomingEdges = [...graph.edges].filter(
              e => e.to === prev && e.type === 'trigger'
            );
            if (triggerIncomingEdges.length > 0) {
              const topicFromTrigger = triggerIncomingEdges[0].from;
              actionToTopic.set(nodeId, topicFromTrigger);
              break;
            } else {
              // This shouldn't happen in a valid graph
              break;
            }
          } else {
            // Continue up the chain (another action or other node type)
            current = prev;
          }
        }
      }
    }

    // Build topic-to-topic edges via GotoActions
    const topicEdges = new Map<string, Set<string>>(); // sourceTopic -> set of targetTopics
    
    // Initialize all topics with empty sets
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.TOPIC) {
        topicEdges.set(nodeId, new Set<string>());
      }
    }
    
    // Add edges from topics to topics via GotoActions
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION && 
          node.metadata.action && 
          node.metadata.action.kind === 'GotoAction' &&
          node.metadata.action.targetId) {
        
        const action = node.metadata.action;
        const sourceTopic = actionToTopic.get(nodeId);
        const targetTopic = action.targetId;
        
        if (sourceTopic && targetTopic) {
          if (!topicEdges.has(sourceTopic)) {
            topicEdges.set(sourceTopic, new Set<string>());
          }
          topicEdges.get(sourceTopic)!.add(targetTopic);
        }
      }
    }

    // Get all topics
    const allTopics = new Set<string>();
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.TOPIC) {
        allTopics.add(nodeId);
      }
    }
    
    // Ensure all topics are in the edges map
    for (const topic of allTopics) {
      if (!topicEdges.has(topic)) {
        topicEdges.set(topic, new Set<string>());
      }
    }

    // Find strongly connected components (SCCs) using Tarjan's algorithm
    const index = new Map<string, number>();
    const lowlink = new Map<string, number>();
    const onStack = new Set<string>();
    const stack: string[] = [];
    let indexCounter = 0;
    const sccs: string[][] = [];

    function strongconnect(v: string) {
      index.set(v, indexCounter);
      lowlink.set(v, indexCounter);
      indexCounter++;
      stack.push(v);
      onStack.add(v);

      // Consider successors of v
      const neighbors = topicEdges.get(v) || new Set<string>();
      for (const w of neighbors) {
        if (!index.has(w)) {
          // Successor w has not been visited; recurse on it
          strongconnect(w);
          lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
        } else if (onStack.has(w)) {
          // Successor w is in stack and hence in the current SCC
          lowlink.set(v, Math.min(lowlink.get(v)!, index.get(w)!));
        }
      }

      // If v is a root node, pop the stack and generate an SCC
      if (lowlink.get(v) === index.get(v)) {
        const scc: string[] = [];
        let w: string;
        do {
          w = stack.pop()!;
          onStack.delete(w);
          scc.push(w);
        } while (w !== v);
        sccs.push(scc);
      }
    }

    for (const v of allTopics) {
      if (!index.has(v)) {
        strongconnect(v);
      }
    }

    // Check each SCC for unbounded loops
    for (const scc of sccs) {
      // Check if the SCC has a cycle: either more than one node, or a single node with a self-loop
      let hasCycle = false;
      if (scc.length > 1) {
        hasCycle = true;
      } else {
        // Single node: check for a self-loop (edge from the node to itself)
        const node = scc[0];
        const neighbors = topicEdges.get(node) || new Set<string>();
        if (neighbors.has(node)) {
          hasCycle = true;
        }
      }

      if (hasCycle) {
        // Check if this SCC is a sink: no outgoing edges to nodes outside the SCC
        let isSink = true;
        for (const node of scc) {
          const neighbors = topicEdges.get(node) || new Set<string>();
          for (const neighbor of neighbors) {
            if (!scc.includes(neighbor)) {
              isSink = false;
              break;
            }
          }
          if (!isSink) break;
        }

        if (isSink) {
          // Found an unbounded loop (a sink SCC with a cycle)
          const topicList = scc.sort().join(', ');
          findings.push({
            ruleId: this.id,
            severity: this.severity,
            message: `Unbounded loop detected involving topics: ${topicList}`,
            nodeId: scc[0], // Report on the first topic in the SCC
          });
        }
      }
    }

    return findings;
  }
}