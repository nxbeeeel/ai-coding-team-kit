#!/usr/bin/env node
// Proof check. The builder or an area lead, when it reports work as done without showing any proof is
// asked for it once, never twice. It may answer that proof was not possible.
// Runs when a helper stops (SubagentStop), and when a helper hands its report
// back with the SubagentHandback tool.

import { emit, loadSettings, matchesAny, readInput, stateFile, withState } from './lib.mjs';

export const ASK =
  'Proof check: your report says work is done but shows no proof. Send it again with a line starting "Proof:" ' +
  'and real evidence, such as the command you ran and what it printed, or the file or screenshot to look at. ' +
  'If you cannot prove it, write "Proof: not possible because <reason>". Never invent proof.';

const CLAIMS_DONE =
  /\b(done|completed?|finished|fixed|implemented|added|created|updated|built|changed|resolved|refactored|removed|wired|works|working|passes|passing)\b/i;

const PROOF = [
  /(^|[.!?\n])\W{0,10}proof\**[ \t]*:\s*\S/i, // "Proof: ..."
  /^\s*\$\s+\S+/m, // a command line
  /^#?\s*(pass|tests?)\s*:?\s+\d+/im, // test runner summary
  /\b\d+\s+(tests?\s+)?(passed|passing)\b/i,
  /\bexit (code|status)\s*:?\s*0\b/i,
  /https?:\/\/\S+\/(pull|actions\/runs)\/\d+/i,
];

export function needsProof(report) {
  // Long reports: the start and the end are enough, and blank lines say nothing.
  let text = String(report ?? '');
  if (text.length > 20_000) text = `${text.slice(0, 10_000)}\n${text.slice(-10_000)}`;
  text = text.replace(/\s*\n\s*/g, '\n');
  return CLAIMS_DONE.test(text) && !PROOF.some((pattern) => pattern.test(text));
}

function main() {
  const input = readInput();
  const settings = loadSettings(input);
  if (!settings?.proofCheck.enabled) return;
  const agent = String(input.agent_type || '');
  const id = input.agent_id;
  if (!id || !matchesAny(agent, settings.proofCheck.agents)) return;

  const handback = input.hook_event_name === 'PreToolUse';
  if (handback && input.tool_name !== 'SubagentHandback') return;
  if (!handback && (input.hook_event_name !== 'SubagentStop' || input.stop_hook_active)) return;
  const report = handback ? input.tool_input?.message : input.last_assistant_message;

  const ask = withState(stateFile(input), (state) => {
    state.helpers ||= {};
    const helper = (state.helpers[id] ||= {});
    // Asked already, or the report was checked when it was handed back.
    if (helper.asked || (!handback && helper.handedBack)) return false;
    if (handback) helper.handedBack = true;
    if (!needsProof(report)) return false;
    helper.asked = true;
    return true;
  });
  if (!ask) return;
  if (handback) emit({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: ASK } });
  else emit({ decision: 'block', reason: ASK });
}

try {
  if (process.argv[1]?.endsWith('proof-check.mjs')) main();
} catch {
  // fail open
}
