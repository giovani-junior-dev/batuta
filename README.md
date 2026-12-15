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
Coming from the old sdlc plugin: see `docs/migracao-do-sdlc.md` (Portuguese).

## Commands

Run them in a Claude Code session inside your project. In the Studio you can also just ask the orchestrator in plain words.

| Command | What it does | When | Arguments |
|---|---|---|---|
| `/agy-sdlc:setup` | Checks and installs agy and its sign-in, Node, git, npx, agent-desktop, the agent personas and the Playwright MCP. | Before the first use, after updating, whenever the hub fails. | none |
| `/agy-sdlc:adopt` | Detects verify, run (e2e), the base branch and how to prepare each worktree. Creates `.agy-sdlc/team.json`, `intent/TEMPLATE.md` and `docs/`. Never touches your code. | Once per project. | `--base <branch>`; `--ignorar-local` for a project in progress (plugin files ignored through `.git/info/exclude`) |
| `/agy-sdlc:intent` | Interviews you and writes `intent/<slug>.md`. You approve it. | To start a request. | `<slug> [description]` |
| `/agy-sdlc:plan` | Writes `specs/<slug>/SPEC.md` and one task per dev. You approve it. | After the intent is approved. | `<slug>` |
| `/agy-sdlc:run` | Build in parallel, review, e2e, document and approval; ends asking your OK for push/PR. | After the SPEC is approved. | `<slug>` |
| `/agy-sdlc:status` | Stage, attempt and blockers of each request; with a slug, the full pipeline. | Any time. | `[slug]` |
| `/agy-sdlc:estudio` | Opens the project's Studio and gives you the link. It also starts by itself with each session. | When the link did not come, or to stop it. | `--abrir` opens the browser; `--parar` stops the whole Studio (server, orchestrator, agents, apps); `--atalho` creates a Windows desktop shortcut; `--port N` |
| `/agy-sdlc:painel` | Read-only live panel: stage, one card per agent and the timeline. | To watch without the Studio. | `--port 4700` |
| `/agy-sdlc:ausente` | Away mode: the orchestrator keeps going without asking and merges into the base after every gate, never `main`. Same as the Studio's "Away mode" button. | When you leave the screen. | `--sem-merge`; `--permitir-main` |
| `/agy-sdlc:presente` | Turns away mode off and summarizes what the team did. | When you are back. | none |

### Closing a project without leaving sessions open

1. `/agy-sdlc:presente`, if away mode is on. Otherwise the orchestrator starts working on its own the next time the Studio comes up.
2. `/agy-sdlc:estudio --parar`, or Stop on the project's card in the portal. It ends the server, the orchestrator's Claude, the agents and the apps. Run it from a session outside the Studio to see the confirmation; from inside the orchestrator's card it works too, but the card freezes on "Running…" because it ends that session as well. Close the tab.
3. Opening Claude Code in the project folder brings the Studio back, in the same conversation. To start it only on request: `"estudio": { "auto": false }` in `.agy-sdlc/team.json`.

The portal also stops a Studio idle for 60 minutes (no open page, nothing running or awaiting approval, away mode off). To remove the worktrees of a delivered request: `agy-hub limpar <slug>`.

## Highlights

- **Studio:** a browser control room per project, with the orchestrator in a real terminal and a live card per agent. The **Flow | Factory** switch shows the same team as a 3D virtual office: the orchestrator is the Claude Code mascot, the agents are people at the desk of their stage, and each desk monitor shows the agent's latest real steps. Orbit it with the right mouse button, two fingers or Q/E/R/F. Devs wait at their desk for the review verdict, then head to the game room until the demand ships. The reviewer runs on a different engine than the one that built, and large demands get parallel architecture, tests and security lenses (`team.json` → `revisao`). The **Lessons** button lists the project rules the reviewer and tester learned, which go into the next demands' prompts. The **Brakes** panel sets protected areas (deliveries touching them need you), daily limits, pause and drain stop; hooks keep the orchestrator from changing them. `VISION.md` holds the project goals and protected areas, with an editor in the Studio. The optional **scout** (`team.json` → `batedor`, off by default) reads the project and proposes work as draft intents; a spot check sends part of the automatic deliveries to your inbox; and any intent you did not write only runs after your **Approve**. When a task restarts in another session (quota, engine switch or infrastructure failure), the new session gets a summary of what the previous one did.
- **Away mode:** the team keeps going while you are away, logs its decisions and wakes itself up after a pause.
- **Engines per role:** agy or OpenCode, each with its own model and reasoning effort, plus a backup engine when a quota runs out.
- **Take over:** drive any agent yourself from its card; the pipeline continues when the result is written.
- **Rules become checks:** new `TODO`/`FIXME` fails the build, the base is re-verified before merge, and two rejections in a row restart the approach from scratch.
- **Permission policy:** the hub answers every agent permission request by role and path. Push, merge, reset and deletes are always denied.
- **Portal:** many projects on one VPS behind Cloudflare Access, each with its own resource limits. A watchdog checks each project every 2 minutes: it restarts a Studio that went down, wakes a stalled orchestrator when away mode or autonomy allows, and notifies you (Web Push or webhook) about anything waiting for you for more than 15 minutes. An inbox at the top lists everything waiting for you across all projects, including the ones that are off. When you add a GitHub repository, you pick the base branch; a repository with history and no `dev` can be adopted as a project in progress, with nothing committed.
- **Project browser (VPS):** a Chrome per project with saved logins. The orchestrator drives it through the `navegador` MCP while you watch live; take over to type a password or 2FA code, then hand it back. An amber border shows when the orchestrator is acting, its actions are listed beside the screen, and it can ask you for control (`agy-hub navegador --pedir "<reason>"`) and wait for you. Setup: `docs/instalacao-vps.md`, section 1b.
- **Apps (MCP):** one table of every MCP server in Claude Code, agy and OpenCode. Add or remove a server in all three at once, check which ones need a login, and choose which team roles receive it. Secret values never come back to the page.

## Tests

```bash
npm test
```

Runs without any quota, using a fake agent that speaks ACP (`tests/fake-agy.mjs`).

## Contributing

This project is open source under the [MIT license](LICENSE) and maintained by a closed team. Issues and pull requests are limited to authorized collaborators, and every change is reviewed by the maintainer. Forks are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

Not affiliated with Anthropic or Google. Claude, Claude Code, Antigravity and Gemini are trademarks of their respective owners.
