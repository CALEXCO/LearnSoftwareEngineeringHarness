import * as vscode from 'vscode';

/** Shows a notice with a cancel button. If it is canceled, returns undefined. */
export async function withNotice<T>(title: string, task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
  const control = new AbortController();
  return vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title, cancellable: true },
    async (_, token) => {
      token.onCancellationRequested(() => control.abort());
      try {
        return await task(control.signal);
      } catch (error) {
        if (control.signal.aborted) { return undefined; }
        throw error;
      }
    },
  );
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Creates a turn: only one thing is done at a time. Meanwhile, other clicks do nothing, or what onBusy says. */
export function createTurn(onBusy?: () => void) {
  let busy = false;
  return async (task: () => Promise<void>) => {
    if (busy) { onBusy?.(); return; }
    busy = true;
    try {
      await task();
    } catch (error) {
      void vscode.window.showErrorMessage(messageOf(error));
    } finally {
      busy = false;
    }
  };
}
