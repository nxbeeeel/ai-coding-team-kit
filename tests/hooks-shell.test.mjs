// Runs the command strings in hooks.json the way macOS and Linux do (sh -c).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { sandbox, script } from './helpers.mjs';

const hooks = Object.values(JSON.parse(readFileSync(script('hooks/hooks.json'), 'utf8')).hooks).flat().flatMap((g) => g.hooks);
const skip = process.platform === 'win32';

function run(command, path, box) {
  return spawnSync('/bin/sh', ['-c', command.replaceAll('${CLAUDE_PLUGIN_ROOT}', script('.'))], {
    input: JSON.stringify({ hook_event_name: 'PreCompact', cwd: box.project }),
    encoding: 'utf8',
    env: { PATH: path, CLAUDE_PROJECT_DIR: box.project, CLAUDE_PLUGIN_DATA: box.data },
  });
}

test('without Node every hook does nothing, and one says why', { skip }, () => {
  const box = sandbox();
  const out = hooks.map((hook) => {
    const done = run(hook.command, '/nonexistent', box);
    assert.equal(done.status, 0, hook.command);
    assert.equal(done.stderr, '', hook.command);
    return done.stdout;
  }).filter(Boolean);
  assert.equal(out.length, 1);
  assert.match(JSON.parse(out[0]).systemMessage, /Node\.js was not found/);
});

test('with Node the warning is silent and the hooks run', { skip }, () => {
  const box = sandbox();
  writeFileSync(join(box.project, 'HANDOFF.md'), '# x');
  const path = [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter);
  assert.equal(run(hooks.find((h) => h.command.includes('echo')).command, path, box).stdout, '');
  assert.match(run(hooks.find((h) => h.command.includes('save-notes')).command, path, box).stdout, /HANDOFF\.md/);
});
