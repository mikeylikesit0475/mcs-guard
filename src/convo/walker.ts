//  Copyright (c) Microsoft Corporation.
//  Licensed under the MIT license.

import { parseAgentYaml, extractTopics } from '../parse';
import { DialogComponent } from '../parse/types';
import { Transcript } from './transcript';

interface Trigger {
  id: string;
  intent: { value: string } | null;
  actions: any[];
}

interface State {
  topicId: string | null;
  triggerId: string | null;
  actionIndex: number;
  pendingQuestion: string | null;
  variables: Map<string, string>;
}

/**
 * Builds a map of trigger ID to trigger object.
 */
function buildTriggerMap(topics: DialogComponent[]): Map<string, Trigger> {
  const triggers = new Map<string, Trigger>();
  for (const component of topics) {
    const dialog = component.dialog;
    if (!dialog || !(dialog as any).triggers) {
      continue;
    }
    for (const trigger of (dialog as any).triggers) {
      const triggerId = `${component.id}:trigger:${trigger.id}`;
      const triggerObj: Trigger = {
        id: triggerId,
        intent: trigger.intent ?? null,
        actions: trigger.actions ?? [],
      };
      triggers.set(triggerId, triggerObj);
    }
  }
  return triggers;
}

/**
 * Returns the list of trigger IDs for a given topic ID.
 */
function getTriggersForTopic(topics: DialogComponent[], topicId: string): string[] {
  for (const component of topics) {
    if (component.id === topicId) {
      const dialog = component.dialog;
      if (dialog && (dialog as any).triggers) {
        return (dialog as any).triggers.map((t: any) => `${topicId}:trigger:${t.id}`);
      }
      break;
    }
  }
  return [];
}

export class TranscriptWalker {
  /**
   * Walks the agent graph according to the transcript.
   * Returns true if the transcript can be followed exactly, false otherwise.
   */
  walk(agentYaml: string, transcript: Transcript): boolean {
    // Parse the agent YAML
    let agent: any;
    try {
      agent = parseAgentYaml({ content: agentYaml });
    } catch (e) {
      console.error('Failed to parse agent YAML:', e);
      return false;
    }

    // Extract topics using the existing function
    const topics = extractTopics(agent);
    if (topics.length === 0) {
      console.error('No topics found in the agent.');
      return false;
    }

    // Build a map of trigger ID to trigger object
    const triggers = buildTriggerMap(topics);

    // Initial state: at the beginning, not in any topic or trigger, no pending question, empty variables.
    let states: State[] = [{
      topicId: null,
      triggerId: null,
      actionIndex: 0,
      pendingQuestion: null,
      variables: new Map<string, string>()
    }];

    for (const turn of transcript.turns) {
      const nextStates: State[] = [];

      for (const state of states) {
        // If we have a pending question from the previous turn, we must answer it now.
        if (state.pendingQuestion !== null) {
          // The user's input is the answer to the pending question.
          const newVariables = new Map<string, string>(state.variables);
          newVariables.set(state.pendingQuestion, turn.user);
          // We have answered the question, so we clear the pending question and continue processing the current trigger's actions.
          const updatedState: State = {
            ...state,
            pendingQuestion: null,
            variables: newVariables
          };
          // Now we continue processing the current trigger's actions from where we left off.
          // We'll call a helper to process the actions from the current actionIndex.
          const actionResult = this.processActionsFromState(triggers, topics, updatedState);
          // The actionResult is a set of states that we have reached after processing as many actions as we can without waiting for user input.
          // We add those states to nextStates.
          nextStates.push(...actionResult);
          continue;
        }

        // If we are in the middle of processing a trigger, continue processing its actions.
        if (state.triggerId !== null) {
          const actionResult = this.processActionsFromState(triggers, topics, state);
          nextStates.push(...actionResult);
          continue;
        }

        // We are not in a trigger and have no pending question. We are either at the beginning (topicId null) or at a topic.
        // We need to find a trigger that matches the user's utterance.
        let triggerIdsToTry: string[] = [];
        if (state.topicId === null) {
          // We can try any trigger from any topic.
          for (const t of topics) {
            triggerIdsToTry = [...triggerIdsToTry, ...getTriggersForTopic(topics, t.id)];
          }
        } else {
          // We are at a specific topic, we can only try triggers from that topic.
          triggerIdsToTry = getTriggersForTopic(topics, state.topicId);
        }

        let foundMatchingTrigger = false;
        for (const triggerId of triggerIdsToTry) {
          const trigger = triggers.get(triggerId);
          if (!trigger) continue;
          if (trigger.intent && trigger.intent.value === turn.user) {
            // We found a matching trigger.
            // We set the state to be in this trigger, starting at action index 0, with the same topic (which we might update via a goto later).
            const newState: State = {
              topicId: state.topicId, // we keep the current topic (it might be updated by a goto later)
              triggerId: trigger.id,
              actionIndex: 0,
              pendingQuestion: null,
              variables: new Map<string, string>(state.variables)
            };
            // Now we process the actions of this trigger from the beginning.
            const actionResult = this.processActionsFromState(triggers, topics, newState);
            nextStates.push(...actionResult);
            foundMatchingTrigger = true;
            // We break because we assume only one trigger matches? Actually, there could be multiple, but we'll break for now.
            // In a real scenario, we might have multiple matches and we would need to consider all.
            // For simplicity, we break after the first match.
            break;
          }
        }

        if (!foundMatchingTrigger) {
          // If we didn't find a matching trigger, this path dies.
          // We do not add any state for this path.
        }
      }

      // If we have no states left, we cannot follow the transcript.
      if (nextStates.length === 0) {
        return false;
      }

      // Prepare for the next turn.
      states = nextStates;
    }

    // If we've processed all turns and we have at least one state, we succeeded.
    return states.length > 0;
  }

