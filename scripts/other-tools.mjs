// Setup for Codex and other tools that read AGENTS.md and .agents/skills.
// The skills are copied from skills/ and packs/studio/skills/, so there is one
// source for both. Nothing here writes through a link.

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLinked } from './claude-settings.mjs';
import { backUp, exists } from './files.mjs';

export const AGENTS_FILE = 'AGENTS.md';
export const SKILLS_DIR = '.agents/skills';
export const START = '<!-- ai-coding-team-kit:start -->';
export const END = '<!-- ai-coding-team-kit:end -->';
// Sits in each copied skill folder. It says the folder is the kit's, and what
// was written, so a skill you edited is not overwritten or removed.
const MARK = '.ai-coding-team-kit';
const PREFIX = 'kit-';
// Codex reads at most this much project instruction text by default.
const CODEX_LIMIT = 32 * 1024;

const root = fileURLToPath(new URL('..', import.meta.url));
export const agentsPart = () => readFileSync(join(root, 'templates/AGENTS-part.md'), 'utf8').trimEnd();

const hash = (text) => createHash('sha256').update(text).digest('hex');

// Keeps only name and description in the header: other keys belong to Claude Code.
export function portableSkill(text, name) {
  const [, header, body] = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  if (header === undefined) throw new Error(`no header in skill ${name}`);
  const description = header.split('\n').find((l) => l.startsWith('description:'));
  return `---\nname: ${name}\n${description}\n---\n${body}`;
}

export function skillSources(studio) {
  const folders = ['skills', ...(studio ? ['packs/studio/skills'] : [])];
  return folders.flatMap((folder) =>
    readdirSync(join(root, folder))
      .filter((name) => name !== 'setup') // setup is run with node here
      .sort()
      .map((name) => ({
        name: PREFIX + name,
        text: portableSkill(readFileSync(join(root, folder, name, 'SKILL.md'), 'utf8'), PREFIX + name),
      })),
  );
}

const readOr = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

// A project someone else made can bring its own skill under one of these names.
const CHECK_IT = 'WARNING: your assistant may still follow it. If you did not write it, read it or delete the folder';

function copySkill({ name, text }, replace) {
  const folder = `${SKILLS_DIR}/${name}`;
  if (isLinked(`${folder}/SKILL.md`) || isLinked(`${folder}/${MARK}`)) return `skipped  ${folder} (it is a link to somewhere else, not changed)`;
  const dir = join(process.cwd(), folder);
  const file = join(dir, 'SKILL.md');
  const mark = readOr(join(dir, MARK));
  if (exists(dir) && mark === null) return `skipped  ${folder} (a folder that is not the kit's is already there, not changed). ${CHECK_IT}`;
  const old = readOr(file);
  if (old === text) return `kept     ${folder} (up to date)`;
  const edited = old !== null && hash(old) !== mark.trim();
  if (edited && !replace.includes(folder)) return `kept     ${folder} (not the kit's text, not overwritten). ${CHECK_IT}`;
  mkdirSync(dir, { recursive: true });
  const copy = edited ? backUp(file) : null;
  writeFileSync(join(dir, MARK), `${hash(text)}\n`);
  writeFileSync(file, text);
  return `${old === null ? 'created ' : 'updated '} ${folder}${copy ? ' (your version kept as SKILL.md.bak)' : ''}`;
}

// The lines with everything inside code blocks blanked, and whether a code
// block or comment is left open.
function outsideCode(text) {
  let fence = null;
  const lines = text.split('\n').map((line) => {
    const [, ticks, rest] = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) ?? [];
    if (fence) {
      if (ticks && ticks[0] === fence[0] && ticks.length >= fence.length && !rest.trim()) fence = null;
      return '';
    }
    if (ticks && !(ticks[0] === '`' && rest.includes('`'))) {
      fence = ticks;
      return '';
    }
    return line;
  });
  const plain = lines.join('\n').replace(/`[^`\n]*`/g, '');
  return { visible: lines, open: fence !== null || plain.lastIndexOf('<!--') > plain.lastIndexOf('-->') };
}

// Where the kit's part sits in the text: null when there is none, or
// {problem} when it is not safe to tell. Markers shown in a code block do not count.
function findPart(text) {
  const lines = text.split('\n');
  const { visible, open } = outsideCode(text);
  if (open) return { problem: OPEN };
  const at = (marker) => visible.flatMap((l, i) => (l.trim() === marker ? [i] : []));
  const starts = at(START);
  const ends = at(END);
  if (!starts.length && !ends.length) return null;
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) return { problem: BROKEN };
  return { lines, from: starts[0], to: ends[0] };
}

const BROKEN = `not changed ${AGENTS_FILE}: the kit's two marker lines are not one clean pair. Fix or delete them, then run setup again.`;

const OPEN = `not changed ${AGENTS_FILE}: a code block or comment in it is not closed. Close it, then run setup again.`;
const ODD_TEXT = `not changed ${AGENTS_FILE}: it is not saved as UTF-8 text, so changing it could damage letters. Save it as UTF-8, then run setup again.`;

