import { claude } from '../core/claude';
import { codex } from '../core/codex';
import { AskAI, PROVIDERS } from '../core/ai';

/** "sonnet", "codex" or "codex:model". Claude counts dollars and Codex, thousands of tokens. */
export function liveAI(chosen = 'sonnet') {
  const [provider, model = PROVIDERS.codex.model] = chosen.split(':');
  return provider === 'codex'
    ? { unit: 'thousand tokens', create: (onSpend: (n: number) => void): AskAI => codex(model, (t) => onSpend(t / 1000)) }
    : { unit: '$', create: (onSpend: (n: number) => void): AskAI => claude(chosen, onSpend) };
}
