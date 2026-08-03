export interface Transcript {
  name: string;
  turns: TranscriptTurn[];
}

export interface TranscriptTurn {
  user: string;
  expect_topic?: string;
  expect_variable?: { name: string; value: string };
}