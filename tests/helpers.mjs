import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const script = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

// A throwaway project folder and plugin data folder.
export function sandbox(settings) {
  const root = mkdtempSync(join(tmpdir(), 'kit-test-'));
  const project = join(root, 'project');
  mkdirSync(join(project, '.ai-team'), { recursive: true });
  if (settings !== undefined) {
    writeFileSync(join(project, '.ai-team', 'settings.json'), typeof settings === 'string' ? settings : JSON.stringify(settings));
  }
  return { root, project, data: join(root, 'data') };
}

// Runs a hook the way Claude Code does: JSON on stdin, output on stdout.
export function runHook(box, hook, input, env = {}) {
  return execFileSync('node', [script(`hooks/${hook}.mjs`)], {
    input: typeof input === 'string' ? input : JSON.stringify({ session_id: 's1', cwd: box.project, ...input }),
    encoding: 'utf8',
    env: { PATH: process.env.PATH, CLAUDE_PROJECT_DIR: box.project, CLAUDE_PLUGIN_DATA: box.data, ...env },
  });
}
