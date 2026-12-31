import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsProof } from '../hooks/proof-check.mjs';
import { runHook, sandbox } from './helpers.mjs';

const stop = (box, report, extra = {}, env) =>
  runHook(box, 'proof-check', {
    hook_event_name: 'SubagentStop',
    agent_id: 'h1',
    agent_type: 'ai-coding-team-kit:builder',
    stop_hook_active: false,
    last_assistant_message: report,
    ...extra,
  }, env);

const handback = (box, message) =>
  runHook(box, 'proof-check', {
    hook_event_name: 'PreToolUse',
    tool_name: 'SubagentHandback',
    agent_id: 'h1',
    agent_type: 'ai-coding-team-kit:builder',
    tool_input: { message },
  });

test('asks once when done has no proof, never twice', () => {
  const box = sandbox();
  assert.equal(JSON.parse(stop(box, 'All done, I fixed it.')).decision, 'block');
  assert.equal(stop(box, 'Still done.'), '');
  assert.equal(stop(sandbox(), 'Done.', { stop_hook_active: true }), '');
});

test('accepts proof, or a reason why there is none', () => {
  for (const report of [
    'Fixed.\nProof: npm test printed 12 passing',
    'Done. **Proof:** screenshot at shots/a.png',
    'Added it.\n# pass 14',
    'Done.\nProof: not possible because there is no test setup',
  ]) {
    assert.equal(stop(sandbox(), report), '', report);
  }
  assert.ok(needsProof('Done, no proof needed'), 'the word proof alone is not proof');
});

test('leaves other reports alone', () => {
  const box = sandbox();
  assert.equal(stop(box, 'The settings are read in config.js.'), '');
  assert.equal(stop(box, 'Done. PASS', { agent_type: 'ai-coding-team-kit:reviewer' }), '');
  assert.equal(stop(box, 'Search done.', { agent_type: 'Explore' }), '');
  assert.equal(stop(box, 'Done.', { agent_type: '' }), '');
  assert.equal(stop(box, 'Done.', { agent_type: 'general-purpose' }), '');
  assert.equal(stop(box, 'Done.', { agent_type: 'other-plugin:builder' }), '');
});

test('report sent with SubagentHandback is checked once', () => {
  const box = sandbox();
  assert.equal(JSON.parse(handback(box, 'Fixed it.')).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(handback(box, 'Fixed it.'), '', 'second try passes');
  assert.equal(stop(box, 'Done.'), '', 'not asked again at stop');
  const good = sandbox();
  assert.equal(handback(good, 'Fixed. Proof: npm test, 3 passing'), '');
  assert.equal(stop(good, 'Done.'), '', 'closing words after a good report are fine');
});

test('off switch', () => {
  assert.equal(stop(sandbox({ enabled: false }), 'Done.'), '');
  assert.equal(stop(sandbox({ proofCheck: { enabled: false } }), 'Done.'), '');
  assert.equal(stop(sandbox(), 'Done.', {}, { AI_TEAM_OFF: '1' }), '');
});

test('fails open', () => {
  const box = sandbox('{ broken');
  assert.equal(runHook(box, 'proof-check', 'junk'), '');
  assert.equal(stop(box, undefined), '');
  assert.equal(stop(box, 'Done.', {}, { CLAUDE_PLUGIN_DATA: '/dev/null/nope' }), '');
});

test('area leads are asked for proof too, the lead and reviewer are not', () => {
  for (const area of ['design', 'app', 'testing', 'launch']) {
    const out = stop(sandbox(), 'All done.', { agent_type: `ai-coding-team-kit:${area}-lead` });
    assert.equal(JSON.parse(out).decision, 'block', area);
  }
  for (const agent_type of ['ai-coding-team-kit:lead', 'ai-coding-team-kit:reviewer', 'other:app-lead']) {
    assert.equal(stop(sandbox(), 'All done.', { agent_type }), '', agent_type);
  }
});

test('an area lead and its builder are each asked once', () => {
  const box = sandbox();
  assert.match(stop(box, 'Done.', { agent_id: 'builder1' }), /block/);
  assert.match(stop(box, 'Done.', { agent_id: 'lead1', agent_type: 'ai-coding-team-kit:app-lead' }), /block/);
});
