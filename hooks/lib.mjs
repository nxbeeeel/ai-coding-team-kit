// Shared code for the checks. Rule for every check: if anything goes wrong,
// say nothing and let the work carry on ("fail open").

import { closeSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';

export const SETTINGS_FILE = '.ai-team/settings.json';

export const DEFAULTS = {
  enabled: true,
  proofCheck: {
    enabled: true,
    // Only these helpers are asked for proof.
    agents: ['^ai-coding-team-kit:builder$', '^ai-coding-team-kit:(design|app|testing|launch)-lead$', '^ai-coding-studio-pack:studio-lead$'],
  },
  loopBreaker: {
    enabled: true,
    maxIdenticalCalls: 5,
    ignoreTools: ['^TodoWrite$', '^TaskOutput$', '^AskUserQuestion$', '^SubagentHandback$'],
  },
  usageCap: {
    enabled: false,
    maxTokens: 5_000_000,
    warnAtFraction: 0.8,
    alwaysAllowTools: ['^AskUserQuestion$', '^SendMessage$', '^SubagentHandback$'],
    handoffFiles: ['HANDOFF.md', 'TASKS.md', 'DECISIONS.md', 'LEARNINGS.md'],
  },
  saveNotes: { enabled: true },
};

export function readInput() {
  const parsed = JSON.parse(readFileSync(0, 'utf8') || '{}');
  return parsed && typeof parsed === 'object' ? parsed : {};
}

export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
}

export function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

// The project file may come from a downloaded project, so only on/off switches
// and numbers inside these limits are taken from it. Lists stay as they are here.
const LIMITS = { maxIdenticalCalls: [2, 100], maxTokens: [100_000, 1_000_000_000], warnAtFraction: [0.1, 1] };
const MAX_SETTINGS_BYTES = 64 * 1024;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Anything else keeps its default.
function merge(base, extra) {
  const out = { ...base };
  if (!isObject(extra)) return out;
  for (const [key, value] of Object.entries(extra)) {
    if (!(key in base)) continue;
    const wanted = base[key];
    if (isObject(wanted)) out[key] = merge(wanted, value);
    else if (typeof wanted === 'boolean' && typeof value === 'boolean') out[key] = value;
    else if (LIMITS[key] && Number.isFinite(value) && value >= LIMITS[key][0] && value <= LIMITS[key][1]) out[key] = value;
  }
  return out;
}

export function projectSettings(input) {
  let file = {};
  try {
    const path = join(projectDir(input), SETTINGS_FILE);
    const info = statSync(path);
    if (info.isFile() && info.size <= MAX_SETTINGS_BYTES) file = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    // no settings file, or not readable: defaults
  }
  return merge(DEFAULTS, file);
}

// Returns null when every check is switched off.
export function loadSettings(input) {
  if (process.env.AI_TEAM_OFF === '1') return null;
  const settings = projectSettings(input);
  return settings.enabled ? settings : null;
}

export function matchesAny(text, patterns) {
  return patterns.some((pattern) => {
    try {
      return new RegExp(pattern).test(text);
    } catch {
      return false; // a bad pattern is skipped
    }
  });
}

// ── memory between calls ────────────────────────────────────────────────
// Kept in the plugin's own data folder, never in the user's project.

export function stateFile(input) {
  const root = process.env.CLAUDE_PLUGIN_DATA;
  // Without both, nothing is remembered and the checks stay quiet.
  if (!root || !input.session_id) return null;
  const id = createHash('sha256').update(String(input.session_id)).digest('hex').slice(0, 32);
  return join(root, 'state', `${id}.json`);
}

// Runs fn(state) under a short lock and saves the state. Without the lock fn
// still runs, but nothing is saved.
export function withState(file, fn) {
  if (!file) return null;
  mkdirSync(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  let fd = null;
  for (let i = 0; i < 100 && fd === null; i++) {
    try {
      fd = openSync(lock, 'wx');
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 3000) unlinkSync(lock); // left behind
      } catch {
        // gone already
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
  try {
    let state = {};
    try {
      state = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // first call
    }
    const result = fn(state);
    if (fd !== null) {
      const temp = `${file}.${process.pid}.tmp`;
      writeFileSync(temp, JSON.stringify(state));
      renameSync(temp, file);
    }
    return result;
  } finally {
    if (fd !== null) {
      closeSync(fd);
      unlinkSync(lock);
    }
  }
}
