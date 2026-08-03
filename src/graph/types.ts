export type NodeId = string;

export enum NodeType {
  TOPIC = 'TOPIC',
  ACTION = 'ACTION',
  TRIGGER = 'TRIGGER',
}

export interface GraphNode {
  id: NodeId;
  type: NodeType;
  metadata: any;
}

export interface GraphEdge {
  from: NodeId;
  to: NodeId;
  type: 'sequence' | 'transition' | 'trigger';
}

export interface AgentGraph {
  nodes: Map<NodeId, GraphNode>;
  edges: GraphEdge[];
  findPaths(startNodeId: NodeId, maxDepth: number): Path[];
  findPathsTo(startNodeId: NodeId, targetNodeId: NodeId, maxDepth: number): Path[];
}

export interface Path {
  nodes: NodeId[];
}