  /**
   * Processes the actions of a trigger starting from the given state's actionIndex.
   * Returns a list of states that we have reached after processing as many actions as we can without waiting for user input.
   * The returned states represent where we are after the action processing (either waiting for a question, or after a goto, or after finishing the trigger).
   */
  private processActionsFromState(triggers: Map<string, Trigger>, topics: DialogComponent[], state: State): State[] {
    if (!state.triggerId) {
      return [];
    }
    const trigger = triggers.get(state.triggerId);
    if (!trigger) {
      // This should not happen if the state is valid.
      return [];
    }

    const actions = trigger.actions;
    const results: State[] = [];

    let index = state.actionIndex;
    const currentState = state;

    while (index < actions.length) {
      const action = actions[index];
      if (action.kind === 'SetVariable') {
        // Set the variable and move to the next action.
        if (typeof action.value === 'string') {
          currentState.variables.set(action.variableName, action.value);
        }
        index++;
        continue;
      }

      if (action.kind === 'Question') {
        // We have encountered a question. We set the pending question and then we stop processing actions for this turn.
        // We will wait for the user's answer in the next turn.
        const newState: State = {
          ...currentState,
          pendingQuestion: action.variableName,
          actionIndex: index + 1 // we have processed this question, so next time we start after it
        };
        results.push(newState);
        // We break because we are waiting for user input.
        return results;
      }

      if (action.kind === 'GotoAction') {
        // We have a goto. We update the topic to the target and then we stop processing actions for this turn.
        // We will wait for the next user input in the new topic.
        const newState: State = {
          ...currentState,
          topicId: action.targetId,
          triggerId: null, // we are no longer in a trigger after a goto
          actionIndex: 0, // reset action index for the new trigger (if any) in the next turn
          pendingQuestion: null,
          variables: new Map<string, string>(currentState.variables)
        };
        results.push(newState);
        // We break because we have changed topic and we wait for the next user input.
        return results;
      }

      // For other action types (like SendActivity), we just move to the next action.
      index++;
    }

    // If we have processed all actions in the trigger, we are no longer in a trigger.
    // We remain in the current topic (which might have been updated by a goto, but we didn't encounter any goto in this case).
    const newState: State = {
      ...currentState,
      triggerId: null,
      actionIndex: 0,
      pendingQuestion: null,
      variables: new Map<string, string>(currentState.variables)
    };
    results.push(newState);
    return results;
  }
}