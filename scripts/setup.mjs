#!/usr/bin/env node
// Creates the team's files in the current folder.
// In a terminal it asks the questions (--ask does so even when input is piped).
// Otherwise it reads answers as JSON on stdin:
//   {"tool","project","about","check","askFirst":[],"replace":[],"teamOn":[],
//    "studio":false,"askRules":false,"leadByDefault":false,"replaceAgent":false,
//    "agentsMd":false}
// "tool" is "claude" (default), "codex", or "other" for a tool that reads
// AGENTS.md and .agents/skills.
// "teamOn" names area leads to mark on in a new or replaced TEAM.md. All are off otherwise.
// "studio": true lists the studio lead there (Claude Code, pack installed), or
// copies the Studio skills (other tools).
// A file that already exists is left alone, unless its name is in "replace".
// A replaced file is kept first as <name>.bak (or .bak2, .bak3).
// Claude Code only: .claude/settings.json is only touched when askRules or
// leadByDefault is true. It is added to, never rewritten from scratch.
// Codex and other tools only: the kit's part goes into AGENTS.md when agentsMd
// is true, and the skills are copied into .agents/skills.
// Never writes through a link, and never runs in the home folder.
// "--show" prints what askRules and leadByDefault would add, and changes nothing.
// "--remove" takes the kit's AGENTS.md part and unchanged skill copies out again.

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { askAnswers } from './ask.mjs';
import { askRules, CLAUDE_SETTINGS, isLinked, LEAD_AGENT, readClaudeSettings } from './claude-settings.mjs';
import { backUp, exists } from './files.mjs';
import { addForOtherTools, removeForOtherTools } from './other-tools.mjs';

const FILES = ['HANDOFF.md', 'TASKS.md', 'DECISIONS.md', 'LEARNINGS.md', 'ASK-FIRST.md', 'TEAM.md', '.ai-team/settings.json'];
// TEAM.md and the check settings only do something in Claude Code.
const filesFor = (tool) => (tool === 'claude' ? FILES : FILES.filter((name) => !['TEAM.md', '.ai-team/settings.json'].includes(name)));
const AREAS = ['design', 'app', 'testing', 'launch'];
// Comes with the separate Studio pack, so TEAM.md names it only when that pack is installed.
const STUDIO = '- studio-lead (brand, marketing, posts, video; from the Studio pack)';

const real = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};
if (real(process.cwd()) === real(homedir())) {
  console.error('This is your home folder, where settings apply to every project. Nothing was changed. Open your project folder and run setup there.');
  process.exit(1);
}

if (process.argv.includes('--show')) {
  console.log(`Ask-first rules for ${CLAUDE_SETTINGS}:`);
  for (const rule of askRules()) console.log(`  ${rule}`);
  const { data, problem } = readClaudeSettings();
  if (problem) console.log(problem);
  else console.log(`Current "agent" value: ${data.agent === undefined ? 'none' : JSON.stringify(data.agent)}. The lead is "${LEAD_AGENT}".`);
  process.exit(0);
}

if (process.argv.includes('--remove')) {
  for (const result of removeForOtherTools()) console.log(result);
  process.exit(0);
}

let answers = {};
if (process.argv.includes('--ask') || process.stdin.isTTY) {
  answers = await askAnswers(filesFor);
  if (answers === null) {
    console.error('\nSetup stopped before the last question. Nothing was changed.');
    process.exit(1);
  }
} else {
  try {
    answers = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    console.error('The answers were not valid JSON. Nothing was changed.');
    process.exit(1);
  }
}

if (answers === null || typeof answers !== 'object' || Array.isArray(answers)) {
  console.error('The answers must be a JSON object. Nothing was changed.');
  process.exit(1);
}

const tool = String(answers.tool ?? 'claude').toLowerCase();
if (!['claude', 'codex', 'other'].includes(tool)) {
  console.error('"tool" must be "claude", "codex" or "other". Nothing was changed.');
  process.exit(1);
}

