# Batuta

**English** · [Português](README.pt-BR.md)

**Batuta** (Portuguese for the conductor's baton) is `agy-sdlc`, a Claude Code plugin where **Claude is the autonomous orchestrator** and **a team of AI agents executes** the software delivery cycle: Antigravity CLI (`agy`, Gemini) or OpenCode, chosen per role.

Claude plans and approves. The agents code in parallel, review, test in a real browser and document. Nothing ships without review.

```
Claude Code ─ agy-sdlc plugin (orchestrator, commands, skills, hooks)
  └─ hub (plain Node, no dependencies) ─ one ACP agent per role · permission policy · watchdog · events
       └─ dev × N | reviewer | tester (+ Playwright MCP) | document
```

> The code, the agent personas and the detailed docs are in Portuguese. This README covers what you need to get started.

## How a request becomes a delivery

1. **Intent.** Claude interviews you: problem, expected result, out of scope. You approve.
2. **Plan.** A `SPEC.md` with an exact contract, one owner per file and numbered acceptance criteria, split into one task per dev. You approve.
3. **Run.** From here the team works on its own:
   - **build:** N devs in parallel, one git worktree each, test first. The hub runs your `verify` command and merges into `feat/<slug>`.
   - **review:** a read-only reviewer checks the diff against the SPEC with `file:line` evidence. Only the owners of the gaps redo their part.
   - **e2e:** the hub starts your app and a tester runs every criterion through Playwright.
   - **document:** progress, decisions and bugs are updated from evidence; the timeline is generated from events.
   - **approve:** Claude reads the diff, runs verify, tries one extra case, then approves or sends it back.
   - **push/PR:** only with your OK (or automatically into your integration branch in away mode, never `main`).

## Install

Requirements: [Claude Code](https://docs.claude.com/claude-code), the Antigravity CLI (`agy`) signed in with your Google account, Node 20+ and git. OpenCode is optional.

```bash
claude plugin marketplace add giovani-junior-dev/batuta
claude plugin install agy-sdlc@agy-sdlc
```

Then, in a Claude Code session:

```
/agy-sdlc:setup      # installs the agent personas, Playwright MCP and the rest
```

Inside your project (a git repository):

```
/agy-sdlc:adopt      # creates .agy-sdlc/team.json; never touches your code
/agy-sdlc:estudio    # opens the Studio in the browser
```

Running on a Linux server: see `docs/instalacao-vps.md` (Portuguese).

## Highlights

- **Studio:** a browser control room per project, with the orchestrator in a real terminal and a live card per agent.
- **Away mode:** the team keeps going while you are away, logs its decisions and wakes itself up after a pause.
- **Engines per role:** agy or OpenCode, each with its own model and reasoning effort, plus a backup engine when a quota runs out.
- **Take over:** drive any agent yourself from its card; the pipeline continues when the result is written.
- **Rules become checks:** new `TODO`/`FIXME` fails the build, the base is re-verified before merge, and two rejections in a row restart the approach from scratch.
- **Permission policy:** the hub answers every agent permission request by role and path. Push, merge, reset and deletes are always denied.
- **Portal:** many projects on one VPS behind Cloudflare Access, each with its own resource limits.

## Tests

```bash
npm test
```

Runs without any quota, using a fake agent that speaks ACP (`tests/fake-agy.mjs`).

## Contributing

This project is open source under the [MIT license](LICENSE) and maintained by a closed team. Issues and pull requests are limited to authorized collaborators, and every change is reviewed by the maintainer. Forks are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

Not affiliated with Anthropic or Google. Claude, Claude Code, Antigravity and Gemini are trademarks of their respective owners.
