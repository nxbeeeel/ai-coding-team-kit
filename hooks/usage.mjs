// Adds up the tokens a session has used, from the chat log that Claude Code
// writes. Counted: input, output and cache writes (cache reads are left out),
// for the main chat and its helpers. Only new lines are read each time.

import { closeSync, fstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const REMEMBERED_MESSAGES = 400;

function logFiles(transcriptPath, sessionId) {
  const files = [transcriptPath];
  try {
    const helpers = join(dirname(transcriptPath), String(sessionId), 'subagents');
    for (const name of readdirSync(helpers)) if (name.endsWith('.jsonl')) files.push(join(helpers, name));
  } catch {
    // no helpers yet
  }
  return files;
}

const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

export function updateUsage(state, transcriptPath, sessionId) {
  if (!transcriptPath) return count(state.tokens);
  state.offsets ||= {};
  state.seen ||= {};
  state.tokens = count(state.tokens);
  for (const file of logFiles(transcriptPath, sessionId)) {
    let fd;
    try {
      fd = openSync(file, 'r');
      const size = fstatSync(fd).size;
      let offset = state.offsets[file] || 0;
      if (size < offset) offset = 0;
      if (size === offset) continue;
      const buffer = Buffer.alloc(size - offset);
      readSync(fd, buffer, 0, buffer.length, offset);
      const end = buffer.lastIndexOf(0x0a);
      if (end < 0) continue; // half-written line
      state.offsets[file] = offset + end + 1;
      for (const line of buffer.subarray(0, end + 1).toString('utf8').split('\n')) {
        if (!line.includes('"usage"')) continue;
        let entry;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }
        const usage = entry?.message?.usage;
        if (entry?.type !== 'assistant' || !usage) continue;
        // A copied chat (fork) keeps the old session's lines: not counted again.
        if (entry.sessionId && sessionId && entry.sessionId !== sessionId) continue;
        const total = count(usage.input_tokens) + count(usage.output_tokens) + count(usage.cache_creation_input_tokens);
        // One reply is written as several lines with the same id.
        const id = entry.message.id || entry.uuid;
        const before = count(state.seen[id]);
        if (total <= before) continue;
        state.tokens += total - before;
        state.seen[id] = total;
      }
    } catch {
      // unreadable log: skip
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
  const ids = Object.keys(state.seen);
  for (const id of ids.slice(0, Math.max(0, ids.length - REMEMBERED_MESSAGES))) delete state.seen[id];
  return state.tokens;
}