const line = (value, fallback) => String(value ?? '').replace(/\s+/g, ' ').trim() || fallback;
const askFirst = Array.isArray(answers.askFirst) ? answers.askFirst : [];
const words = {
  PROJECT: line(answers.project, basename(process.cwd())),
  ABOUT: line(answers.about, 'Not written yet.'),
  CHECK: line(answers.check, 'Not known yet.'),
  EXTRA: askFirst.map((item) => line(item, '')).filter(Boolean).map((item) => `- ${item}`).join('\n'),
};
const teamOn = (Array.isArray(answers.teamOn) ? answers.teamOn : []).map((n) => String(n).toLowerCase().replace(/[ -]*lead$/, ''));
for (const area of AREAS) words[area] = teamOn.includes(area) ? 'on' : 'off';
const studio = answers.studio === true;
words.STUDIO = studio ? `\n${STUDIO}: ${teamOn.includes('studio') ? 'on' : 'off'}` : '';
const known = studio ? [...AREAS, 'studio'] : AREAS;
for (const name of teamOn) if (!known.includes(name)) console.log(`unknown area lead "${name}": ignored`);
const replace = Array.isArray(answers.replace) ? answers.replace : [];

for (const name of filesFor(tool)) {
  const template = new URL(`../templates/${basename(name)}`, import.meta.url);
  const text = readFileSync(template, 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => words[key] ?? '');
  const path = join(process.cwd(), name);
  if (isLinked(name)) {
    console.log(`skipped  ${name} (it is a link to somewhere else, not changed)`);
    continue;
  }
  mkdirSync(dirname(path), { recursive: true });
  if (!exists(path)) {
    writeFileSync(path, text, { flag: 'wx' });
    console.log(`created  ${name}`);
  } else if (replace.includes(name)) {
    const copy = backUp(path);
    writeFileSync(path, text);
    console.log(`replaced ${name} (old one kept as ${basename(copy)})`);
  } else {
    console.log(`kept     ${name} (already there, not changed)`);
  }
}

if (tool !== 'claude') {
  for (const result of addForOtherTools({ tool, agentsMd: answers.agentsMd === true, studio, replace })) console.log(result);
}

const wantRules = tool === 'claude' && answers.askRules === true;
const wantLead = tool === 'claude' && answers.leadByDefault === true;
if (wantRules || wantLead) {
  const { data, problem, found } = readClaudeSettings();
  if (problem) {
    console.log(`not changed ${CLAUDE_SETTINGS}: ${problem}`);
    process.exitCode = 1;
  } else {
    let changed = false;
    if (wantRules) {
      const have = data.permissions?.ask ?? [];
      const added = askRules().filter((rule) => !have.includes(rule));
      if (added.length) {
        data.permissions = { ...data.permissions, ask: [...have, ...added] };
        changed = true;
      }
      console.log(`ask-first rules: ${added.length} added`);
    }
    if (wantLead) {
      if (data.agent === LEAD_AGENT) console.log('lead: already the default in this project');
      else if (data.agent !== undefined && answers.replaceAgent !== true) {
        console.log(`lead: NOT set. This project already uses "agent": ${JSON.stringify(data.agent)}. It was left as it is.`);
      } else {
        const old = data.agent === undefined ? '' : ` (replaced ${JSON.stringify(data.agent)})`;
        data.agent = LEAD_AGENT;
        changed = true;
        console.log(`lead: set as the default in this project${old}`);
      }
    }
    if (changed) {
      const path = join(process.cwd(), CLAUDE_SETTINGS);
      mkdirSync(dirname(path), { recursive: true });
      const copy = found ? backUp(path) : null;
      writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
      console.log(`${found ? 'updated' : 'created'}  ${CLAUDE_SETTINGS}${copy ? ` (old one kept as ${basename(copy)})` : ''}`);
    }
  }
}
