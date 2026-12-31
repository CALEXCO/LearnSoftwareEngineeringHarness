import * as vscode from 'vscode';
import { withFormat, readJson, untilAborted, TIMEOUT_MS, AskAI } from './core/ai';

const ANSWER_TOOL = 'submit_answer';

/** The models that can be used, without the internal ones or those that cannot fit a whole exercise. */
export const copilotModels = async () => (await vscode.lm.selectChatModels({ vendor: 'copilot' }))
  .filter((m) => !m.id.startsWith('copilot-') && m.maxInputTokens >= 50_000);

/** Uses the GitHub Copilot models that VS Code offers. The first time, VS Code asks for permission. */
export function copilot(model: string): AskAI {
  return async ({ system, message, schema, check, timeout = TIMEOUT_MS, signal }) => {
    signal?.throwIfAborted();
    const cancellation = new vscode.CancellationTokenSource();
    // Copilot may ignore the cancellation, so we also stop waiting for it
    const control = new AbortController();
    const stop = () => { cancellation.cancel(); control.abort(signal?.reason); };
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
    signal?.addEventListener('abort', stop);
    let chosen: vscode.LanguageModelChat | undefined;
    // There are no system messages: the instructions go in the first one
    const messages = [vscode.LanguageModelChatMessage.User(system), vscode.LanguageModelChatMessage.User(message)];
    try {
      const models = await untilAborted(control.signal, copilotModels());
      if (models.length === 0) { throw new Error('GitHub Copilot is not available. Sign in to GitHub in VS Code, or choose another AI.'); }
      const found = model ? models.find((m) => m.id === model) : models.find((m) => m.id === 'auto') ?? models[0];
      if (!found) { throw new Error(`GitHub Copilot does not offer the model "${model}" now. Choose another one.`); }
      chosen = found;
      return await untilAborted(control.signal, withFormat('GitHub Copilot', { schema, check }, async (problem) => {
        control.signal.throwIfAborted(); // A late answer must not spend another request
        const prompt = [...messages, vscode.LanguageModelChatMessage.User(
          `${problem ? `Your last answer was not valid: ${problem}. ` : ''}Give your whole answer by calling ${ANSWER_TOOL} once. Fill in every field that the instructions ask for: use null only when they say so.`)];
        const r = await found.sendRequest(prompt, {
          justification: 'Learn SE Harness uses it to create your exercises and review your work.',
          // This makes it answer in the requested format. It does nothing: only its data is read
          tools: [{ name: ANSWER_TOOL, description: 'Submits the answer', inputSchema: schema }],
          toolMode: vscode.LanguageModelChatToolMode.Required,
        }, cancellation.token);
        let text = '';
        for await (const part of r.stream) {
          // The answer is complete: do not wait for the stream to close
          if (part instanceof vscode.LanguageModelToolCallPart) { return part.input; }
          if (part instanceof vscode.LanguageModelTextPart) { text += part.value; }
        }
        if (cancellation.token.isCancellationRequested) { throw new Error('Canceled'); }
        return readJson(text);
      }));
    } catch (error) {
      if (timedOut) { throw new Error('GitHub Copilot took too long to answer. Try again.'); }
      if (error instanceof vscode.LanguageModelError && error.code === vscode.LanguageModelError.NoPermissions.name) {
        throw new Error('VS Code does not allow this extension to use GitHub Copilot. Allow it when VS Code asks, or choose another AI.');
      }
      if (/only available to VS Code/i.test(String(error))) {
        throw new Error(`GitHub Copilot does not let extensions use the model "${chosen?.name}". Choose Auto or another one.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      cancellation.dispose();
    }
  };
}
