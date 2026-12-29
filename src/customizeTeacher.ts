import { existsSync } from 'node:fs';
import * as vscode from 'vscode';
import { CustomPrompts, TEACHER_PROMPTS, TeacherPrompt } from './core/prompts';

const RESTORE = { iconPath: new vscode.ThemeIcon('discard'), tooltip: 'Restore the original instructions' };

/** Lets the student open the teacher's instructions to change them, or restore the original ones. */
export async function customizeTeacher(prompts: CustomPrompts) {
  const list = vscode.window.createQuickPick<vscode.QuickPickItem & { id: TeacherPrompt }>();
  list.title = 'Customize the Teacher';
  list.placeholder = 'Which instructions do you want to change? They are used from the next review.';
  list.items = (Object.keys(TEACHER_PROMPTS) as TeacherPrompt[]).map((id) => {
    const changed = prompts.text(id) !== undefined;
    return {
      id, label: TEACHER_PROMPTS[id].title, detail: TEACHER_PROMPTS[id].detail,
      description: changed ? 'Customized' : '', buttons: changed ? [RESTORE] : [],
    };
  });
  const chosen = await new Promise<{ id: TeacherPrompt; restore: boolean } | undefined>((resolve) => {
    list.onDidAccept(() => resolve(list.selectedItems[0] && { id: list.selectedItems[0].id, restore: false }));
    list.onDidTriggerItemButton(({ item }) => resolve({ id: item.id, restore: true }));
    list.onDidHide(() => resolve(undefined));
    list.show();
  });
  list.dispose();
  if (!chosen) { return; }
  if (chosen.restore) { await restore(prompts, chosen.id); return; }
  await vscode.window.showTextDocument(vscode.Uri.file(prompts.open(chosen.id)), { preview: false });
}

async function restore(prompts: CustomPrompts, id: TeacherPrompt) {
  const { title } = TEACHER_PROMPTS[id];
  const answer = await vscode.window.showWarningMessage(`Restore the original instructions of "${title}"?`,
    { modal: true, detail: 'Your version goes to the trash.' }, 'Restore');
  const file = prompts.file(id);
  if (answer !== 'Restore' || !existsSync(file)) { return; }
  await vscode.workspace.fs.delete(vscode.Uri.file(file), { useTrash: true });
  void vscode.window.showInformationMessage(`The teacher uses the original instructions of "${title}" again.`);
}
