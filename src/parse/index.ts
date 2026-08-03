import { parse } from 'yaml';
import * as fs from 'fs';
import { BotDefinition, DialogComponent } from './types';

export interface ParseOptions {
  filePath?: string;
  content?: string;
}

export function parseAgentYaml(options: ParseOptions): any {
  let content: string;
  if (options.content) {
    content = options.content;
  } else if (options.filePath) {
    content = fs.readFileSync(options.filePath, 'utf8');
  } else {
    throw new Error('Either filePath or content must be provided');
  }
  return parse(content);
}

export function extractTopics(botDefinition: any): DialogComponent[] {
  let components: any[] = [];
  if (botDefinition?.entity?.components) {
    components = botDefinition.entity.components;
  } else if (botDefinition?.components) {
    components = botDefinition.components;
  }

  return components
    .filter((c: any) => c.kind === 'DialogComponent')
    .map((c: any) => ({
      kind: 'DialogComponent',
      id: c.id,
      displayName: c.displayName,
      dialog: c.dialog,
    }));
}

export function getActionsFromTrigger(trigger: any): any[] {
  if (trigger && Array.isArray(trigger.actions)) {
    return trigger.actions;
  }
  return [];
}

export function getActionsFromDialog(dialog: any): any[] {
  if (dialog && Array.isArray(dialog.actions)) {
    return dialog.actions;
  }
  return [];
}