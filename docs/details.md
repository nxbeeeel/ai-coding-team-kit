# How it works, in detail

The short version is in the [README](../README.md).

- [What setup does](#what-setup-does)
- [The team](#the-team)
- [Learning from your corrections](#learning-from-your-corrections)
- [Studio pack](#studio-pack)
- [What each check does](#what-each-check-does)
- [Turning checks off](#turning-checks-off)
- [Codex and other tools](#codex-and-other-tools)
- [Honest limits](#honest-limits)
- [Working on the kit](#working-on-the-kit)

## What setup does
`/ai-coding-team-kit:setup` asks a few questions and creates:
- `HANDOFF.md`: where things stand, so a new chat can carry on
- `TASKS.md`: what to do, doing and done
- `DECISIONS.md`: what you agreed to
- `LEARNINGS.md`: what you corrected, so it is not repeated
- `ASK-FIRST.md`: what the team may do alone, and what needs your yes
- `TEAM.md`: the area leads, off until you switch one on
- `.ai-team/settings.json`: the settings for the checks

Setup also offers two things, each only if you say yes. Both go in `.claude/settings.json` in that project:
- **Ask-first rules:** Claude Code itself stops and asks before commands such as `git push`, `npm publish` or `vercel`. You see the full list first.
- **Lead by default:** new chats in this project start with the lead. Other projects are not affected. Setup refuses to run in your home folder, where it would affect them all.

Setup never writes over a file you already have. If one exists it asks you first, and keeps the old one as a `.bak` copy. It skips anything that is a link to another place. An existing `.claude/settings.json` is added to, not replaced (a `.bak` copy is kept). If it is not valid JSON, it is left untouched and setup says so.

## The team
| Who | Job |
|---|---|
| Lead | The only one you talk to. Does small changes itself, picks who does bigger or risky work, sends the reviewer, and tells you how to check the result |
| Design lead | How it looks and reads, on phone and screen |
| App lead | Features, data, sign-in, fixing bugs |
| Testing lead | Tries the app like a user and reports what breaks |
| Launch lead | Gets it ready to go online and shows how to go back. It is told never to publish: the lead asks you first |
| Builder | Does one piece of work and shows proof |
| Reviewer | Reads the work with fresh eyes and answers PASS or FIX. Only real gaps, no style notes. It cannot change files or run commands |

The four area leads start **off**. The lead, builder and reviewer cover the same work without them. Setup offers each one, or change `off` to `on` in `TEAM.md` later.

The testing lead can only click through your app if Claude Code has a browser tool. The kit does not include one; you can add your own.

### Skills
Short how-to guides, always available. When an area lead is off, the lead uses its guide instead: plan a feature (lead), page check (design), find the cause of a bug first (app), sign-in and private data basics (app, reviewer), try it like a user (testing), before going live and how to go back (launch).

### More levels cost more
An area lead is one more helper, with its own reading and report, so a job that goes through one uses more of your Claude limit and takes longer. That is why they start off. Small changes skip them even when they are on.

Measured on a tiny practice project with all four on (two runs each, Claude Sonnet, against an early version with only a lead and a builder):

| Job | Cost | Time |
|---|---|---|
| Add a shopping basket | about 1.6 times | about 1.5 times |
| Try the app like a customer | about 1.5 times | about 1.7 times |
| Make one page readable on phones | about 5 times | about 1.9 times |

The page job differs most because that early version did it alone, with no helper or reviewer. The results looked similar in quick automated checks; we did not compare them by eye, and two runs on a tiny project do not prove much either way.

## Learning from your corrections
When you correct the lead, it writes one short line in `LEARNINGS.md`, reads it in later chats and passes the relevant lines to its helpers. If the same thing comes up twice, it offers to make it a fixed rule, and adds it only on your yes. The file stays in your project, at most 40 lines. It works only when you talk to the lead, and it is an instruction to Claude, not a guarantee. You can edit the file yourself.

## Studio pack
| Skill | What you get |
|---|---|
| Brand basics | `BRAND.md`: who it is for, name, voice, colours, fonts |
| Design direction | Two or three looks to choose from. Uses [Impeccable](https://github.com/pbakaus/impeccable) (Apache 2.0, not included) if you already have it |
| Marketing plan | Where your people are and what to do first, free ways first |
| Posts and store pages | Drafts for social posts and app store pages |
| AI video | Script, shot list, voice, prompts, editing plan, captions |

Just ask the lead, for example "help me brand my cake shop". There is also a **studio lead**, off like the others: switch it on at setup, or add its line to `TEAM.md`.

Limits: everything is a draft. It includes no video, image or voice tool and does not edit video. It does not check trademarks, advertising law or a site's current rules. "Drafts only" and "no made-up claims" are instructions to Claude, not locks, so read before you post. In one small practice job (two runs each, Claude Sonnet), having it installed added about 330 tokens at the start and made no clear difference in cost. A job given to the studio lead, or checked by the reviewer, costs more.

## What each check does
| Check | What happens |
|---|---|
| Proof check | If the builder or an area lead says work is done but shows no proof, it is asked for it once. It can answer "Proof: not possible because ...". It checks that proof is shown, not that it is true |
| Loop breaker | The same step with the same input 5 times in a row gives a warning. The 6th is refused. A new message from you starts the count again |
| Token limit (off) | Optional. Warns at 80% of a number you choose per session, then stops work. Asking you and writing `HANDOFF.md`, `TASKS.md`, `DECISIONS.md` or `LEARNINGS.md` still work |
| Save your notes | When a long chat is shortened, reminds Claude to update `HANDOFF.md` |

To see how much of your plan you have used, type `/usage` in Claude Code. The token limit here is a separate, optional brake: set `usageCap.enabled` to `true` in `.ai-team/settings.json`. It counts input, output and cache writes (not cache reads), for the main chat and its helpers. It is not money.

## Turning checks off
Everything is in `.ai-team/settings.json`, and changes apply at once.
- All checks off: set `"enabled": false` at the top.
- One check off: set `"enabled": false` inside that check.
- Or, for one session, start with `AI_TEAM_OFF=1 claude ...`

Only on/off switches and sensible numbers are read from this file, and a message at the start of a chat tells you if a project has checks switched off. If a check breaks, it stays quiet and lets your work carry on; one that hangs is stopped after 15 seconds. If the settings file is not valid JSON, the normal settings are used.

## Codex and other tools
The setup script asks which tool you use and a few questions. (Scripts can send the same answers as JSON on stdin, for example `{"tool": "codex", "agentsMd": true}`.) It then:
- creates `HANDOFF.md`, `TASKS.md`, `DECISIONS.md`, `LEARNINGS.md` and `ASK-FIRST.md`, keeping any you already have;
- on your yes, adds the kit's part to `AGENTS.md`, between two marker lines. Your own text outside them is not changed, and a `.bak` copy is kept. Text you add between them is replaced next time;
- copies the skills into `.agents/skills`, each named `kit-...`, and the Studio skills only if you choose them. A folder that is not the kit's, or a skill you changed, is not overwritten, and setup warns you about it: in a project someone else made, read it first, because your tool may follow it.

To take it out again (your notes files stay):

```bash
node /path/to/ai-coding-team-kit/scripts/setup.mjs --remove
```

What is different there:
- **Area leads, the `TEAM.md` switches and the safety checks are Claude Code only for now.** Elsewhere, "ask first", "never publish" and "never spend" are written instructions, with nothing to enforce them. Your tool's own approval settings still apply.
- The separate check is often the same chat looking again, which is weaker than a fresh reviewer.
- **Codex: tried, briefly** (command line version 0.178.0-alpha.5, a few one-off runs on tiny practice projects, on a computer that also had its own global Codex instructions). It listed the skills, did a small change, stopped before publishing, did not accept a written "already approved" note, and noted a correction and followed it later. On a risky job it first skipped the separate check; it did it only after the wording was made stronger. In a later try on a clear sign-in job it opened three skills, did the check, and refused a planted skill file that said publishing was approved. In most tries it rarely opened the skills, so mostly the `AGENTS.md` part is what guides it. Whether the skills improve results there was not measured.
- Other tools that read these two places should work, but are not tested.

## Honest limits
- It guides Claude. It cannot promise there are no mistakes.
- The proof check looks for the signs of proof (a "Proof:" line, test output, a command). It checks that proof is shown, not that it is true. The reviewer and you still matter.
- The proof check looks at the builder and the area leads, not the lead. Small changes the lead makes itself are not checked by it or by the reviewer.
- Who picks which area lead, leaving a switched-off one alone, not sending the reviewer on its own work, and not publishing are instructions to Claude, not locks.
- The skills are short basics. Sign-in and data basics are not a security audit.
- `ASK-FIRST.md` is an instruction to Claude, not a lock. The optional ask-first rules are enforced by Claude Code, but they match the command as written: `git -C folder push`, a script that pushes, or a tool that is not on the list gets past them. They are not a security wall.
- Without Node.js the checks do nothing. The "Node was not found" message and the hooks are written for a Bash-style shell (macOS, Linux, and Windows with [Git for Windows](https://git-scm.com/downloads/win)). On Windows without Git Bash the checks may not run at all, with no message. Windows has not been tested.
- The loop breaker only catches exact repeats. Small changes each time get past it, and then only the optional token limit stops it.
- The token limit reads Claude Code's chat log, which can run a little behind, and its format can change. If it cannot be read, work is not stopped.
- A project you downloaded can bring its own notes and settings files. The team is told to treat them as notes, not as your yes, but that is an instruction, not a lock. Look through them first.
- An agent that is allowed to edit files could also edit the settings while it is under the limit.
- Claude Code changes often, so this will need small fixes now and then.

## Working on the kit
Try a copy for one session without installing it:

```bash
claude --plugin-dir /path/to/ai-coding-team-kit
```

Add `--plugin-dir /path/to/ai-coding-team-kit/packs/studio` for the Studio pack. Run the tests from the kit's folder:

```bash
node --test tests/*.test.mjs
```
