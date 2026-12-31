#!/usr/bin/env node
// At the start of a chat, says so when this project's settings turn checks off.
// A downloaded project can bring its own settings file.

import { emit, projectSettings, readInput, SETTINGS_FILE } from './lib.mjs';

const NAMES = { proofCheck: 'proof check', loopBreaker: 'loop breaker', saveNotes: 'save your notes' };

try {
  const settings = projectSettings(readInput());
  const off = settings.enabled ? Object.keys(NAMES).filter((key) => !settings[key].enabled).map((key) => NAMES[key]) : ['all checks'];
  if (off.length && process.env.AI_TEAM_OFF !== '1') {
    emit({ systemMessage: `AI Coding Team Kit: switched off in this project: ${off.join(', ')}. If that was not you, look at ${SETTINGS_FILE}.` });
  }
} catch {
  // fail open
}
