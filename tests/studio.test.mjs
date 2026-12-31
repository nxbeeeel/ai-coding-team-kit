import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runHook, sandbox, script } from './helpers.mjs';

const read = (name) => readFileSync(script(name), 'utf8');
const SKILLS = readdirSync(script('packs/studio/skills'));
const version = (path) => JSON.parse(read(path)).version;

test('the marketplace lists both plugins, and the pack is a separate one', () => {
  const list = JSON.parse(read('.claude-plugin/marketplace.json')).plugins;
  assert.deepEqual(list.map((p) => [p.name, p.source]), [['ai-coding-team-kit', './'], ['ai-coding-studio-pack', './packs/studio']]);
  assert.equal(JSON.parse(read('packs/studio/.claude-plugin/plugin.json')).name, 'ai-coding-studio-pack');
  assert.equal(version('.claude-plugin/plugin.json'), '0.4.0');
  assert.equal(version('packs/studio/.claude-plugin/plugin.json'), '0.1.0');
});

test('five skills, each drafts only and no invented claims, all loaded by the studio lead', () => {
  assert.equal(SKILLS.length, 5);
  const agent = read('packs/studio/agents/studio-lead.md');
  for (const name of SKILLS) {
    const text = read(`packs/studio/skills/${name}/SKILL.md`);
    assert.match(text, new RegExp(`^---\nname: ${name}\ndescription: `), name);
    assert.doesNotMatch(text, /disable-model-invocation/, name);
    assert.match(text, /Drafts only\./, name);
    assert.match(text, /without a clear yes to that exact step/, name);
    assert.match(text, /No invented reviews, numbers/, name);
    assert.ok(agent.includes(`ai-coding-studio-pack:${name}`), name);
  }
  assert.match(agent, /Do not send `ai-coding-team-kit:reviewer`/);
  assert.match(agent, /You cannot say yes for the user/);
  const video = read('packs/studio/skills/ai-video/SKILL.md');
  for (const rule of [/permission/, /copyrighted songs, film clips/, /label the video as AI-made/, /includes no video/]) assert.match(video, rule);
});

test('the main kit names the pack only as optional', () => {
  const lead = read('agents/lead.md');
  assert.match(lead, /applies only when your list of skills/);
  assert.match(lead, /off unless TEAM\.md has its line marked `on`/);
  assert.doesNotMatch(lead.split('---')[1], /studio/, 'nothing preloaded from a pack that may be missing');
});

test('TEAM.md names the studio lead only when the pack is installed', () => {
  const setup = (box, answers) =>
    execFileSync('node', [script('scripts/setup.mjs')], { cwd: box.project, input: JSON.stringify(answers), encoding: 'utf8' });
  const team = (box) => readFileSync(join(box.project, 'TEAM.md'), 'utf8');
  const without = sandbox();
  assert.match(setup(without, { teamOn: ['studio'] }), /unknown area lead "studio"/);
  assert.doesNotMatch(team(without), /studio|STUDIO/i);
  const off = sandbox();
  setup(off, { studio: true });
  assert.match(team(off), /^- studio-lead .*: off$/m);
  const on = sandbox();
  setup(on, { studio: true, teamOn: ['studio'] });
  assert.match(team(on), /^- studio-lead .*: on$/m);
});

test('the proof check covers the studio lead', () => {
  const out = runHook(sandbox(), 'proof-check', {
    hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'ai-coding-studio-pack:studio-lead', last_assistant_message: 'Done.',
  });
  assert.match(out, /block/);
});
