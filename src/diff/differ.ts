import { AgentGraph } from '../graph/types';
import { AgentGraphBuilder } from '../graph/builder';
import { parseAgentYaml, extractTopics } from '../parse';

/**
 * Compare two agent graphs and return behavioural deltas
 */
export async function diffAgents(
  beforePath: string,
  afterPath: string
): Promise<{
  added: string[];
  removed: string[];
  changed: string[];
}> {
  // Parse both agents
  const [beforeAgent, afterAgent] = await Promise.all([
    parseAgentYaml({ filePath: beforePath }),
    parseAgentYaml({ filePath: afterPath })
  ]);

  // Extract topics
  const beforeTopics = extractTopics(beforeAgent);
  const afterTopics = extractTopics(afterAgent);

  // Build graphs
  const beforeBuilder = new AgentGraphBuilder();
  const afterBuilder = new AgentGraphBuilder();
  
  const beforeGraph = beforeBuilder.build(beforeTopics);
  const afterGraph = afterBuilder.build(afterTopics);

  // Compare the graphs
  return compareGraphs(beforeGraph, afterGraph);
}

/**
 * Compare two agent graphs and identify differences
 */
function compareGraphs(
  before: AgentGraph,
  after: AgentGraph
): {
  added: string[];
  removed: string[];
  changed: string[];
} {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];

  // Compare nodes
  const beforeNodeIds = new Set(before.nodes.keys());
  const afterNodeIds = new Set(after.nodes.keys());

  // Find added nodes (in after but not in before)
  for (const nodeId of afterNodeIds) {
    if (!beforeNodeIds.has(nodeId)) {
      added.push(`Node added: ${nodeId}`);
    }
  }

  // Find removed nodes (in before but not in after)
  for (const nodeId of beforeNodeIds) {
    if (!afterNodeIds.has(nodeId)) {
      removed.push(`Node removed: ${nodeId}`);
    }
  }

  // Compare edges
  const beforeEdgeSet = new Set(
    before.edges.map(e => `${e.from}->${e.to}:${e.type}`)
  );
  const afterEdgeSet = new Set(
    after.edges.map(e => `${e.from}->${e.to}:${e.type}`)
  );

  // Find added edges
  for (const edgeStr of afterEdgeSet) {
    if (!beforeEdgeSet.has(edgeStr)) {
      added.push(`Edge added: ${edgeStr}`);
    }
  }

  // Find removed edges
  for (const edgeStr of beforeEdgeSet) {
    if (!afterEdgeSet.has(edgeStr)) {
      removed.push(`Edge removed: ${edgeStr}`);
    }
  }

  // For now, we'll consider any node or edge change as a "changed" behavioural aspect
  // In a more sophisticated implementation, we'd analyze what these changes mean
  // for the agent's behaviour (reachability, data flow, etc.)
  if (added.length > 0 || removed.length > 0) {
    changed.push('Behavioural changes detected in graph structure');
  }

  return { added, removed, changed };
}