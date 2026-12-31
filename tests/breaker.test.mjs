import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runHook, sandbox } from './helpers.mjs';

const bash = (command, extra) => ({ tool_name: 'Bash', tool_input: { command }, ...extra });
const pre = (box, call, env) => runHook(box, 'breaker', { hook_event_name: 'PreToolUse', ...call }, env);
const post = (box, call, env) => runHook(box, 'breaker', { hook_event_name: 'PostToolUse', ...call }, env);
const denied = (out) => out !== '' && JSON.parse(out).hookSpecificOutput.permissionDecision === 'deny';

function repeat(box, call, times, env) {
  let last = '';
  for (let i = 0; i < times; i++) {
    assert.equal(pre(box, call, env), '', `call ${i + 1} must be allowed`);
    last = post(box, call, env);
  }
  return last;
}

test('warns at the limit, then refuses the next identical call', () => {
  const box = sandbox();
  assert.match(repeat(box, bash('ls'), 5), /warning/);
  assert.ok(denied(pre(box, bash('ls'))));
  assert.ok(denied(pre(box, bash('ls'))), 'stays refused');
});

test('failed calls count too', () => {
  const box = sandbox({ loopBreaker: { maxIdenticalCalls: 2 } });
  for (let i = 0; i < 2; i++) runHook(box, 'breaker', { hook_event_name: 'PostToolUseFailure', ...bash('npm test') });
  assert.ok(denied(pre(box, bash('npm test'))));
});

test('leaves normal work alone', () => {
  const box = sandbox();
  for (let i = 0; i < 20; i++) {
    const call = i % 2 ? bash('npm test') : { tool_name: 'Edit', tool_input: { file_path: 'a.js', old_string: String(i) } };
    assert.equal(pre(box, call), '');
    assert.equal(post(box, call), '');
  }
});

test('a different call, a new user message or another helper is not blocked', () => {
  const box = sandbox({ loopBreaker: { maxIdenticalCalls: 2 } });
  repeat(box, bash('ls'), 2);
  assert.equal(pre(box, bash('pwd')), '');
  assert.equal(pre(box, bash('ls', { agent_id: 'h1' })), '');
  assert.ok(denied(pre(box, bash('ls'))));
  runHook(box, 'breaker', { hook_event_name: 'UserPromptSubmit' });
  assert.equal(pre(box, bash('ls')), '');
});

function chatLog(box, tokens) {
  const file = join(box.root, 'chat.jsonl');
  const line = (id, sessionId) =>
    JSON.stringify({ type: 'assistant', sessionId, message: { id, usage: { input_tokens: tokens, output_tokens: 0 } } });
  // The same reply twice, and a line copied from another session: counted once.
  writeFileSync(file, `${line('m1', 's1')}\n${line('m1', 's1')}\n${line('m2', 'other')}\n`);
  return file;
}

const small = { usageCap: { enabled: true, maxTokens: 1_000_000 } };

test('usage: warns once before the limit', () => {
  const box = sandbox(small);
  const call = bash('ls', { transcript_path: chatLog(box, 850_000) });
  assert.equal(pre(box, call), '');
  assert.match(post(box, call), /850,000 of 1,000,000/);
  assert.equal(post(box, call), '');
});

test('usage: stops at the limit but allows asking and the handoff file', () => {
  const box = sandbox(small);
  const log = chatLog(box, 1_200_000);
  const at = (tool_name, tool_input) => pre(box, { tool_name, tool_input, transcript_path: log });
  assert.ok(denied(at('Bash', { command: 'ls' })));
  assert.ok(denied(at('Agent', { prompt: 'x' })));
  assert.equal(at('AskUserQuestion', {}), '');
  assert.equal(at('Write', { file_path: join(box.project, 'HANDOFF.md') }), '');
  assert.equal(at('Read', { file_path: 'TASKS.md' }), '');
  assert.ok(denied(at('Write', { file_path: join(box.project, 'app.js') })));
  assert.ok(denied(at('Write', { file_path: join(box.root, 'HANDOFF.md') })), 'outside the project');
  assert.ok(denied(at('Write', { file_path: join(box.project, '.ai-team', 'settings.json') })), 'cannot raise its own limit');
});

test('off switch: settings file and environment', () => {
  for (const [settings, env] of [[{ enabled: false, loopBreaker: { maxIdenticalCalls: 1 } }, {}], [{ loopBreaker: { maxIdenticalCalls: 1 } }, { AI_TEAM_OFF: '1' }]]) {
    const box = sandbox(settings);
    repeat(box, bash('ls'), 4, env);
  }
});

test('each check can be switched off alone', () => {
  const box = sandbox({ loopBreaker: { enabled: false }, usageCap: { enabled: false, maxTokens: 1 } });
  repeat(box, bash('ls', { transcript_path: chatLog(box, 500) }), 8);
});

test('fails open', () => {
  const box = sandbox('{ not json');
  assert.equal(runHook(box, 'breaker', 'not json either'), '');
  assert.equal(runHook(box, 'breaker', 'null'), '');
  assert.equal(pre(box, bash('ls', { transcript_path: '/does/not/exist' })), '');
  assert.equal(pre(box, bash('ls'), { CLAUDE_PLUGIN_DATA: '/dev/null/nope' }), '');
  const wrongKinds = sandbox({ loopBreaker: { maxIdenticalCalls: 'one', ignoreTools: ['('] }, usageCap: null });
  assert.equal(pre(wrongKinds, bash('ls')), '');
});
