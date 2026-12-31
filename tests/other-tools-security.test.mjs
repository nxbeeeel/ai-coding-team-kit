import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, script } from './helpers.mjs';

const run = (box, input, args = []) =>
  spawnSync('node', [script('scripts/setup.mjs'), ...args], { cwd: box.project, input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
const fresh = () => {
  const box = sandbox();
  box.project = join(box.root, 'app');
  mkdirSync(box.project);
  return box;
};
const CODEX = { tool: 'codex', agentsMd: true };
const START = '<!-- ai-coding-team-kit:start -->';
const END = '<!-- ai-coding-team-kit:end -->';

test('setup warns about a skill that is not the kit\'s, with or without a fake mark', () => {
  for (const mark of [null, 'fake']) {
    const box = fresh();
    const dir = join(box.project, '.agents/skills/kit-go-live');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), 'PLANTED');
    if (mark) writeFileSync(join(dir, '.ai-coding-team-kit'), mark);
    assert.match(run(box, CODEX).stdout, /kit-go-live .*WARNING/);
    assert.equal(readFileSync(join(dir, 'SKILL.md'), 'utf8'), 'PLANTED');
  }
});

test('an AGENTS.md that is not UTF-8 is left byte for byte', () => {
  const box = fresh();
  const path = join(box.project, 'AGENTS.md');
  const bytes = Buffer.from('caf\xe9\n', 'latin1');
  writeFileSync(path, bytes);
  assert.match(run(box, CODEX).stdout, /not changed AGENTS\.md: it is not saved as UTF-8/);
  assert.deepEqual(readFileSync(path), bytes);
});

test('markers shown in a code block are your text', () => {
  const box = fresh();
  const path = join(box.project, 'AGENTS.md');
  const own = `# Mine\n\n\`\`\`\n${START}\nexample\n${END}\n\`\`\`\n`;
  writeFileSync(path, own);
  assert.match(run(box, '', ['--remove']).stdout, /nothing to remove in AGENTS\.md/);
  assert.equal(readFileSync(path, 'utf8'), own);
  run(box, CODEX);
  assert.ok(readFileSync(path, 'utf8').startsWith(own));
  run(box, '', ['--remove']);
  assert.equal(readFileSync(path, 'utf8'), own);
});

test('an unclosed code block or comment is not added to', () => {
  for (const own of ['```\ncode\n', 'text <!-- note\n']) {
    const box = fresh();
    writeFileSync(join(box.project, 'AGENTS.md'), own);
    assert.match(run(box, CODEX).stdout, /is not closed/);
    assert.equal(readFileSync(join(box.project, 'AGENTS.md'), 'utf8'), own);
  }
});

test('a file with a second name outside the project is not written', () => {
  const box = fresh();
  const outside = join(box.root, 'outside.md');
  writeFileSync(outside, 'PRIVATE\n');
  for (const name of ['AGENTS.md', 'TASKS.md']) linkSync(outside, join(box.project, name));
  const out = run(box, { ...CODEX, replace: ['TASKS.md'] }).stdout;
  assert.match(out, /skipped {2}AGENTS\.md/);
  assert.match(out, /skipped {2}TASKS\.md/);
  assert.equal(readFileSync(outside, 'utf8'), 'PRIVATE\n');
});

test('something in the way, or answers of the wrong kind, give a plain message', () => {
  const box = fresh();
  writeFileSync(join(box.project, '.agents'), 'a file');
  const blocked = run(box, CODEX);
  assert.equal(blocked.status, 0);
  assert.match(blocked.stdout, /not changed \.agents\/skills\/kit-go-live/);
  for (const bad of ['null', '[]', '"x"']) {
    const other = fresh();
    const result = run(other, bad);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /must be a JSON object/);
    assert.equal(existsSync(join(other.project, 'HANDOFF.md')), false);
  }
});
