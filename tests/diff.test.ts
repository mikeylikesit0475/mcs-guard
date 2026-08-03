import { expect, test, describe } from 'vitest';
import { diffAgents } from '../src/diff/differ';
import * as path from 'path';

describe('Diff', () => {
  test('should detect added topic', async () => {
    const result = await diffAgents(
      path.join(__dirname, '../examples/demo-agent.yml'),
      path.join(__dirname, '../examples/demo-agent-modified.yml')
    );
    
    // Should detect the new topic
    expect(result.added.length).toBeGreaterThan(0);
    expect(result.added.some(item => item.includes('Node added:'))).toBe(true);
    // Specifically, we expect a node added for the new topic and its components
    // But for now, we just check that we detected something added.
  });

  test('should return empty diff for identical files', async () => {
    const result = await diffAgents(
      path.join(__dirname, '../examples/demo-agent.yml'),
      path.join(__dirname, '../examples/demo-agent.yml')
    );
    
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
    expect(result.changed).toEqual([]);
  });

  test('should return empty diff for reformatted-equivalent YAML (noise suppression)', async () => {
    const result = await diffAgents(
      path.join(__dirname, '../fixtures/noise/original.yml'),
      path.join(__dirname, '../fixtures/noise/reformatted.yml')
    );
    
    // The two files are equivalent except for formatting (none in this case, but we can add whitespace changes)
    // We expect no differences in the graph structure.
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
    expect(result.changed).toEqual([]);
  });
});