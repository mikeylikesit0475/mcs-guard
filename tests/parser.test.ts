import { expect, test, describe } from 'vitest';
import { parseAgentYaml, extractTopics } from '../src/parse';
import * as fs from 'fs';
import * as path from 'path';

describe('Parser', () => {
  test('should parse a simple YAML file', async () => {
    const testFile = path.join(__dirname, 'test-agent.yml');
    const content = 'kind: Agent\nname: Test Agent\ntopics:\n  - id: topic1\n    name: Topic 1';
    fs.writeFileSync(testFile, content);

    const agent = await parseAgentYaml({ filePath: testFile });
    expect(agent.kind).toBe('Agent');
    expect(agent.name).toBe('Test Agent');
    expect(agent.topics[0].id).toBe('topic1');

    fs.unlinkSync(testFile);
  });

  test('should extract topics from BotDefinition', async () => {
    const botDef = {
      kind: 'BotDefinition',
      components: [
        {
          kind: 'DialogComponent',
          id: 'topic1',
          displayName: 'Topic 1',
          dialog: { kind: 'AdaptiveDialog' }
        },
        {
          kind: 'OtherComponent',
          id: 'other1'
        }
      ]
    };

    const topics = extractTopics(botDef);
    expect(topics).toHaveLength(1);
    expect(topics[0].id).toBe('topic1');
    expect(topics[0].displayName).toBe('Topic 1');
  });
});
