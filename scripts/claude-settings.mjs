// What setup may add to the project's .claude/settings.json.

import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CLAUDE_SETTINGS = '.claude/settings.json';
export const LEAD_AGENT = 'ai-coding-team-kit:lead';

// A trailing " *" also matches the command with nothing after it, so
// "git push *" covers a bare "git push". "deploy*" also covers "deploy:prod".
const COMMANDS = [
  // push
  'git push *', 'docker push *',
  // publish
  'npm publish *', 'pnpm publish *', 'yarn publish *', 'yarn npm publish *', 'bun publish *',
  'cargo publish *', 'gem push *', 'twine upload *', 'gh release create *',
  // deploy scripts
  'npm run deploy*', 'pnpm run deploy*', 'pnpm deploy*', 'yarn deploy*', 'yarn run deploy*', 'bun run deploy*',
  // deploy tools (vercel and surge publish with no arguments at all)
  'vercel *', 'npx vercel *', 'surge *', 'npx surge *',
  'netlify deploy *', 'npx netlify deploy *',
  'firebase deploy *', 'npx firebase deploy *',
  'wrangler deploy *', 'wrangler publish *', 'wrangler pages deploy *', 'npx wrangler deploy *', 'npx wrangler pages deploy *',
  'fly deploy *', 'flyctl deploy *', 'railway up *', 'eas submit *', 'eas update *',
  'supabase db push *', 'supabase functions deploy *',
];

export function askRules(platform = process.platform) {
  // Windows may run commands through PowerShell instead of Bash.
  const tools = platform === 'win32' ? ['Bash', 'PowerShell'] : ['Bash'];
  return tools.flatMap((tool) => COMMANDS.map((command) => `${tool}(${command})`));
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// True when the file, or a folder on the way to it, is a link. A link could
// point outside the project, so setup never writes through one.
export function isLinked(name, dir = process.cwd()) {
  let path = dir;
  for (const part of name.split('/')) {
    path = join(path, part);
    try {
      const info = lstatSync(path);
      // A file with a second name (hard link) could also be one outside the project.
      if (info.isSymbolicLink() || (info.isFile() && info.nlink > 1)) return true;
    } catch {
      return false; // not there yet
    }
  }
  return false;
}

// {data, found} when it is safe to add to the file, {problem} when it is not.
export function readClaudeSettings(dir = process.cwd()) {
  if (isLinked(CLAUDE_SETTINGS, dir)) return { problem: 'The file or its folder is a link to somewhere else, so nothing in it was changed.' };
  let text;
  try {
    text = readFileSync(join(dir, CLAUDE_SETTINGS), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { data: {}, found: false };
    return { problem: 'The existing file could not be read, so nothing in it was changed.' };
  }
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { problem: 'The existing file is not valid JSON, so nothing in it was changed. Fix it, then run setup again.' };
  }
  const ask = data?.permissions?.ask;
  const fits = isObject(data) && (data.permissions === undefined || isObject(data.permissions)) && (ask === undefined || Array.isArray(ask));
  if (!fits) return { problem: 'The existing file is not laid out as expected, so nothing in it was changed.' };
  return { data, found: true };
}
