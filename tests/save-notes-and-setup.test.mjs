import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runHook, sandbox, script } from './helpers.mjs';

const compact = { hook_event_name: 'PreCompact', trigger: 'auto' };

test('reminds before and after a chat is shortened, only in set-up projects', () => {
  const box = sandbox();
  assert.equal(runHook(box, 'save-notes', compact), '', 'silent without HANDOFF.md');
  writeFileSync(join(box.project, 'HANDOFF.md'), '# x');
  assert.match(runHook(box, 'save-notes', compact), /HANDOFF\.md/);
  assert.match(runHook(box, 'save-notes', { hook_event_name: 'SessionStart', source: 'compact' }), /HANDOFF\.md/);
  assert.equal(runHook(box, 'save-notes', { hook_event_name: 'SessionStart', source: 'startup' }), '');
});

test('save-notes: off switch and bad input', () => {
  const box = sandbox({ enabled: false });
  writeFileSync(join(box.project, 'HANDOFF.md'), '# x');
  assert.equal(runHook(box, 'save-notes', compact), '');
  assert.equal(runHook(box, 'save-notes', compact, { AI_TEAM_OFF: '1' }), '');
  assert.equal(runHook(box, 'save-notes', 'junk'), '');
});

const setup = (box, answers) =>
  execFileSync('node', [script('scripts/setup.mjs')], { cwd: box.project, input: JSON.stringify(answers), encoding: 'utf8' });
const read = (box, name) => readFileSync(join(box.project, name), 'utf8');

