export type Kind = 
  | 'BotDefinition'
  | 'DialogComponent'
  | 'AdaptiveDialog'
  | 'OnRecognizedIntent'
  | 'SetVariable'
  | 'EndDialog'
  | 'BeginDialog'
  | 'GotoAction'
  | 'InvokeConnectorAction'
  | 'Question'
  | 'SendActivity'
  | 'Unknown';

export interface BaseElement {
  kind: Kind | string;
}

export interface BotDefinition extends BaseElement {
  kind: 'BotDefinition';
  components: any[];
  entity?: any;
}

export interface DialogComponent extends BaseElement {
  kind: 'DialogComponent';
  id: string;
  displayName: string;
  dialog: any;
}

export interface AdaptiveDialog extends BaseElement {
  kind: 'AdaptiveDialog';
  triggers?: any[];
  actions?: any[];
}

export interface TriggerBase extends BaseElement {
  kind: string;
  id: string;
  actions?: any[];
}

export interface DialogAction extends BaseElement {
  kind: Kind | string;
}
