#!/usr/bin/env node
// Save-your-notes reminder, around the moment a long chat is shortened.
// PreCompact: what this prints is added to the instructions for the summary.
// SessionStart (after compaction): reminds Claude to update the notes.
// Silent in projects that have no HANDOFF.md.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadSettings, projectDir, readInput } from './lib.mjs';

try {
  const input = readInput();
  const settings = loadSettings(input);
  if (settings?.saveNotes.enabled && existsSync(join(projectDir(input), 'HANDOFF.md'))) {
    if (input.hook_event_name === 'PreCompact') {
      process.stdout.write(
        'In the summary, keep the current goal, the decisions the user agreed to, what is finished (with its proof), ' +
          'what is left and what is waiting on the user. State that the first step after this summary is to update HANDOFF.md.',
      );
    } else if (input.hook_event_name === 'SessionStart' && input.source === 'compact') {
      process.stdout.write(
        'This chat was just shortened. Before anything else, update HANDOFF.md (where things stand, next step, waiting on the user) ' +
          'and check TASKS.md and DECISIONS.md are current.',
      );
    }
  }
} catch {
  // fail open
}
