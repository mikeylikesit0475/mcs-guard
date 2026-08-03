import { AgentGraph } from '../graph/types';
import { Finding, Rule, Severity } from './types';
import { NodeId, NodeType } from '../graph/types';

export class SecretLiteralRule implements Rule {
  id = 'secret-literal';
  description = 'Detects potential secrets (API keys, connection strings) hardcoded in string literals';
  severity: Severity = Severity.ERROR;

  private static readonly SECRET_PATTERNS = [
    // API keys (common patterns)
    /[Aa][Pp][Ii][ _]?[Kk][Ee][Yy][ _]?[:=]?['"]?[A-Za-z0-9_-]{10,}['"]?/,
    // Passwords
    /[Pp][Aa][Ss][Ss][Ww][Oo][Rr][Dd][ _]?[:=]?['"]?[^'"]{8,}['"]?/,
    // Connection strings (containing common keywords and equals signs)
    /[Cc][Oo][Nn][Nn][Ee][Cc][Tt][Ii][Oo][Nn][ _]?[Ss][Tt][Rr][Ii][Nn][Gg][ _]?[:=]?['"]?[^""]*[;=][^""]*['"]?/,
    // AWS keys
    /[Aa][Kk][Ia][A-Z0-9]{16}/,
    // Generic base64-like strings (longer than 20 chars, alphanumeric plus +/=)
    /[A-Za-z0-9+/]{20,}/,
  ];

  run(graph: AgentGraph): Finding[] {
    const findings: Finding[] = [];

    // We'll check string literals in action properties (like SendActivity.text, Question.text, etc.)
    for (const [nodeId, node] of graph.nodes) {
      if (node.type === NodeType.ACTION) {
        const action = node.metadata.action;
        if (action) {
          // Check SendActivity.text
          if (action.kind === 'SendActivity' && typeof action.text === 'string') {
            this.checkStringForSecrets(action.text, `SendActivity.text at ${nodeId}`, findings);
          }
          // Check Question.text
          if (action.kind === 'Question' && typeof action.text === 'string') {
            this.checkStringForSecrets(action.text, `Question.text at ${nodeId}`, findings);
          }
          // Check Question.options (if it's an array of strings)
          if (action.kind === 'Question' && Array.isArray(action.options)) {
            for (const [index, option] of action.options.entries()) {
              if (typeof option === 'string') {
                this.checkStringForSecrets(option, `Question.options[${index}] at ${nodeId}`, findings);
              }
            }
          }
        }
      }
    }

    return findings;
  }

  private checkStringForSecrets(text: string, context: string, findings: Finding[]): void {
    for (const pattern of SecretLiteralRule.SECRET_PATTERNS) {
      const matches = text.match(pattern);
      if (matches) {
        for (const match of matches) {
          // Avoid matching empty strings or very short matches that are likely false positives
          if (match.length >= 8) {
            findings.push({
              ruleId: this.id,
              severity: this.severity,
              message: `Potential secret detected in ${context}: "${match.substring(0, 20)}${match.length > 20 ? '...' : ''}"`,
              nodeId: this.extractNodeIdFromContext(context),
            });
          }
        }
      }
    }
  }

  // Helper to extract nodeId from context string like "SendActivity.text at main_topic:action:action_greet"
  private extractNodeIdFromContext(context: string): NodeId {
    // The format is: "... at <nodeId>"
    const match = context.match(/ at ([^:]+(:[^:]+)*)$/);
    if (match) {
      return match[1];
    }
    // Fallback: return the context itself (though it should not happen)
    return context as NodeId;
  }
}