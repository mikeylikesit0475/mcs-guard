import { NodeId, AgentGraph } from '../graph/types';

export enum Severity {
  ERROR = 'error',
  WARNING = 'warning',
  INFO = 'info',
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  message: string;
  nodeId: NodeId;
}

export interface Rule {
  id: string;
  description: string;
  run(graph: AgentGraph): Finding[];
}
