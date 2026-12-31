// The questions, for running setup in a terminal without Claude Code.
// Returns the same answers object the JSON form takes, or null if the input
// ended before the last question.

import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { askRules, CLAUDE_SETTINGS, LEAD_AGENT, readClaudeSettings } from './claude-settings.mjs';
import { exists } from './files.mjs';
import { agentsPart } from './other-tools.mjs';

export async function askAnswers(filesFor) {
  const rl = createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question) => {
    process.stdout.write(`${question}\n> `);
    const { value, done } = await lines.next();
    if (done) throw new Error('ended');
    return value.trim();
  };
  const yes = async (question) => /^y(es)?$/i.test(await ask(`${question} (y/N)`));
  const list = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

  try {
    const choice = (await ask('Which coding tool do you use? 1) Claude Code  2) Codex  3) another tool that reads AGENTS.md. Press Enter for 1.')).toLowerCase();
    const tool = ['2', 'codex'].includes(choice) ? 'codex' : ['3', 'other'].includes(choice) ? 'other' : ['', '1', 'claude'].includes(choice) ? 'claude' : null;
    if (tool === null) {
      console.log('That was not 1, 2 or 3.');
      return null;
    }
    const answers = {
      tool,
      project: await ask('What is the project called? (Enter: the folder name)'),
      about: await ask('What does it do, in a sentence?'),
      check: await ask('How do you check that it works? ("don\'t know" is fine)'),
      askFirst: list(await ask('Anything else the team must ask you before doing? Separate with commas, or press Enter. (Publishing, spending, deleting and sending are already on the list.)')),
    };
    answers.replace = [];
    for (const name of filesFor(tool)) {
      if (exists(join(process.cwd(), name)) && (await yes(`${name} is already there. Replace it? The old one is kept as a .bak copy.`))) answers.replace.push(name);
    }
    if (tool === 'claude') {
      answers.studio = await yes('Is the Studio pack installed (brand, marketing, video drafts)?');
      const areas = `design, app, testing, launch${answers.studio ? ', studio' : ''}`;
      answers.teamOn = list(await ask(`Switch any area leads on? They start off and each one uses more of your limit. Type names (${areas}) or press Enter.`));
      console.log(`Ask-first rules for ${CLAUDE_SETTINGS}:`);
      for (const rule of askRules()) console.log(`  ${rule}`);
      answers.askRules = await yes('Should Claude Code stop and ask you before these commands?');
      answers.leadByDefault = await yes('Should every new chat in this project start with the lead?');
      const current = readClaudeSettings().data?.agent;
      if (answers.leadByDefault && current !== undefined && current !== LEAD_AGENT) {
        answers.replaceAgent = await yes(`This project already uses "agent": ${JSON.stringify(current)}. Replace it?`);
      }
    } else {
      answers.studio = await yes('Also add the Studio skills (brand, marketing, posts, video drafts)?');
      console.log(`\nThis is the part for AGENTS.md:\n\n${agentsPart()}\n`);
      console.log('Your own text outside the two marker lines is not changed, and a .bak copy is kept. Anything between them is replaced when setup runs again.');
      answers.agentsMd = await yes('Add it to AGENTS.md?');
    }
    return answers;
  } catch (error) {
    if (error.message === 'ended') return null;
    throw error;
  } finally {
    rl.close();
  }
}
