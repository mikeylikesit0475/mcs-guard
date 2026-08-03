import { AgentGraph, NodeType } from '../graph/types';
import { Finding, Rule, Severity } from './types';

export class UndefinedVariableRule implements Rule {
  id = 'undefined-variable';
  description = 'Detects variables that are referenced but never declared';
  severity: Severity = Severity.ERROR;

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // First, collect all variable declarations (SetVariable and Question actions)
    const declaredVariables = new Set<string>();
    for (const [, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        const action = node.metadata.action;
        if (action && (action.kind === 'SetVariable' || action.kind === 'Question')) {
          declaredVariables.add(action.variableName);
        }
      }
    }

    // Now, find all variable references in action properties (like SendActivity.text, Question.text)
    // and check if they are declared
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        const action = node.metadata.action;
        if (action) {
          // Check SendActivity.text
          if (action.kind === 'SendActivity' && typeof action.text === 'string') {
            const varNames = this.extractVariableNames(action.text);
            for (const varName of varNames) {
              if (!declaredVariables.has(varName)) {
                findings.push({
                  ruleId: this.id,
                  severity: this.severity,
                  message: `Variable '${varName}' is referenced but never declared`,
                  nodeId: nodeId,
                });
              }
            }
          }
          // Check Question.text
          if (action.kind === 'Question' && typeof action.text === 'string') {
            const varNames = this.extractVariableNames(action.text);
            for (const varName of varNames) {
              if (!declaredVariables.has(varName)) {
                findings.push({
                  ruleId: this.id,
                  severity: this.severity,
                  message: `Variable '${varName}' is referenced but never declared`,
                  nodeId: nodeId,
                });
              }
            }
          }
          // Check Question.options (if it's an array of strings)
          if (action.kind === 'Question' && Array.isArray(action.options)) {
            for (const option of action.options) {
              if (typeof option === 'string') {
                const varNames = this.extractVariableNames(option);
                for (const varName of varNames) {
                  if (!declaredVariables.has(varName)) {
                    findings.push({
                      ruleId: this.id,
                      severity: this.severity,
                      message: `Variable '${varName}' is referenced but never declared`,
                      nodeId: nodeId,
                    });
                  }
                }
              }
            }
          }
        }
      }
    }

    return findings;
  }

  private extractVariableNames(text: string): string[] {
    const matches = text.match(/\$\{([^}]+)\}/g);
    if (!matches) return [];
    return matches.map(match => match.slice(2, -1)); // Remove ${ and }
  }
}