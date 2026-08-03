import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class DeadVariableRule implements Rule {
  id = 'dead-variable';
  description = 'Detects variables that are assigned but never read';
  severity: Severity = Severity.WARNING;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // We'll do a simple dataflow analysis: track variable assignments and reads.
    // We'll consider a variable as assigned if we've seen a SetVariable action for it.
    // We'll consider a variable as read if we see it used in an action (e.g., in a SendActivity text, Question, etc.)

    // First, let's collect all SetVariable actions and note the variable they assign.
    const assignments = new Map<string, Set<NodeId>>(); // variableName -> set of nodeIds where assigned
    // Also, we'll note the nodes that read a variable (by looking for variable references in strings)
    const reads = new Map<string, Set<NodeId>>(); // variableName -> set of nodeIds where read

    // Traverse all nodes to find actions
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        const action = node.metadata.action;
        if (action && action.kind === 'SetVariable') {
          const varName = action.variableName;
          if (!assignments.has(varName)) {
            assignments.set(varName, new Set());
          }
          assignments.get(varName)!.add(nodeId);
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

    // Now, for each variable that is assigned, check if it is never read
    for (const [varName, assignNodes] of assignments) {
      if (!reads.has(varName)) {
        // This variable is assigned but never read
        // We'll report on the first assignment node
        const firstAssignNode = assignNodes.values().next().value;
        if (firstAssignNode) {
          findings.push({
            ruleId: this.id,
            severity: this.severity,
            message: `Variable '${varName}' is assigned but never read`,
            nodeId: firstAssignNode,
          });
        }
      }
    }

    return findings;
  }
}