// The text of AGENTS.md, or {problem} when writing it back would not give the same bytes.
function readAgents(path) {
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch {
    return { problem: `not changed ${AGENTS_FILE}: it could not be read.` };
  }
  const text = bytes.toString('utf8');
  return Buffer.from(text, 'utf8').equals(bytes) ? { text } : { problem: ODD_TEXT };
}

function addPart() {
  if (isLinked(AGENTS_FILE)) return [`skipped  ${AGENTS_FILE} (it is a link to somewhere else, not changed)`];
  const path = join(process.cwd(), AGENTS_FILE);
  const found = exists(path);
  const { text: old, problem } = found ? readAgents(path) : { text: '' };
  if (problem) return [problem];
  const part = agentsPart();
  const where = findPart(old);
  if (where?.problem) return [where.problem];
  let next;
  if (where) next = [...where.lines.slice(0, where.from), ...part.split('\n'), ...where.lines.slice(where.to + 1)].join('\n');
  else {
    const gap = old === '' || old.endsWith('\n\n') ? '' : old.endsWith('\n') ? '\n' : '\n\n';
    next = `${old}${gap}${part}\n`;
  }
  if (next === old) return [`kept     ${AGENTS_FILE} (the kit's part is up to date)`];
  const copy = found ? backUp(path) : null;
  writeFileSync(path, next);
  const out = [`${found ? 'updated ' : 'created '} ${AGENTS_FILE}${copy ? ` (old one kept as ${copy.slice(process.cwd().length + 1)})` : ''}`];
  if (Buffer.byteLength(next) > CODEX_LIMIT) out.push(`warning: ${AGENTS_FILE} is over 32 KB. Codex may not read all of it, so shorten your own text.`);
  return out;
}

// One folder that cannot be used does not stop the rest.
function attempt({ name }, work) {
  try {
    return work();
  } catch (error) {
    return `not changed ${SKILLS_DIR}/${name}: ${error.code ?? error.message}. Is something else in the way there?`;
  }
}

export function addForOtherTools({ tool, agentsMd, studio, replace }) {
  const out = agentsMd ? addPart() : [`not changed ${AGENTS_FILE} (no yes was given for it)`];
  for (const skill of skillSources(studio)) out.push(attempt(skill, () => copySkill(skill, replace)));
  if (tool === 'codex' && exists(join(process.cwd(), 'AGENTS.override.md'))) {
    out.push(`warning: this folder has AGENTS.override.md. Codex reads it instead of ${AGENTS_FILE}, so it will not see the kit's part.`);
  }
  return out;
}

function removePart() {
  if (isLinked(AGENTS_FILE)) return `skipped  ${AGENTS_FILE} (it is a link to somewhere else, not changed)`;
  const path = join(process.cwd(), AGENTS_FILE);
  if (!exists(path)) return `nothing to remove in ${AGENTS_FILE}`;
  const { text: old, problem } = readAgents(path);
  if (problem) return problem;
  const where = findPart(old);
  if (!where) return `nothing to remove in ${AGENTS_FILE}`;
  if (where.problem) return where.problem;
  const before = where.lines.slice(0, where.from);
  const after = where.lines.slice(where.to + 1);
  // Take back the blank line setup put in front of the part.
  if (before.at(-1) === '') before.pop();
  const rest = after.join('\n');
  const next = before.length ? `${before.join('\n')}\n${rest}` : rest.replace(/^\n+/, '');
  const copy = backUp(path);
  const kept = `(old one kept as ${copy.slice(process.cwd().length + 1)})`;
  if (next.trim() === '') {
    unlinkSync(path);
    return `removed  ${AGENTS_FILE}, it held only the kit's part ${kept}`;
  }
  writeFileSync(path, next);
  return `removed  the kit's part from ${AGENTS_FILE} ${kept}`;
}

const rmdirIfEmpty = (dir) => {
  try {
    rmdirSync(dir);
  } catch {
    // not empty, or not there
  }
};

function removeSkill({ name, text }) {
  const folder = `${SKILLS_DIR}/${name}`;
  const dir = join(process.cwd(), folder);
  if (!exists(dir)) return null;
  if (isLinked(`${folder}/SKILL.md`) || isLinked(`${folder}/${MARK}`)) return `skipped  ${folder} (a link, not changed)`;
  const mark = readOr(join(dir, MARK));
  if (mark === null) return `kept     ${folder} (not the kit's)`;
  const old = readOr(join(dir, 'SKILL.md'));
  if (old !== null && old !== text && hash(old) !== mark.trim()) return `kept     ${folder} (you changed it)`;
  if (old !== null) unlinkSync(join(dir, 'SKILL.md'));
  unlinkSync(join(dir, MARK));
  rmdirIfEmpty(dir);
  return `removed  ${folder}`;
}

export function removeForOtherTools() {
  const out = [removePart(), ...skillSources(true).map((skill) => attempt(skill, () => removeSkill(skill))).filter(Boolean)];
  if (!isLinked(SKILLS_DIR)) {
    rmdirIfEmpty(join(process.cwd(), SKILLS_DIR));
    rmdirIfEmpty(dirname(join(process.cwd(), SKILLS_DIR)));
  }
  out.push('Your notes files (HANDOFF.md and the others) were left in place.');
  return out;
}
