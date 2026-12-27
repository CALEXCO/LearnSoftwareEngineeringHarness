// Checks the syntax of every file without running it. The student's own tests count only with --with-tests.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const withTests = process.argv.includes('--with-tests');
for (const file of readdirSync('.', { recursive: true })) {
  if (!file.endsWith('.js') || (file.endsWith('.test.js') && !withTests)) { continue; }
  const { status } = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (status !== 0) { process.exitCode = 1; }
}