test('setup creates the files', () => {
  const box = sandbox();
  const out = setup(box, { project: 'Shop', about: 'Sells tea.', check: 'npm test', askFirst: ['Changing prices'] });
  assert.equal(out.match(/^created/gm).length, 7);
  assert.match(read(box, 'LEARNINGS.md'), /## Fixed rules[\s\S]*## Lessons/);
  assert.ok(read(box, 'LEARNINGS.md').split('\n').length < 15);
  assert.equal(read(box, 'TEAM.md').match(/: off$/gm).length, 4, 'all area leads off by default');
  assert.match(read(box, 'HANDOFF.md'), /Sells tea\./);
  assert.match(read(box, 'ASK-FIRST.md'), /- Changing prices/);
  assert.equal(JSON.parse(read(box, '.ai-team/settings.json')).enabled, true);
});

test('setup never overwrites unless told, and keeps a copy', () => {
  const box = sandbox();
  writeFileSync(join(box.project, 'TASKS.md'), 'my own list');
  assert.match(setup(box, {}), /kept {5}TASKS\.md/);
  assert.equal(read(box, 'TASKS.md'), 'my own list');
  setup(box, { replace: ['TASKS.md'] });
  assert.equal(read(box, 'TASKS.md.bak'), 'my own list');
  setup(box, { replace: ['TASKS.md'] });
  assert.equal(read(box, 'TASKS.md.bak'), 'my own list', 'first copy is not overwritten');
  assert.ok(existsSync(join(box.project, 'TASKS.md.bak2')));
});

const claudeFile = '.claude/settings.json';
const writeClaude = (box, text) => {
  mkdirSync(join(box.project, '.claude'), { recursive: true });
  writeFileSync(join(box.project, claudeFile), text);
};

test('setup leaves Claude settings alone without a yes', () => {
  const box = sandbox();
  setup(box, { project: 'x' });
  setup(box, { askRules: 'yes', leadByDefault: 1 });
  assert.ok(!existsSync(join(box.project, claudeFile)));
});

test('setup --show lists the rules and changes nothing', () => {
  const box = sandbox();
  const out = execFileSync('node', [script('scripts/setup.mjs'), '--show'], { cwd: box.project, encoding: 'utf8' });
  assert.match(out, /Bash\(git push \*\)/);
  assert.match(out, /"agent" value: none/);
  assert.ok(!existsSync(join(box.project, claudeFile)) && !existsSync(join(box.project, 'TASKS.md')));
});

test('askRules and leadByDefault are separate', () => {
  const box = sandbox();
  setup(box, { askRules: true });
  const rules = JSON.parse(read(box, claudeFile));
  assert.equal(rules.agent, undefined);
  for (const rule of ['Bash(git push *)', 'Bash(npm publish *)', 'Bash(vercel *)']) assert.ok(rules.permissions.ask.includes(rule), rule);
  const other = sandbox();
  setup(other, { leadByDefault: true });
  assert.deepEqual(JSON.parse(read(other, claudeFile)), { agent: 'ai-coding-team-kit:lead' });
});

test('merging keeps everything else and a copy, and runs twice without repeats', () => {
  const box = sandbox();
  const old = JSON.stringify({ model: 'x', permissions: { allow: ['Read'], ask: ['Bash(rm *)', 'Bash(git push *)'] } });
  writeClaude(box, old);
  setup(box, { askRules: true, leadByDefault: true });
  const now = JSON.parse(read(box, claudeFile));
  assert.equal(now.model, 'x');
  assert.deepEqual(now.permissions.allow, ['Read']);
  assert.equal(now.permissions.ask[0], 'Bash(rm *)');
  assert.equal(new Set(now.permissions.ask).size, now.permissions.ask.length);
  assert.equal(now.agent, 'ai-coding-team-kit:lead');
  assert.equal(read(box, `${claudeFile}.bak`), old);
  setup(box, { askRules: true, leadByDefault: true });
  assert.ok(!existsSync(join(box.project, `${claudeFile}.bak2`)), 'nothing to change, so no new copy');
});

test('a different agent is kept unless replacing is agreed, and says so', () => {
  const box = sandbox();
  writeClaude(box, '{"agent":"mine"}');
  assert.match(setup(box, { leadByDefault: true }), /NOT set.*"mine"/);
  assert.equal(read(box, claudeFile), '{"agent":"mine"}');
  assert.match(setup(box, { leadByDefault: true, replaceAgent: true }), /replaced "mine"/);
  assert.equal(JSON.parse(read(box, claudeFile)).agent, 'ai-coding-team-kit:lead');
});

test('a settings file that cannot be merged safely is not touched', () => {
  for (const bad of ['{ "model": "x", }', '[]', '{"permissions":{"ask":"Bash"}}']) {
    const box = sandbox();
    writeClaude(box, bad);
    const run = spawnSync('node', [script('scripts/setup.mjs')], { cwd: box.project, input: '{"askRules":true,"leadByDefault":true}', encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /nothing in it was changed/);
    assert.equal(read(box, claudeFile), bad);
    assert.ok(!existsSync(join(box.project, `${claudeFile}.bak`)));
  }
});

test('Windows also gets PowerShell rules', async () => {
  const { askRules } = await import('../scripts/claude-settings.mjs');
  assert.ok(askRules('win32').includes('PowerShell(git push *)'));
  assert.ok(!askRules('linux').some((rule) => rule.startsWith('PowerShell')));
});

test('setup switches on only the area leads named, and never rewrites TEAM.md unasked', () => {
  const box = sandbox();
  const out = setup(box, { teamOn: ['design', 'Launch-lead', 'sales'] });
  const team = read(box, 'TEAM.md');
  assert.match(team, /design-lead .*: on$/m);
  assert.match(team, /launch-lead .*: on$/m);
  assert.match(team, /app-lead .*: off$/m);
  assert.match(team, /testing-lead .*: off$/m);
  assert.match(out, /unknown area lead "sales"/);
  assert.match(setup(box, {}), /kept {5}TEAM\.md/);
  assert.equal(read(box, 'TEAM.md'), team);
  setup(box, { replace: ['TEAM.md'] });
  assert.equal(read(box, 'TEAM.md.bak'), team);
});

test('setup adds LEARNINGS.md to an older project and never writes over it', () => {
  const box = sandbox();
  writeFileSync(join(box.project, 'HANDOFF.md'), 'mine');
  assert.match(setup(box, {}), /created {2}LEARNINGS\.md/);
  writeFileSync(join(box.project, 'LEARNINGS.md'), 'my lessons');
  assert.match(setup(box, {}), /kept {5}LEARNINGS\.md/);
  assert.equal(read(box, 'LEARNINGS.md'), 'my lessons');
  setup(box, { replace: ['LEARNINGS.md'] });
  assert.equal(read(box, 'LEARNINGS.md.bak'), 'my lessons');
});
