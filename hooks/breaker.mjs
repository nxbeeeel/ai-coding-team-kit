#!/usr/bin/env node
// Loop and usage breaker.
// Loop: the same tool with the same input many times in a row is refused.
// Usage: past a token limit, work stops, except asking you and writing the
// handoff files. A warning comes first in both cases.

import { createHash } from 'node:crypto';
import { basename, resolve } from 'node:path';
import { emit, loadSettings, matchesAny, projectDir, readInput, stateFile, withState } from './lib.mjs';
import { updateUsage } from './usage.mjs';

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
}

function callKey(input) {
  return createHash('sha256').update(JSON.stringify([input.tool_name, sortKeys(input.tool_input ?? null)])).digest('hex');
}

const format = (n) => Math.round(n).toLocaleString('en-US');

// Writing a handoff file inside the project is still allowed at the limit.
function isHandoffWrite(input, cap) {
  if (!/^(Read|Write|Edit)$/.test(String(input.tool_name))) return false;
  const path = input.tool_input?.file_path;
  if (typeof path !== 'string') return false;
  const root = resolve(projectDir(input));
  return cap.handoffFiles.includes(basename(path)) && resolve(root, path) === resolve(root, basename(path));
}

function deny(reason) {
  emit({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
}

function before(input, settings, state) {
  const tool = String(input.tool_name || '');
  const cap = settings.usageCap;
  if (cap.enabled && cap.maxTokens > 0) {
    const used = updateUsage(state, input.transcript_path, input.session_id);
    if (used >= cap.maxTokens && !matchesAny(tool, cap.alwaysAllowTools) && !isHandoffWrite(input, cap)) {
      return (
        `Usage breaker: this session has used ${format(used)} tokens and the limit is ${format(cap.maxTokens)}. ` +
        `Stop working now. Write where things stand in ${cap.handoffFiles[0] || 'HANDOFF.md'} (still allowed), tell the user, ` +
        'and ask whether to continue. Only the user may raise the limit, in .ai-team/settings.json.'
      );
    }
  }
  const loop = settings.loopBreaker;
  if (loop.enabled && !matchesAny(tool, loop.ignoreTools)) {
    const last = state.loops?.[input.agent_id || 'main'];
    if (last && last.key === callKey(input) && last.count >= loop.maxIdenticalCalls) {
      return (
        `Loop breaker: this exact ${tool} call has already run ${last.count} times in a row, so it is refused. ` +
        'Repeating it will not give a different result. Stop, say what you tried and what happened, ' +
        'then try something different or ask the user.'
      );
    }
  }
  return null;
}

function after(input, settings, state) {
  const tool = String(input.tool_name || '');
  const notes = [];
  const loop = settings.loopBreaker;
  if (loop.enabled && !matchesAny(tool, loop.ignoreTools)) {
    state.loops ||= {};
    const who = input.agent_id || 'main';
    const key = callKey(input);
    const n = state.loops[who]?.key === key ? state.loops[who].count + 1 : 1;
    state.loops[who] = { key, count: n };
    if (n === loop.maxIdenticalCalls) {
      notes.push(
        `Loop breaker warning: you have run this exact ${tool} call ${n} times in a row. ` +
          'The next identical call will be refused. Change approach or ask the user.',
      );
    }
  }
  const cap = settings.usageCap;
  if (cap.enabled && cap.maxTokens > 0) {
    const used = updateUsage(state, input.transcript_path, input.session_id);
    if (!state.warned && used >= cap.maxTokens * cap.warnAtFraction) {
      state.warned = true;
      notes.push(
        `Usage breaker warning: ${format(used)} of ${format(cap.maxTokens)} tokens used. ` +
          'Finish the current step and update HANDOFF.md. At the limit, work is stopped.',
      );
    }
  }
  return notes;
}

try {
  const input = readInput();
  const settings = loadSettings(input);
  if (settings) {
    const event = input.hook_event_name;
    const result = withState(stateFile(input), (state) => {
      if (event === 'PreToolUse') return before(input, settings, state);
      if (event === 'PostToolUse' || event === 'PostToolUseFailure') return after(input, settings, state);
      // A new message from the user starts the loop count again.
      if (event === 'UserPromptSubmit') delete state.loops;
      return null;
    });
    if (event === 'PreToolUse' && result) deny(result);
    else if (result?.length) emit({ hookSpecificOutput: { hookEventName: event, additionalContext: result.join('\n') } });
  }
} catch {
  // fail open
}
