import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class ReadBeforeAssignRule implements Rule {
  id = 'read-before-assign';
  description = 'Detects variables that are read before being assigned on any path';
  severity: Severity = Severity.ERROR;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // We'll do a simple dataflow analysis: track variable assignments and reads.
    // We'll do a BFS from each entry point (topic with OnRecognizedIntent trigger) and track variable state.
    // We'll consider a variable as assigned if we've seen a SetVariable action for it.
    // We'll consider a variable as read if we see it used in an action (e.g., in a SendActivity text, Question, etc.)

    // For simplicity, we'll look for SetVariable and Question actions and then look for uses of that variable in strings.

    // First, let's collect all SetVariable and Question actions and note the variable they assign.
    const assignments = new Map<string, Set<NodeId>>(); // variableName -> set of nodeIds where assigned
    // Also, we'll note the nodes that read a variable (by looking for variable references in strings)
    const reads = new Map<string, Set<NodeId>>(); // variableName -> set of nodeIds where read

    // Traverse all nodes to find actions
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        const action = node.metadata.action;
        if (action) {
          // Check for SetVariable
          if (action.kind === 'SetVariable') {
            const varName = action.variableName;
            if (!assignments.has(varName)) {
              assignments.set(varName, new Set());
            }
            assignments.get(varName)!.add(nodeId);
          }
          // Check for Question (which assigns a variable)
          if (action.kind === 'Question') {
            const varName = action.variableName;
            if (!assignments.has(varName)) {
              assignments.set(varName, new Set());
            }
            assignments.get(varName)!.add(nodeId);
          }
        }
        // Check for variable usage in string properties (simplified)
        // We'll look for string properties that might contain ${variable}
        // This is a simplification; in reality, we'd need to parse the Power Fx expressions.
        // For now, we'll look for any string property and check for ${...} pattern.
        // We'll do this for a few known action types that have text properties.
        if (action.kind === 'SendActivity' || action.kind === 'Question') {
          const textProp = action.kind === 'SendActivity' ? action.text : action.text;
          if (typeof textProp === 'string') {
            // Find all variable references in the string: ${variableName}
            const matches = textProp.match(/\$\{([^}]+)\}/g);
            if (matches) {
              for (const match of matches) {
                // Extract variable name: remove '${' and '}'
                const varName = match.slice(2, -1);
                if (!reads.has(varName)) {
                  reads.set(varName, new Set());
                }
                reads.get(varName)!.add(nodeId);
              }
            }
          }
        }
      }
    }

    // Now, for each variable that is read, check if there's a path from an entry point to a read
    // without an assignment in between.
    // We'll do a BFS from each entry point (topic with OnRecognizedIntent trigger) and track which variables are assigned along the path.
    // We'll keep a set of assigned variables for each node in the BFS.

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
      for (const [id, node] of graph.nodes) {
        if (node.type === NodeType.TOPIC) {
          entryTopics.add(id);
        }
      }
    }

    // For each entry topic, do a BFS to track variable assignments along paths.
    // We'll keep a map: nodeId -> Set of variable names that are definitely assigned on the path to this node.
    // We'll use a worklist algorithm (BFS) and propagate the set of assigned variables.
    // We'll initialize the set for the entry topic as empty (no variables assigned at the start).
    // Then, when we traverse an edge, we update the set by adding any assignments made at the current node.

    // We'll also check for reads: if we reach a node that reads a variable, and that variable is not in the assigned set,
    // then we have a read-before-assign finding for that variable at that node.

    // We'll keep a visited set per (node, assignedVariables) to avoid infinite loops? 
    // But note: the assignedVariables set can grow, and we might have cycles. 
    // However, the number of variables is finite, and we can cap the assignedVariables set to the variables we care about (those that are read).
    // To keep it simple, we'll do: for each node, we'll keep the set of variables that are assigned on at least one path to that node.
    // But note: we want to know if there exists a path to a read without an assignment. 
    // We can do: for each variable, we want to know if there is a path from an entry to a read of that variable without an assignment of that variable in between.

    // We'll do: for each variable that is read:
    //   Let's mark nodes where the variable is assigned as "blocked" for this variable.
    //   Then, we do a BFS from all entry topics, but we cannot go through blocked nodes (for this variable).
    //   If we can reach a read node (for this variable) without going through a blocked node, then we have a read-before-assign.

    // However, note: we can assign the variable multiple times, and we only need one assignment to cover the read.
    // So, we want to know if there is a path from an entry to a read that does not go through ANY assignment of that variable.

    // Steps for a variable v:
    // 1. Let assignedNodes = assignments.get(v) || new Set(); // nodes where v is assigned
    // 2. Let readNodes = reads.get(v) || new Set(); // nodes where v is read
    // 3. If there are no readNodes, skip.
    // 4. We want to know: is there a path from any entry topic to any readNode that does not go through any node in assignedNodes?
    // 5. We can do a BFS from all entry topics, but we do not traverse through assignedNodes (for this variable).
    // 6. If we reach a readNode, then we have a violation.

    // We'll do this for each variable that is read.

    for (const [varName, readNodes] of reads) {
      const assignedNodes = assignments.get(varName) || new Set();
      // If there are no assignments for this variable, then any read is a problem (unless there are no reads, but we skip if no reads)
      if (readNodes.size === 0) continue;

      // We'll do a BFS from all entry topics, but we cannot go through assignedNodes (for this variable).
      const visited = new Set<NodeId>();
      const queue: NodeId[] = [];

      // Start from all entry topics that are not assigned nodes for this variable.
      // Note: if an entry topic is an assigned node, then we have already assigned the variable at the start, so we cannot use that path to show a read-before-assign.
      for (const entryTopic of entryTopics) {
        if (!assignedNodes.has(entryTopic)) {
          visited.add(entryTopic);
          queue.push(entryTopic);
        }
      }

      while (queue.length > 0) {
        const current = queue.shift()!;
        // If this node is a read node for this variable, then we found a path without assignment -> violation.
        if (readNodes.has(current)) {
          findings.push({
            ruleId: this.id,
            severity: this.severity,
            message: `Variable '${varName}' is read before being assigned`,
            nodeId: current,
          });
          // We continue to find more readings for this variable? We break for now to avoid multiple reports for the same variable? 
          // But note: we are required to have a fixture that trips the rule and one that doesn't. 
          // We'll break out of the BFS for this variable once we find one violation? 
          // Actually, we want to report every read that is reachable without an assignment. 
          // We'll not break, we continue to find more.
        }

        // Traverse to neighbors, but skip assigned nodes (for this variable) because we don't want to go through an assignment.
        const outgoingEdges = graph.edges.filter(e => e.from === current);
        for (const edge of outgoingEdges) {
          if (!assignedNodes.has(edge.to) && !visited.has(edge.to)) {
            visited.add(edge.to);
            queue.push(edge.to);
          }
        }
      }
    }

    return findings;
  }
}