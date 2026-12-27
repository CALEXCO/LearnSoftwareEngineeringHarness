import * as vscode from 'vscode';
import { copilot, copilotModels } from './copilot';
import { claude } from './core/claude';
import { codex, codexModels } from './core/codex';
import { isProvider, AskAI, Provider, PROVIDERS } from './core/ai';

const settings = () => vscode.workspace.getConfiguration('learnSE');

/** The AI that the student has chosen */
export function chosenAI(): { provider: Provider; name: string; model: string } {
  const chosen = settings().get('ai');
  const provider = isProvider(chosen) ? chosen : 'claude';
  const { name, model } = PROVIDERS[provider];
  return { provider, name, model: settings().get<string>(`${provider}Model`)?.trim() || model };
}

export function askAI(): AskAI {
  const { provider, model } = chosenAI();
  return { claude, codex, copilot }[provider](model);
}

async function modelsOf(provider: Provider): Promise<{ id: string; name: string }[]> {
  if (provider === 'copilot') { return (await copilotModels()).map((m) => ({ id: m.id, name: m.name })); }
  return (provider === 'codex' ? await codexModels() : ['sonnet', 'opus', 'haiku']).map((id) => ({ id, name: id }));
}

/** Asks which AI and which model to use, and saves it for all folders. */
export async function chooseAI() {
  const current = chosenAI();
  const detail: Record<Provider, string> = {
    claude: 'Uses the claude command and your Claude account',
    codex: 'Uses the codex command and your ChatGPT account',
    copilot: 'Uses the GitHub account that is signed in to VS Code',
  };
  const ai = await vscode.window.showQuickPick(
    (Object.keys(PROVIDERS) as Provider[]).map((id) => ({
      id, label: `${id === current.provider ? '$(check) ' : ''}${PROVIDERS[id].name}`, detail: detail[id],
    })), { placeHolder: 'Which AI should create your exercises and review your work?' });
  if (!ai) { return; }
  const models = await modelsOf(ai.id);
  if (ai.id === 'copilot' && models.length === 0) {
    void vscode.window.showWarningMessage('GitHub Copilot is not available. Sign in to GitHub in VS Code first.');
    return;
  }
  const currentModel = settings().get<string>(`${ai.id}Model`) || PROVIDERS[ai.id].model || 'auto';
  const model = models.length === 0 ? { id: currentModel } : await vscode.window.showQuickPick(
    // The current one goes first: it is the one highlighted when the list opens
    models.sort((a, b) => Number(b.id === currentModel) - Number(a.id === currentModel))
      .map((m) => ({ id: m.id, label: `${m.id === currentModel ? '$(check) ' : ''}${m.name}` })),
    { placeHolder: `Which ${PROVIDERS[ai.id].name} model?` });
  if (!model) { return; }
  await settings().update(`${ai.id}Model`, model.id, vscode.ConfigurationTarget.Global);
  await settings().update('ai', ai.id, vscode.ConfigurationTarget.Global);
}
