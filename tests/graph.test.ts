import { expect, test, describe } from 'vitest';
import { AgentGraphBuilder } from '../src/graph/builder';
import { parseAgentYaml, extractTopics } from '../src/parse';
import * as path from 'path';

describe('Graph Builder', () => {
  test('should build a graph from the demo agent', async () => {
    const demoAgentPath = path.join(__dirname, '../examples/demo-agent.yml');
    const agent = await parseAgentYaml({ filePath: demoAgentPath });
    const topics = extractTopics(agent);

    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);

    // Verify nodes
    expect(graph.nodes.has('main_topic')).toBe(true);
    expect(graph.nodes.has('order_topic')).toBe(true);
    expect(graph.nodes.has('error_topic')).toBe(true);

    // Verify actions in main_topic
    expect(graph.nodes.has('main_topic:action:action_greet')).toBe(true);
    expect(graph.nodes.has('main_topic:action:action_set_var')).toBe(true);
    expect(graph.nodes.has('main_topic:action:action_go_to_order')).toBe(true);

    // Verify transitions
    const transitionEdge = graph.edges.find(e => e.from === 'main_topic:action:action_go_to_order' && e.to === 'order_topic');
    expect(transitionEdge).toBeDefined();
    expect(transitionEdge?.type).toBe('transition');

    // Verify triggers
    const triggerEdge = graph.edges.find(e => e.from === 'main_topic' && e.to === 'main_topic:trigger:trigger_main');
    expect(triggerEdge).toBeDefined();
    expect(triggerEdge?.type).toBe('trigger');

    // Verify paths
    const paths = graph.findPaths('main_topic', 15);
    
    // Check if there is a path that goes through order_topic and ends in one of its actions
    const hasOrderPath = paths.some(p => 
      p.nodes.includes('order_topic') && 
      p.nodes.includes('order_topic:action:action_confirm_order')
    );
    expect(hasOrderPath).toBe(true);
  });

  test('should handle cycles without infinite loop', async () => {
    const topics = [
      {
        kind: 'DialogComponent',
        id: 'loop_topic',
        displayName: 'Loop Topic',
        dialog: {
          kind: 'AdaptiveDialog',
          actions: [
            { kind: 'GotoAction', id: 'action_loop', targetId: 'loop_topic' }
          ]
        }
      }
    ] as any;

    const builder = new AgentGraphBuilder();
    const graph = builder.build(topics);

    // Should not hang and should return paths that end at the cycle detection point
    const paths = graph.findPaths('loop_topic', 5);
    expect(paths.length).toBeGreaterThan(0);
    // The path should at least contain the topic and the action
    expect(paths[0].nodes).toContain('loop_topic');
  });
});
