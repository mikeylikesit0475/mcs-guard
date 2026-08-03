import { describe, it, expect } from 'vitest';
import { TranscriptWalker } from '../src/convo/walker';
import { Transcript } from '../src/convo/transcript';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('TranscriptWalker', () => {
  it('should walk a simple transcript', () => {
    const agentYaml = `
kind: BotDefinition
entity:
  id: test-bot
  components:
    - kind: DialogComponent
      id: greeting
      displayName: Greeting
      dialog:
        kind: AdaptiveDialog
        triggers:
          - kind: OnRecognizedIntent
            id: trigger_hello
            intent:
              value: hello
            actions:
              - kind: SendActivity
                id: action_hello
                text: Hello!
`;

    const transcript: Transcript = {
      name: 'simple greeting',
      turns: [
        { user: 'hello' },
      ],
    };

    const walker = new TranscriptWalker();
    const result = walker.walk(agentYaml, transcript);
    expect(result).toBe(true);
  });

  it('should fail when trigger not found', () => {
    const agentYaml = `
kind: BotDefinition
entity:
  id: test-bot
  components:
    - kind: DialogComponent
      id: greeting
      displayName: Greeting
      dialog:
        kind: AdaptiveDialog
        triggers:
          - kind: OnRecognizedIntent
            id: trigger_hello
            intent:
              value: hello
            actions:
              - kind: SendActivity
                id: action_hello
                text: Hello!
`;

    const transcript: Transcript = {
      name: 'simple greeting',
      turns: [
        { user: 'hi' }, // no trigger for 'hi'
      ],
    };

    const walker = new TranscriptWalker();
    const result = walker.walk(agentYaml, transcript);
    expect(result).toBe(false);
  });

  it('should walk the demo agent transcript', () => {
    const agentYaml = readFileSync(join(__dirname, '..', 'examples', 'demo-agent.yml'), 'utf8');
    const transcript: Transcript = {
      name: 'demo agent conversation',
      turns: [
        { user: 'hello' }, // triggers main_topic
        { user: 'order' }, // triggers order_topic, then we ask a question
        { user: 'apple' }, // answers the question
      ],
    };

    const walker = new TranscriptWalker();
    const result = walker.walk(agentYaml, transcript);
    expect(result).toBe(true);
  });
});