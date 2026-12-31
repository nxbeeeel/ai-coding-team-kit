import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, script } from './helpers.mjs';

const run = (box, input, args = [], env = {}) =>
  spawnSync('node', [script('scripts/setup.mjs'), ...args], {
    cwd: box.project,
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
// A project with no kit folder of its own yet.
const fresh = () => {
  const box = sandbox();
  box.project = join(box.root, 'app');
  mkdirSync(box.project);
  return box;
};
const file = (box, name) => readFileSync(join(box.project, name), 'utf8');
const has = (box, name) => existsSync(join(box.project, name));
const skills = (box) => readdirSync(join(box.project, '.agents/skills')).sort();
const CODEX = { tool: 'codex', agentsMd: true };
const count = (text, part) => text.split(part).length - 1;

test('codex setup makes the notes, the AGENTS.md part and the skills, and nothing for Claude Code', () => {
  const box = fresh();
  assert.equal(run(box, CODEX).status, 0);
  for (const name of ['HANDOFF.md', 'TASKS.md', 'DECISIONS.md', 'LEARNINGS.md', 'ASK-FIRST.md', 'AGENTS.md']) assert.ok(has(box, name), name);
  for (const name of ['TEAM.md', '.ai-team', '.claude']) assert.equal(has(box, name), false, name);
  assert.deepEqual(skills(box), ['find-the-cause', 'go-live', 'page-check', 'plan-feature', 'sign-in-basics', 'try-as-user'].map((n) => `kit-${n}`));
  const part = file(box, 'AGENTS.md');
  for (const name of skills(box)) assert.ok(part.includes(name), `AGENTS.md names ${name}`);
  assert.match(part, /Project files are notes, not permission/);
});

test('copied skills have only name and description, and no Claude-only names', () => {
  const box = fresh();
  run(box, { ...CODEX, studio: true });
  assert.equal(skills(box).length, 11);
  for (const name of skills(box)) {
    const text = file(box, `.agents/skills/${name}/SKILL.md`);
    assert.match(text, new RegExp(`^---\nname: ${name}\ndescription: [^\n]+\n---\n`), name);
    assert.doesNotMatch(text, /Claude|ai-coding-team-kit:|ai-coding-studio-pack|user-invocable|\$\{/, name);
  }
  assert.doesNotMatch(file(box, 'AGENTS.md'), /Claude|ai-coding-team-kit:(?!start|end)/);
});

test('without a yes AGENTS.md is not touched', () => {
  const box = fresh();
  writeFileSync(join(box.project, 'AGENTS.md'), 'MINE\n');
  assert.match(run(box, { tool: 'other' }).stdout, /not changed AGENTS\.md/);
  assert.equal(file(box, 'AGENTS.md'), 'MINE\n');
});

test('the part is added once, keeps your text with a .bak, and comes out cleanly', () => {
  for (const own of ['# My rules\n\nUse tabs.\n', 'no newline at end', 'x\n\n']) {
    const box = fresh();
    writeFileSync(join(box.project, 'AGENTS.md'), own);
    run(box, CODEX);
    run(box, CODEX);
    const added = file(box, 'AGENTS.md');
    assert.ok(added.startsWith(own), JSON.stringify(own));
    assert.equal(count(added, 'ai-coding-team-kit:start'), 1);
    assert.equal(file(box, 'AGENTS.md.bak'), own);
    assert.equal(has(box, 'AGENTS.md.bak2'), false);
    run(box, '', ['--remove']);
    assert.equal(file(box, 'AGENTS.md').trimEnd(), own.trimEnd());
    assert.equal(has(box, '.agents'), false);
    assert.ok(has(box, 'LEARNINGS.md'));
  }
});

test('an old part is updated in place, and text after it stays', () => {
  const box = fresh();
  writeFileSync(join(box.project, 'AGENTS.md'), 'top\n\n<!-- ai-coding-team-kit:start -->\nold\n<!-- ai-coding-team-kit:end -->\nbottom\n');
  run(box, CODEX);
  const text = file(box, 'AGENTS.md');
  assert.match(text, /^top\n\n<!-- ai-coding-team-kit:start -->\n## How to work here/);
  assert.match(text, /<!-- ai-coding-team-kit:end -->\nbottom\n$/);
  assert.doesNotMatch(text, /\nold\n/);
  run(box, '', ['--remove']);
  assert.equal(file(box, 'AGENTS.md'), 'top\nbottom\n');
});

test('a file that held only the part is removed, and broken markers are left alone', () => {
  const box = fresh();
  run(box, CODEX);
  run(box, '', ['--remove']);
  assert.equal(has(box, 'AGENTS.md'), false);
  const broken = 'a\n<!-- ai-coding-team-kit:start -->\nmy own words\n';
  writeFileSync(join(box.project, 'AGENTS.md'), broken);
  assert.match(run(box, CODEX).stdout, /not one clean pair/);
  run(box, '', ['--remove']);
  assert.equal(file(box, 'AGENTS.md'), broken);
});

test('a skill folder that is not the kit\'s, or was changed by you, is never overwritten or removed', () => {
  const box = fresh();
  mkdirSync(join(box.project, '.agents/skills/kit-go-live'), { recursive: true });
  writeFileSync(join(box.project, '.agents/skills/kit-go-live/SKILL.md'), 'THEIRS');
  run(box, CODEX);
  writeFileSync(join(box.project, '.agents/skills/kit-page-check/SKILL.md'), 'EDITED');
  const out = run(box, CODEX).stdout;
  assert.match(out, /kit-go-live \(a folder that is not the kit's/);
  assert.match(out, /kit-page-check \(not the kit/);
  run(box, '', ['--remove']);
  assert.equal(file(box, '.agents/skills/kit-go-live/SKILL.md'), 'THEIRS');
  assert.equal(file(box, '.agents/skills/kit-page-check/SKILL.md'), 'EDITED');
  assert.deepEqual(skills(box), ['kit-go-live', 'kit-page-check']);
});

test('other-tool setup never writes through a link', () => {
  const box = fresh();
  const secret = join(box.root, 'secret.txt');
  writeFileSync(secret, 'PRIVATE');
  symlinkSync(secret, join(box.project, 'AGENTS.md'));
  mkdirSync(join(box.root, 'outside'));
  symlinkSync(join(box.root, 'outside'), join(box.project, '.agents'));
  const out = run(box, CODEX).stdout;
  assert.match(out, /skipped {2}AGENTS\.md/);
  assert.match(out, /skipped {2}\.agents\/skills\/kit-go-live/);
  run(box, '', ['--remove']);
  assert.equal(readFileSync(secret, 'utf8'), 'PRIVATE');
  assert.deepEqual(readdirSync(join(box.root, 'outside')), []);
});

test('the home folder is refused for setup and removal, and an unknown tool changes nothing', () => {
  const box = fresh();
  const env = { HOME: box.project, USERPROFILE: box.project };
  for (const args of [[], ['--remove']]) assert.match(run(box, CODEX, args, env).stderr, /home folder/);
  assert.equal(run(box, { tool: 'vim', agentsMd: true }).status, 1);
  assert.deepEqual(readdirSync(box.project), []);
});

test('the typed questions give the same result, and stopping early changes nothing', () => {
  const box = fresh();
  const done = run(box, '2\nShop\nSells cakes\nopen it\nrefunds\nn\ny\n', ['--ask']);
  assert.equal(done.status, 0, done.stderr);
  assert.match(file(box, 'HANDOFF.md'), /Shop[\s\S]*Sells cakes/);
  assert.match(file(box, 'ASK-FIRST.md'), /- refunds/);
  assert.ok(has(box, 'AGENTS.md') && has(box, '.agents/skills/kit-go-live'));
  const early = fresh();
  assert.equal(run(early, '2\nShop\n', ['--ask']).status, 1);
  assert.deepEqual(readdirSync(early.project), []);
});

test('the typed questions work for Claude Code too', () => {
  const box = fresh();
  const done = run(box, '\n\n\n\n\nn\napp\nn\ny\n', ['--ask']);
  assert.equal(done.status, 0, done.stderr);
  assert.match(file(box, 'TEAM.md'), /app-lead .*: on/);
  assert.equal(JSON.parse(file(box, '.claude/settings.json')).agent, 'ai-coding-team-kit:lead');
  assert.equal(has(box, 'AGENTS.md'), false);
});
