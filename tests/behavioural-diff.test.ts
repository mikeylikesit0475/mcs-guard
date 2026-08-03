import { expect, test, describe } from 'vitest';
import { computeBehaviouralDeltas } from '../src/diff/behaviouralDiffer';
import * as path from 'path';

describe('Behavioural Diff', () => {
  test('should detect new topic as added entry point and reachability change', async () => {
    const result = await computeBehaviouralDeltas(
      path.join(__dirname, '../examples/demo-agent.yml'),
      path.join(__dirname, '../examples/demo-agent-modified.yml')
    );
    
    console.log('New topic diff result:', result);
    
    // Should detect the new topic as an entry point change and reachability change
    const entryPointChanges = result.filter(d => d.type === 'entry-point-change');
    const reachabilityChanges = result.filter(d => d.type === 'reachability-change');
    
    expect(entryPointChanges.length).toBeGreaterThan(0);
    expect(reachabilityChanges.length).toBeGreaterThan(0);
  });

  test('should detect no changes between identical files', async () => {
    const result = await computeBehaviouralDeltas(
      path.join(__dirname, '../examples/demo-agent.yml'),
      path.join(__dirname, '../examples/demo-agent.yml')
    );
    
    expect(result.length).toBe(0);
  });

  test('should detect unreachable topic as a blocking issue', async () => {
    const result = await computeBehaviouralDeltas(
      path.join(__dirname, '../fixtures/unreachable-topic/unreachable-topic-pass.mcs.yml'), // reachable
      path.join(__dirname, '../fixtures/unreachable-topic/unreachable-topic-fail.mcs.yml') // unreachable
    );
    
    console.log('Unreachable diff result:', result);
    
    // Should detect reachability change (blocking)
    const reachabilityChanges = result.filter(d => d.type === 'reachability-change' && (d as any).severity === 'blocking');
    expect(reachabilityChanges.length).toBeGreaterThan(0);
    expect(reachabilityChanges.some(d => d.description.includes('Reachability change from entry point'))).toBe(true);
  });

  test('should detect read-before-assign as a blocking issue', async () => {
    const result = await computeBehaviouralDeltas(
      path.join(__dirname, '../fixtures/read-before-assign/read-before-assign-pass.mcs.yml'), // assigned before read
      path.join(__dirname, '../fixtures/read-before-assign/read-before-assign-fail.mcs.yml') // read before assign
    );
    
    console.log('Read-before-assign diff result:', result);
    
    // Should detect dataflow change (blocking)
    const dataflowChanges = result.filter(d => d.type === 'dataflow-change' && (d as any).severity === 'blocking');
    expect(dataflowChanges.length).toBeGreaterThan(0);
    expect(dataflowChanges.some(d => d.description.includes('Variable \'userInput\' is now read before being assigned'))).toBe(true);
  });

  test('should detect undefined variable as a blocking issue', async () => {
    const result = await computeBehaviouralDeltas(
      path.join(__dirname, '../fixtures/undefined-variable/undefined-variable-pass.mcs.yml'), // defined
      path.join(__dirname, '../fixtures/undefined-variable/undefined-variable-fail.mcs.yml') // undefined
    );
    
    console.log('Undefined variable diff result:', result);
    
    // Should detect dataflow change (blocking)
    const dataflowChanges = result.filter(d => d.type === 'dataflow-change' && (d as any).severity === 'blocking');
    expect(dataflowChanges.length).toBeGreaterThan(0);
    expect(dataflowChanges.some(d => d.description.includes('New undefined variable:'))).toBe(true);
  });
});