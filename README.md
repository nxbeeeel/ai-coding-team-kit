![AI Coding Team Kit. A rough piece of work moves along a track, gets better at each station, and stops at a barrier to wait for your yes. You talk to one lead. It is told to check the work and ask before going live.](docs/images/banner.jpg)

# AI Coding Team Kit

[![Plugin scan](https://github.com/nxbeeeel/ai-coding-team-kit/actions/workflows/hol-plugin-scanner.yml/badge.svg)](https://github.com/nxbeeeel/ai-coding-team-kit/actions/workflows/hol-plugin-scanner.yml)

A small team of AI helpers for people who build apps with Claude Code but are not developers.

You talk to one lead, in your own words. The lead does small changes itself. For bigger or risky work, it is told to use a builder for the job and a reviewer to check it with fresh eyes. It is also told to end each report with "How to check it yourself", in steps that need no coding.

It is free and open source. It also works in Codex, with [fewer safety checks](#use-it-in-codex).

## Why use it
- **It asks first.** The team is told not to publish, send, spend or delete without your yes. In Claude Code you can also have it stop before commands such as `git push` or `vercel`.
- **"Done" needs proof.** If the builder or an area lead says it is finished but shows no proof, it is asked for it once.
- **It stops going in circles.** The exact same step, repeated again and again, is refused.
- **It remembers.** The team is told to keep notes in your project on where things stand, what you decided and what you corrected, so a new chat can carry on.

## Install in Claude Code
You need three things:
- [Node.js](https://nodejs.org). **Install this first.** Claude Code does not include it, and the safety checks do not run without it.
- [Git](https://git-scm.com/downloads), so Claude Code can download the kit.
- [Claude Code](https://code.claude.com) 2.1.295 or later.

Then open a terminal and run these two commands, once:

```bash
claude plugin marketplace add nxbeeeel/ai-coding-team-kit
```

```bash
claude plugin install ai-coding-team-kit@ai-coding-team-kit
```

## Your first 10 minutes
1. Open a terminal in your project folder and start Claude Code with `claude`.
2. Type `/ai-coding-team-kit:setup` and answer the questions. It keeps files you already have unless you say yes to replacing them.
3. Say yes to "lead by default". Then type `/exit` and run `claude` again, so the new chat starts with the lead. If you said no, type `/exit` and run `claude --agent ai-coding-team-kit:lead` instead.
4. Say what you want, for example: "Add a contact page and check it works."

## The team
| Who | Job |
|---|---|
| Lead | The only one you talk to |
| Builder | Does one piece of work and shows proof |
| Reviewer | Reads the work and answers PASS or FIX. It cannot change files |
| Design, app, testing and launch leads | Extra helpers for bigger projects. **Off** until you switch them on, because each one uses more of your Claude limit |

## Optional: Studio pack
Drafts for the work around your app: brand basics, design direction, a marketing plan, posts and store pages, and AI video plans. It is told to post nothing, and it makes no video itself.

```bash
claude plugin install ai-coding-studio-pack@ai-coding-team-kit
```

## Use it in Codex
You need Node.js and Git. Download the kit once, to a place it can stay:

```bash
git clone https://github.com/nxbeeeel/ai-coding-team-kit.git ~/ai-coding-team-kit
```

Then open a terminal in your project folder and run:

```bash
node ~/ai-coding-team-kit/scripts/setup.mjs
```

Type `2` for Codex, answer the questions, and type `y` when it asks to add its part to `AGENTS.md` (pressing Enter means no). Then start Codex in that folder.

The area leads and the automatic safety checks work only in Claude Code. In Codex, "ask first" and "never publish" are written instructions with nothing to enforce them. We tried it briefly in Codex. Other tools that read `AGENTS.md` and `.agents/skills` should work too, but are not tested.

## Good to know
- This is an early version, tested on a Mac. Windows and Linux are not tested.
- It guides the AI. It cannot promise there are no mistakes, and it is not a security audit.
- Most rules are instructions, not locks. Keep a backup, and read before you say yes.
- Using a team costs more of your plan than one chat, mostly on bigger jobs.

[How it all works, what each check does, how to turn things off, and the full list of limits](docs/details.md)

## Remove it
```bash
claude plugin uninstall ai-coding-team-kit@ai-coding-team-kit
```

If you added the Studio pack:

```bash
claude plugin uninstall ai-coding-studio-pack@ai-coding-team-kit
```

If you chose "lead by default" or the ask-first rules, also take them out of `.claude/settings.json` in that project. Your notes files stay.

In Codex, open a terminal in your project folder and run:

```bash
node ~/ai-coding-team-kit/scripts/setup.mjs --remove
```

## Questions and problems
Open an issue on this page. Please leave out passwords, keys and private details. For a security problem, read [SECURITY.md](SECURITY.md) first.

## Licence
[MIT](LICENSE). This project is unofficial. It is not made or endorsed by Anthropic or OpenAI.
