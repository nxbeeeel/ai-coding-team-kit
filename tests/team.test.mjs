import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { script } from './helpers.mjs';

const read = (name) => readFileSync(script(name), 'utf8');
const front = (name) => read(name).split('---')[1];
const skillsOf = (agent) => (front(`agents/${agent}.md`).match(/^skills: \[(.*)\]$/m)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const AREAS = ['design-lead', 'app-lead', 'testing-lead', 'launch-lead'];

test('every skill an agent loads exists and can be preloaded', () => {
  const used = new Set();
  for (const file of readdirSync(script('agents'))) {
    for (const skill of skillsOf(file.replace('.md', ''))) {
      const name = skill.replace('ai-coding-team-kit:', '');
      assert.notEqual(name, skill, `${file}: ${skill} needs the plugin prefix`);
      assert.ok(existsSync(script(`skills/${name}/SKILL.md`)), skill);
      assert.doesNotMatch(front(`skills/${name}/SKILL.md`), /disable-model-invocation/);
      used.add(name);
    }
  }
  assert.equal(used.size, 6);
});

test('the reviewer stays read-only', () => {
  assert.match(front('agents/reviewer.md'), /^tools: Read, Grep, Glob$/m);
  assert.deepEqual(skillsOf('reviewer'), ['ai-coding-team-kit:sign-in-basics']);
});

test('area leads can use helpers, hand building to the builder and do not send the reviewer', () => {
  for (const area of AREAS) {
    const text = read(`agents/${area}.md`);
    assert.doesNotMatch(front(`agents/${area}.md`), /^(tools|disallowedTools):/m, area);
    assert.match(text, /ai-coding-team-kit:builder/, area);
    assert.match(text, /Do not send `ai-coding-team-kit:reviewer`/, area);
    assert.match(text, /You cannot say yes for the user/, area);
    assert.ok(read('agents/lead.md').includes(`ai-coding-team-kit:${area}`), area);
    assert.ok(read('templates/TEAM.md').includes(area), area);
  }
});

test('while an area lead is off, the lead is told to use its skill', () => {
  const text = read('agents/lead.md');
  assert.match(text, /No TEAM\.md means all are off/);
  for (const area of AREAS) for (const skill of skillsOf(area)) assert.ok(text.includes(skill), skill);
});

test('the lead reads LEARNINGS.md, and only a yes makes a lesson a fixed rule', () => {
  const text = read('agents/lead.md');
  assert.match(text, /DECISIONS\.md, LEARNINGS\.md, ASK-FIRST\.md/);
  assert.match(text, /only after a yes/);
  assert.match(text, /to 40 lines/);
});
