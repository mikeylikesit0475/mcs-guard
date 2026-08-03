//  Copyright (c) Microsoft Corporation.
//  Licensed under the MIT license.

import { 
  AgentGraph, 
  GraphNode, 
  NodeType, 
  GraphEdge, 
  NodeId,
  Path
} from './types';
import { DialogComponent } from '../parse/types';

export class AgentGraphBuilder {
  private nodes = new Map<NodeId, GraphNode>();
  private edges: GraphEdge[] = [];

  addNode(id: NodeId, type: NodeType, metadata: any = {}) {
    if (!this.nodes.has(id)) {
      this.nodes.set(id, { id, type, metadata });
    }
  }

  addEdge(from: NodeId, to: NodeId, type: GraphEdge['type']) {
    this.edges.push({ from, to, type });
  }

  private processActions(topicId: NodeId, actions: any[], startNodeId: NodeId, isTriggerSequence: boolean, dialogTriggersExist: boolean) {
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const actionId = `${topicId}:action:${action.id}`;
      this.addNode(actionId, NodeType.ACTION, { kind: action.kind, actionId: action.id, action: action });

      if (i === 0) {
        if (isTriggerSequence) {
          this.addEdge(startNodeId, actionId, 'sequence');
        } else if (!dialogTriggersExist) {
          this.addEdge(startNodeId, actionId, 'trigger');
        }
      } else {
        const prevActionId = `${topicId}:action:${actions[i-1].id}`;
        this.addEdge(prevActionId, actionId, 'sequence');
      }

      // Handle GotoAction
      if (action.kind === 'GotoAction' && action.targetId) {
        const targetId = action.targetId;
        this.addEdge(actionId, targetId, 'transition');
      }
    }
  }

  build(topics: DialogComponent[]): AgentGraph {
    for (const topic of topics) {
      this.addNode(topic.id, NodeType.TOPIC, { displayName: topic.displayName });
      
      const dialog = topic.dialog;
      if (!dialog) continue;

      const hasTriggers = !!(dialog.triggers && Array.isArray(dialog.triggers) && dialog.triggers.length > 0);

      // Handle triggers
      if (dialog.triggers && Array.isArray(dialog.triggers)) {
        for (const trigger of dialog.triggers) {
          const triggerId = `${topic.id}:trigger:${trigger.id}`;
          this.addNode(triggerId, NodeType.TRIGGER, { kind: trigger.kind, trigger });
          this.addEdge(topic.id, triggerId, 'trigger');

          if (trigger.actions && Array.isArray(trigger.actions) && trigger.actions.length > 0) {
            this.processActions(topic.id, trigger.actions, triggerId, true, hasTriggers);
          }
        }
      }

      // Handle topic actions
      if (dialog.actions && Array.isArray(dialog.actions)) {
        this.processActions(topic.id, dialog.actions, topic.id, false, hasTriggers);
      }
    }

    const nodes = this.nodes;
    const edges = this.edges;

    return {
      nodes,
      edges,
      findPaths(startNodeId: NodeId, maxDepth: number): Path[] {
        const allPaths: Path[] = [];

        const dfs = (currentNodeId: NodeId, currentPath: NodeId[], visited: Set<NodeId>, depth: number) => {
          if (depth > maxDepth) return;

          const newPath = [...currentPath, currentNodeId];
          const newVisited = new Set(visited).add(currentNodeId);

          const outgoingEdges = edges.filter(e => e.from === currentNodeId);

          if (outgoingEdges.length === 0) {
            allPaths.push({ nodes: newPath });
            return;
          }

          let hasValidNextStep = false;
          for (const edge of outgoingEdges) {
            if (!visited.has(edge.to)) {
              dfs(edge.to, newPath, newVisited, depth + 1);
              hasValidNextStep = true;
            }
          }

          // Only add path if we reached a dead end (no unvisited outgoing edges)
          if (!hasValidNextStep) {
            allPaths.push({ nodes: newPath });
          }
        };

        dfs(startNodeId, [], new Set(), 0);
        return allPaths;
      },
      // New method: find paths from a start node to a target node (avoiding cycles)
      findPathsTo(startNodeId: NodeId, targetNodeId: NodeId, maxDepth: number): Path[] {
        const allPaths: Path[] = [];

        const dfs = (currentNodeId: NodeId, currentPath: NodeId[], visited: Set<NodeId>, depth: number) => {
          if (depth > maxDepth) return;

          const newPath = [...currentPath, currentNodeId];
          const newVisited = new Set(visited).add(currentNodeId);

          // If we have reached the target, record the path and stop exploring further from here.
          if (currentNodeId === targetNodeId) {
            allPaths.push({ nodes: newPath });
            return;
          }

          const outgoingEdges = edges.filter(e => e.from === currentNodeId);

          // If there are no outgoing edges, we cannot reach the target from here.
          if (outgoingEdges.length === 0) {
            return;
          }

          for (const edge of outgoingEdges) {
            if (!visited.has(edge.to)) {
              dfs(edge.to, newPath, newVisited, depth + 1);
            }
          }
        };

        dfs(startNodeId, [], new Set(), 0);
        return allPaths;
      }
    };
  }
}