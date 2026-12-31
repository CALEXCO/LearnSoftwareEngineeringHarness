import assert from 'node:assert/strict';
import Module from 'node:module';
import { test } from 'node:test';
import type { AskAI } from '../core/ai';
import { object, text } from '../core/messages';

class TextPart { constructor(readonly value: string) {} }
class ToolCallPart { constructor(readonly input: unknown) {} }
class CancellationTokenSource {
  token = { isCancellationRequested: false };
  cancel() { this.token.isCancellationRequested = true; }
  dispose() {}
}

const never = new Promise<never>(() => {});
let selectModels: () => Promise<unknown[]>;
let requests = 0;

/** A model that answers with these parts, and then does whatever `end` does. */
const answers = (parts: unknown[], end: Promise<unknown>) => {
  requests = 0;
  selectModels = async () => [{
    id: 'auto', name: 'Auto', maxInputTokens: 100_000,
    sendRequest: async () => {
      requests++;
      return { stream: (async function* () { yield* parts; await end; })() };
    },
  }];
};

// The vscode module only exists inside VS Code
const vscode = {
  lm: { selectChatModels: () => selectModels() },
  LanguageModelChatMessage: { User: (content: string) => ({ content }) },
  LanguageModelChatToolMode: { Required: 2 },
  LanguageModelTextPart: TextPart, LanguageModelToolCallPart: ToolCallPart,
  LanguageModelError: class extends Error { static NoPermissions = () => {}; },
  CancellationTokenSource,
};
const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id, ...rest) { return id === 'vscode' ? vscode : load.call(this, id, ...rest); };
const { copilot } = require('../copilot') as { copilot: (model: string) => AskAI };

const query = { system: 's', message: 'm', schema: object({ a: text }) };
const limit = { timeout: 5_000 }; // If it hangs, the test fails instead of waiting forever

test('Copilot: the time limit works even if Copilot ignores the cancellation', limit, async () => {
  answers([], never);
  await assert.rejects(copilot('')({ ...query, timeout: 20 }), /took too long/);
  assert.equal(requests, 1);
});

test('Copilot: the time limit includes looking for the models', limit, async () => {
  selectModels = () => never;
  await assert.rejects(copilot('')({ ...query, timeout: 20 }), /took too long/);
});

test('Copilot: the student can cancel even if Copilot ignores it', limit, async () => {
  answers([], never);
  const control = new AbortController();
  const asking = copilot('')({ ...query, signal: control.signal });
  setTimeout(() => control.abort(), 20);
  await assert.rejects(asking, { name: 'AbortError' });
});

test('Copilot: the answer is used as soon as it arrives, even if the stream stays open', limit, async () => {
  answers([new TextPart('Here it is'), new ToolCallPart({ a: 'x' })], never);
  assert.deepEqual(await copilot('')({ ...query, timeout: 1_000 }), { a: 'x' });
});

test('Copilot: an answer written as text is also read', limit, async () => {
  answers([new TextPart('{"a":'), new TextPart('"x"}')], Promise.resolve());
  assert.deepEqual(await copilot('')(query), { a: 'x' });
});

test('Copilot: a bad answer that arrives after the time limit is not asked again', limit, async () => {
  let answerLate = () => {};
  answers([], new Promise<void>((resolve) => { answerLate = resolve; }));
  await assert.rejects(copilot('')({ ...query, timeout: 20 }), /took too long/);
  answerLate();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(requests, 1);
});
