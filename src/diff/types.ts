import { AgentGraph } from '../graph/types';
import { Finding } from '../rules/types';

export interface BehaviouralDelta {
  type: DeltaType;
  description: string;
  severity: 'blocking' | 'warning';
  details?: Record<string, any>;
}

export type DeltaType =
  | 'reachability-change'
  | 'entry-point-change'
  | 'dataflow-change'
  | 'routing-change'
  | 'coverage-change'
  | 'surface-change';

export interface Differ {
  diff(base: AgentGraph, head: AgentGraph): BehaviouralDelta[];
}

export interface DiffResult {
  deltas: BehaviouralDelta[];
  hasBlockingChanges: boolean;
}