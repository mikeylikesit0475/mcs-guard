import { AgentGraph } from '../graph/types';
import { Finding, Rule } from './types';

export class RuleEngine {
  private rules: Rule[] = [];

  addRule(rule: Rule) {
    this.rules.push(rule);
  }

  runAll(graph: AgentGraph): Finding[] {
    const allFindings: Finding[] = [];
    for (const rule of this.rules) {
      const findings = rule.run(graph);
      allFindings.push(...findings);
    }
    return allFindings;
  }
}
