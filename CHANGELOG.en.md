# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [SemVer](https://semver.org/). Each version has a `vX.Y.Z` tag on `main`.

## [0.61.2] - 2026-12-19

### Fixed
- **The start button shows the right orchestrator.** With Codex or Antigravity chosen in the Team panel, the card said "Start orchestrator (Claude Code)" and offered the Claude profiles. It now shows the program that will open, and the profiles appear only for Claude Code. Saving the panel updates the card right away.
- **Switching the language no longer breaks the start button.** It turned into plain text with no action until the page was reloaded. The other texts on the card also switch language right away.
- **The "start a new conversation" box can be ticked again** when the stage zoom is not 100%.
- **The card no longer shows two effort levels** for the same Antigravity agent.

## [0.61.1] - 2026-12-19

### Fixed
- **The orchestrator carries on as soon as a stage ends, in Codex and Antigravity too.** Without the notice Claude Code gives, it used to sit idle until its alarm: 5 minutes in Codex and 30 in Antigravity. The Studio now tells it, once per stage, and the alarm is only a safety net.
- **A bug request with an architecture decision passes the final approval.** The hub looked for the architect's work from the wrong starting point, never marked that task as done and blocked the request at the end.
- **Stories and the plan are kept in git.** Stories go into the base branch together with the SPEC. On a delivery with a local merge, the hub also commits the plan with its marks. On a delivery through GitHub, the plan still stays out of git.
- **The generated SPEC no longer repeats the section titles.**
- **The lock on the owner's files recognises writing with `>|`.**

## [0.61.0] - 2026-12-19

### Added
- **A backup orchestrator in the Team panel.** You pick another harness (Claude Code, Codex or Antigravity) and its model to take over when the main one runs out of quota. The Claude backup profile is still there and is used first.
- **Automatic switch when the quota runs out.** The Studio opens the backup in a new conversation with the project summary, and it carries on with the work. When the quota comes back, the Studio returns to the main harness in its earlier conversation. The switch waits for the running stage to finish and does not change your `team.json`. The card shows "· reserva", and you get an alert, including when the backup does not open.
- **A retry after an API error in Codex and Antigravity.** A turn that dies because the API went down is resumed on its own, at most 3 times an hour, as already happened with Claude. Quota, login and invalid requests are not retried.

### Fixed
- **Quota and the doctor look at the right orchestrator.** The panel wrote `orquestrador.motor` and the hub read `orquestrador.harness`: with Codex or Antigravity, the quota logic and the doctor still treated Claude as the orchestrator. The old name is still accepted when reading.
- **Saving the Team panel no longer deletes the backup** stored in `team.json`.
- **The quota is noticed in long sessions.** After heavy use, the Studio stopped seeing the quota notice. An old notice, redrawn when a conversation is reopened, no longer triggers the switch either.

## [0.60.1] - 2026-12-18

### Added
- **Antigravity as orchestrator in the Studio.** The card opens Antigravity with the orchestrator persona, with read access and the hub tools only, and resumes the conversation after a restart.
- **A more complete adoption of existing projects.** `adopt` recognizes node:test, Jest, Vitest, Mocha and pytest and fills in the acceptance test command. In a node:test project without `package.json`, it also suggests `verify`.

### Fixed
- **The agy team delivers when the orchestrator is Codex with a sandbox.** Inside the sandbox, agy calls its tools by another name, and the hub refused the delivery with `sem_resultado`. The hub accepts both names now, and each agent can write its own result file. The team's agy also no longer updates itself in the middle of a job.
- **The tester has a browser when Codex runs in a sandbox.** The npm cache was read-only, so Playwright never started. Codex now uses a cache of its own for the project, separate from yours.
- **The alarm wakes Codex up.** With the Studio open in the browser, an automatic terminal reply counted as someone typing and held back notices for up to 30 minutes. The job sat idle between stages.
- **Status tells you whether a stage is really running.** `rodando` is the state of the job, so the orchestrator could wait for a stage nobody had started. `status` now shows `estagio_rodando` and the next step.
- **Acceptance tests no longer wait a fixed time.** On a busy machine, a test with a fixed wait failed the build of correct code. The quality role now writes tests that wait for the condition.
- **Plans with comma-separated files.** The hub read the whole list as a single file, never marked the task as done and blocked the job at final approval. It now accepts spaces or commas, and warns during review when a task matches no commit.
- **Jobs with an architecture decision.** The architect's task was never marked as done, so final approval blocked every job with an ADR. The hub now recognizes the architect's commit.
- **agy personas with valid YAML.** Five personas had an unquoted `[**]`, and agy could refuse the dev with `unknown agent`. The doctor now checks the installed copy, and `doctor --fix` refreshes it even when the version has not changed.
- **A plan with acceptance tests and no command configured.** `init` refuses before the build and says what to fill in. Before, acceptance was skipped and the dev had no way forward.
- **Acceptance tests that already existed.** Only a new or changed test has to fail before the code. Unchanged ones must keep passing. Moving a whole test to another file no longer counts as deleting it.
- **Codex as orchestrator on Ubuntu 24.04.** The system blocks the Codex sandbox by default, and Codex could not even read the project. The hub detects this, uses its own policy as the lock and warns on the card. The doctor shows the AppArmor profile for anyone who wants the system sandbox.
- **A shared Codex login.** The hub kept separate copies of the login for the team and the orchestrator, and refreshing one invalidated the others. They all use the same file now. When the login expires, the Studio says so and explains how to sign in again.
- **Codex no longer stops at the update notice.** The "Update available" menu blocked the orchestrator at startup. The hub now turns it off, as it already did for the other harnesses.
- **Codex with a sandbox uses the hub's tools.** Codex asked for approval on every tool and then refused it, so not even the intent was written. Only the hub's policy decides now.
- **`ausente status` no longer turns absent mode on.** Without the dashes, the command ignored the word and enabled the mode with automatic merge. `ausente`, `presente` and `autonomia` now refuse stray arguments and show the right form.
- **A policy denial says why.** The agent got a generic text and could give up on something that was allowed. The specific reason now comes first.

## [0.60.0] - 2026-12-16

### Added
- **An orchestrator in any harness.** In the Team panel you pick who orchestrates: Claude Code, Codex or Antigravity, each with its model and effort. The team stays mixed, one engine per role. Switching the harness starts a new conversation, with a notice.
- **The same lock for the orchestrator and the team.** The orchestrator now goes through the hub's policy on every action, like the agents. Claude no longer starts without permissions. It does not write code, not even from the terminal (`echo > src/…`, `cp`, `sed -i`). It does not write the vision, the architecture or the ADRs. Push and PR belong to the owner: delivery always goes through `HUB entregar`. Any tool the policy does not recognize is denied.
- **The orchestrator's MCP channel.** Every hub action and every planning write (intent, SPEC, tasks, guidance, plan) became an MCP tool with its own token. The token lives only in the server config and never reaches the agents. This is Antigravity's path: it works with no terminal and no direct writes.
- **Antigravity as orchestrator (hub side).** A persona with read-only access plus the hub tools, proven in a real test on agy 1.5.32. The doctor warns when the agy version changes.
- **Per-harness capabilities and a security smoke test.** A single table says what each harness has (hook, sandbox, MCP, whether it can orchestrate). The doctor checks the choice. `scripts/smoke-orquestrador.mjs` proves with the real harness that forbidden actions are denied, and records the approved version.
- **Orchestrator quota.** The hub decides between the backup engine and waiting for the quota to come back, schedules the wake-up and notifies the owner.

### Fixed
- **A question left to the owner becomes a real question.** A point the foundation debate left "for the owner to decide" now becomes a formal question with a free-text answer, and the answer reaches the ADRs.
- **A clean base at delivery.** The hub's runtime files go into `.gitignore`, and older projects get the new entries on the next `init`. Planning edited in the base during the demand is carried into the merge instead of blocking delivery. On `main` or `master` the hub never commits on its own.
- **The doctor no longer requires a third-party plugin.** The mattpocock plugin is now optional and recommended.
- **Team agents do not write to the hub's control folder.** A `team.json` changed in a worktree no longer reaches the branch.

## [0.59.0] - 2026-12-16

### Added
- **A visible team in the Studio.** Every team role has a fixed card from the moment the project opens, with its state, engine, model, write limits and last delivery. Product and architect gained a **Talk** button: the Studio opens a session for that role with the project's current state, and it closes when you end it. Quality does not talk, because whoever judges arrives without history.
- **An orchestrator not tied to Claude Code.** Each command's steps now live in `plugin/procedimentos/`, written without any harness's tools. The `/agy-sdlc:*` commands just point to them. A new `HUB alerta` command notifies the owner from any harness. This is the first step towards picking Codex or Antigravity as the orchestrator.
- **Team config by button.** When the orchestrator fills in `team.json`, the owner's inbox shows the diff and a "Review and commit the team configuration" button. `HUB team --commitar` does the same. Nobody has to type git anymore.
- **Generated files allowed.** Lockfiles, snapshots and generated code can be written by the building roles, listed in `limites.gerados` in `team.json`, an owner key.

### Fixed
- **Protected areas that protected nothing.** The vision's "Protected areas" section written by the foundation, with the path in backticks and an explanation next to it, was not read, so no area was protected. That format now works, and anything that does not become a path shows up as a warning on foundation approval, in `HUB freios` and in the doctor.
- **Per-story tests in any project.** In projects that are not Node (Python, Go, or tests outside `tests/`), the dev's verify could pass without running anything. It now runs the acceptance tests of the story and the previous ones, or the full verify.
- **Acceptance tests failing for the wrong reason.** A broken import, a syntax error or a collection error no longer count as red. A product module the story is about to create still counts. When the hub cannot read the runner, product confirms with an excerpt of the output.
- **Configuration errors do not spend the dev's attempts.** An acceptance command that does not run, or a SPEC file missing from the task's list, goes back to the orchestrator without using up build attempts.
- **A crash is always a gap.** Taking the server down with an outside request, an unhandled exception and leaking a secret can no longer leave review as a suggestion. The hub promotes them to gaps if a lens gets it wrong.
- **Repeated write denials.** The same write-limit denial three times in a demand becomes an owner item and does not count towards the brake. A denied command (like `git push`) does not stop the demand.
- **Foundation in away mode.** An unanswered foundation question stays with the owner: the orchestrator does not decide for them and does not spin in place.
- **Orchestrator reopened by mistake.** Right after the owner closed the orchestrator, the watcher could reopen it, because the terminal that was closing still counted as alive.

## [0.58.9] - 2026-12-15

### Fixed
- **The consecutive-blocks brake counts only the demand's own problems.** Blocks caused by engine quota, infrastructure, environment or an agent that died without a result no longer count. A demand that is resumed, or starts a stage again, leaves the sequence. The limit is now configurable in `team.json` as `freios.bloqueios_seguidos` (the default stays 3).
- **A TUI is no longer reported as closed by mistake on Windows.** With several TUIs open, the terminal sometimes announced its end with no exit code (node-pty's "AttachConsole failed") while the agent kept working. Now the Estúdio checks the process: if it is still alive, the terminal stays open until the process really exits.

## [0.58.8] - 2026-12-15

### Fixed
- **Delivery checks who owns the remote before push and PR.** In a clone of a third-party project, `entregar` tried to push and open a PR on the original repository. Now the hub checks through `gh` that the remote belongs to the user or to an organization, and that the user has write permission. If it does not, or the check cannot run, delivery stays a local merge, with a warning and the `remoto_nao_permitido` event. `gh pr create` never forks, and `adopt` warns when origin belongs to someone else. A remote the user does not own is allowed only through the `entrega.remoto_permitido` field in `team.json`.
- **Stray planning files on the base no longer block the local merge.** An untracked copy identical byte for byte to the branch (intent, SPEC, guidance or tasks) is removed before the merge. If the content differs, delivery stops and says why.
- **`test.js` at the root counts as a test.** The TDD check and the test guard recognize `test`, `tests` and `spec` (js, mjs, cjs, ts) at the root, plus the globs in the new `testes` field of `team.json`.
- **The acceptance red check runs test by test.** With `node --test`, every new test must fail on the base, so a test that already passes is no longer hidden in its file. With another runner, the check stays per file and records an `aceite_por_arquivo` event.
- **SPEC titles are no longer glued to the text.**

## [0.58.7] - 2026-12-15

### Added
- **Regression proof in acceptance (`data-prova="regressao"`).** In an existing project, a preservation criterion already passes on the base. A test file with "regressao" in its name must pass on the base, not fail, and is still required in the green check at the end of build. A story with only regression criteria is refused, because each story needs a criterion born red.
- **Library e2e (no `run.cmd`).** With no app to start, e2e becomes a check by execution: the tester runs the acceptance suite and the README usage example, without a browser.
- **Adopt warns when the project lint may break.** Batuta's files (docs, intent, VISION) may enter the project's lint or tests. The output suggests the xo, eslint and prettier ignore, without changing the project.

- **Migration guide from sdlc (`docs/migracao-do-sdlc.md`, in Portuguese).** Lists what was ported from the old sdlc plugin and what was left out, with the reason. It also has the step by step to move a project to Batuta and the differences that catch people out. sdlc is discontinued and Batuta is its successor.

### Fixed
- **`arquitetura.json` language is validated.** Only js, ts, py, go, rb, java, rust or other are accepted, plus aliases such as javascript and typescript. Before, descriptive text was accepted and the architecture check was skipped with no warning. A skipped check now records an `arquitetura_pulada` event.
- **A permission denial that ended the agent session.** The hub records `sessao_encerrada_por_negacao` and resumes the session with the denial explained, instead of treating it as a technical crash.
- **E2e leftovers.** New files the e2e created at the integration root, such as a `contraste.json`, also go to the tester's run.
- **End date in the schedule of a phased demand.** It used to show the end of phase 1. Now the last terminal event of the demand counts.
- **Crash cause in the document role.** The prompt gets the last events of each agent that crashed, with a rule to cite the recorded cause and not guess.
- **E2e with opencode counted as "not executed".** A test command shown in an allowed shell permission, or in the step title, now counts as execution.

## [0.58.6] - 2026-12-15

### Added
- **`agy-hub memoria <slug>`.** Returns the ai-memory project and workspace from the repository's `.ai-memory.toml`, so the delivery note lands in the right project. Without the file it uses the folder name and warns.
- **The orchestrator recovers on its own after "API Error: Connection lost".** When the transcript stops on an assistant reply with an API error, the Studio sends one "continue where you left off". It does this once per error, at most 3 times an hour, and records an `orquestrador_retomado_api` event. The Studio does not step in while the terminal is busy or the owner is typing.

### Fixed
- **E2e artifacts left loose in integration.** Tester videos, traces, `test-results/` and screenshots now go to the tester's run. Command debris (such as a file named `=22.18`) goes to `runs/<run>/sobras/`. Before, they stayed at the root and blocked the next phase's acceptance. Nothing is deleted.
- **An e2e run with redirected output did not count as executed.** A shell step that runs the suite with `>` or `| tee` now counts. `go test`, `cargo test`, `pnpm test` and `yarn test` are recognized too.
- **Planning files broke delivery.** `init` now commits the demand's intent, SPEC, tasks and guidance to the base. Before, they sat untracked on the base and the delivery merge failed. When the base is not the current branch, the hub warns.
- **The schedule showed a finished demand as blocked.** Approval and delivery now close the demand in the schedule, with an end date.
- **The document role claimed review lenses that never ran.** Its prompt now gets, per phase, which lenses ran and the verdict of each, with a rule not to claim a lens that is not listed. Review now records `revisao_lente` for every lens.
- **The `entregar` refusal for "SPEC not approved" did not say what to do.** It now explains what is missing and how to fix it. A plan with every phase approved and an intact hub hash also counts as authorization.
- **In the foundation, a request between roles became a decision.** A position that only asks something of another role ("ask the product role…") now becomes a pending item for that role's vision stage.

## [0.58.5] - 2026-12-15

### Added
- **`agy-hub retomar <slug> --refazer-revisao [--motivo]`.** Owner command for when a review fails because of a hub defect. It drops that review's pending gaps (`gaps_descartados` event), returns the build attempt and sends the demand back to review, without going through the devs. It only applies in build right after the failure, with the integration still at the reviewed commit.

### Fixed
- **Review lenses did not know the phase.** In a phased demand, the test lens asked for tests of the following phases and failed the current one. Now the lenses get:
  - the phase, its criteria and the owner's guidance;
  - the rule that anything from a future phase is not a gap;
  - the real file list per owner, which used to come in broken.
- **Acceptance suite green with 0 tests.** The suite ran with the working directory in the quality folder, so the root-relative glob found nothing. Now it runs at the root, and a suite that executes no test fails with a clear reason.
- **Build diagnosis.** Integration logs stay in `runs/build-N/integracao/`. The failure event now carries the gaps and the full reason, no longer cut at 120 characters.
- **Ownerless gap went to every dev.** An integration failure now goes to the file's owner, found through the commit author, the plan or "Arquivos seus". With no single owner, it goes to everyone with a "may not be yours" warning.

## [0.58.4] - 2026-12-15

### Added
- **`agy-hub descartar <slug>`.** Owner command that discards a demand's run and returns to the point before `init`.
  - Stops the processes and closes the TUIs.
  - Removes the worktrees and the branches of the demand, its devs and its phases.
  - Moves the state to `.agy-sdlc/descartados/<slug>-<date>/`, drops the plan hash mark and the prepare marks, and records a `descartado` event.
  - Keeps the approved intent, the plan and `orientacao.md`.
  - Refuses a demand already delivered.

### Fixed
- **Stories born green in order.** The product role wrote stories whose criteria would already pass with the earlier stories' code (for example, querying clicks after counting them). The acceptance stage requires red on each phase's base, so those phases got stuck. Now the product role must give each story at least one criterion that fails on the earlier stories' code, and the architect's check returns a `story-sem-vermelho` conflict.
- **Phase barrier only on the attempt's commit.** A future-phase file that an earlier attempt had already brought into integration stayed there. Now the barrier checks the whole phase diff in integration, from the commit where the phase started to HEAD. Deletion is never blocked, and the gap says exactly what to remove.
- **Acceptance red in a project with no code.** In the first story the base has no app. The request to the quality role now explains that a failure caused by the missing entry point counts as red. The test loads the product through a dynamic import and talks to the real app, with no stub. The `aceite_vermelho` event carries `base_vazia: true`.

## [0.58.3] - 2026-12-14

### Fixed
- **Task text reached the dev mangled.** When reading the plan, the hub dropped every `<code>` from the task text, and with it the package, route, script and file names. The dev got sentences like "create package.json (dependency ; scripts , …)". Now only the status box and the evidence are removed. All other `<code>` becomes backticks in the prompt and the SPEC.
- **The dev left its phase with no barrier.** The prompt listed the dev's tasks from every phase, and in phase 1 the dev built what belonged to phases 3 to 5. That broke the red proof of the following stories. Now:
  - in a phased demand, the prompt carries only the current phase's tasks;
  - at commit, a file that only future-phase tasks ask for becomes a gap for the dev: "future-phase file".
- **The worktree had no dependencies in a project born empty.** `preparar` ran once per worktree. Now the mark stores a fingerprint of the dependency files (package.json, lockfiles, requirements, pyproject, go.sum). The hub prepares again when it changes: before each dev, at integration before verify and acceptance, and in the red proof. A worktree with an old mark that has dependencies today is prepared once more.

## [0.58.2] - 2026-12-14

### Fixed
- **The orchestrator got stuck in the Studio TUI when asking the owner.** The AskUserQuestion dialog held the session: text sent by the Studio was lost inside it, and the resumed session stayed stuck. In the Studio, the hook now denies the tool and tells the orchestrator to write the question in its reply text, with numbered options and its recommendation. The `pergunta_orquestrador` event and the owner alert still fire. The orchestrator persona, `/agy-sdlc:intent` and `/agy-sdlc:fundacao` say the same.
- **The product and architect roles had no way to run in the plan.** `plano stories` and `plano conferir` only returned the request for the role. With `--rodar`, the hub runs the role through the team:
  - `plano stories <slug> --rodar`: the product role writes stories and acceptance criteria in `specs/<slug>/stories/`.
  - `plano conferir <slug> --rodar`: the architect checks the plan. Its conflicts are merged with the deterministic check's conflicts.
- **The approved foundation is now committed.** `VISION.md`, `docs/fundacao/`, `docs/arquitetura/` and `docs/adr/` land on the base with the message "docs: fundação aprovada pelo dono". Without this, the dev worktrees had neither the vision nor the architecture. `.agy-sdlc/fundacao.json` is local state and goes to `.gitignore`.
- **ADR with the wrong name.** The architect prompt cited the Batuta example file, so the project's first ADR came out with that name. ADRs are now numbered from the next free number, named after the decision.

### Changed
- **Foundation questions accept more than one option** (`fundacao --responder Q2=O1+O2`, and checkboxes in the Studio). Each chosen option becomes a decision, for when the options complement each other instead of excluding each other.

## [0.58.1] - 2026-12-14

### Fixed
- **The foundation brought the whole Studio down on Linux.** At the end of a session, the hub cleans up processes the agent left running in its folder, and in the foundation that folder is the project root. When the first role finished, the cleanup sent SIGKILL to the Studio, the orchestrator, the hub itself and the other agents, leaving no error. Now:
  - the foundation runs in a shared folder;
  - agents working together in the same folder do not clean up each other's processes;
  - the cleanup spares the parent process chain, the Studio, the portal and any other `agy-hub.mjs`;
  - the cleanup refuses to run at the root of an adopted project and records a warning instead.
- **`database is locked` when several OpenCode instances open together.** Opening now retries up to 3 times, with growing waits, and records a `nova_tentativa` event.
- **The foundation no longer gets stuck in "running".** If the hub is about to exit with an agent pending, it records `fundacao_queda` and counts the attempt as a stage failure. `fundacao --rodar` returns the reason as JSON.

## [0.58.0] - 2026-12-14

### Added
- Stage 5, wave 4 — rubric with per-role evidence:
  - **Three new lines in the delivery rubric**, read from the event log:
    - acceptance: score and command;
    - architecture: check result and the architect's verdict;
    - central suite: score of the full acceptance suite.
  - **Approve refuses without all three** and names the missing item. The orchestrator still runs no new review.
  - **"Not applicable" counts as present**, always with a reason. It covers hotfix, bug and docs; a project without `arquitetura.json`; a `team.json` without `qualidade`; or a demand opened before the `aceite` stage. Old projects do not get stuck.
  - **A real gap** is when the demand should have the evidence and does not. For example: `arquitetura.json` exists but the demand has no check; the last check ended in violations; or the architect lens ran without a verdict.
  - **In the Studio**, the demand shows a "Delivery rubric" section with who approved each line (hub, architect, product). It reads from `GET /api/revisao/rubrica`.
  - **New events:**
    - review records `revisao_lente` with the architecture lens verdict;
    - `suite_aceite` now carries `comando` and `placar`.

## [0.57.0] - 2026-12-14

### Added
- Stage 5, wave 3 — definition of done per story:
  - **Stories written by the product role.** In a `feature` or `enxame` demand, each plan phase is a story. Each acceptance criterion states how it will be proven: `data-prova="teste"` (automated acceptance test) or `"tela"` (tester checks the screen).
    - `plano gerar` refuses a story without acceptance and an acceptance without a proof form, naming the phase. `init` runs the same check, even if the plan lost its type mark.
    - The SPEC lists, per story, the criteria and the proof form.
    - The new `agy-hub plano stories <slug>` returns the request for the product role. The orchestrator still owns tasks, file owners and verify.
  - **Executable acceptance before build.** With `qualidade.pasta` and `qualidade.cmd` in `team.json`, feature and enxame get an `aceite` stage before build.
    - The quality role writes the story's acceptance tests in the central suite.
    - The hub proves each new test fails on the base commit, in a clean worktree. A test born green goes back to quality.
    - The product role reads each test against its criterion and approves or returns it.
    - At the end of build, the story's acceptance tests must be green before review.
    - Without `qualidade` in `team.json`, the stage is skipped and the `aceite_pulado` event is recorded.
  - **The dev does not touch acceptance tests.** Rule `aceite-protegido` denies writes in the acceptance suite folder to every role except quality, including via shell. A wrong acceptance test: the dev reports a block and the fix goes back to quality.
  - **TDD checked at build.** A dev whose diff changes product code with no new or changed test fails. The exception is a task marked in the plan with `data-sem-teste="reason"`; an empty reason is refused.
  - **Guard against weakened tests (ported from the sdlc test-guard).** These become gaps with `file:line`, before review:
    - removed test;
    - new `skip` or `only`;
    - always-passing assertion;
    - assertion deleted with no replacement.
  - **Full acceptance suite at each story's integration**, on top of the project verify, under the verify lock. It also runs when a flaky verify approves the build. When an old acceptance test breaks, the gap names the story that created the test and the commit that broke it.

## [0.56.0] - 2026-12-14

### Added
- Stage 5, wave 2 — foundation and architecture as law:
  - **Project foundation (`/agy-sdlc:fundacao` and a Foundation button in the Studio).** A structured debate between the product, architect and quality roles, capped at two rounds. In round 1 each role writes its position without seeing the others. In round 2 each one reads the others and writes objections, which only count with an alternative. What converged becomes a decision. What diverged reaches the owner as a closed question, with each role's recommendation.
    - Outputs: `docs/fundacao/visao-proposta.md`, with the seven vision sections, each written by the role that owns it; `docs/arquitetura/arquitetura.json`, validated by the hub in the ADR 0001 format; one ADR per structural decision.
    - In an existing project, the architect draws the architecture that already exists and lists the deviations as backlog, without refactoring anything.
    - Only the owner writes the vision. They edit the proposal in the Studio and approve it, and the hub copies the text to `VISION.md`.
  - **Foundation gate.** `team.json` gets `fundacao: "exigir" | "avisar"`.
    - With `exigir`, `init` of a `feature` or `enxame` demand refuses until the foundation is approved, and says why.
    - `adopt` writes `exigir` in a new project and `avisar` in a project that already has code.
    - Projects adopted before this version stay in `avisar`.
  - **Architecture as law.** At integration, the hub checks the diff's new JS/TS imports (`import`, `export from`, `import()` and `require()` with a relative path) against the dependencies allowed in `arquitetura.json`, with everything else denied by default. Each violation goes back to the dev as a gap with `file:line`, the source module and the target module. Changing the JSON without an ADR in the same diff is also a gap.
  - **Architecture lens with the architect.** In review, the architect role receives the Architecture section of the vision, the JSON and the ADRs, and covers what the check cannot reach.
  - **Plan checked before the gate.** The new `agy-hub plano conferir <slug>` checks the plan against the architecture before the owner sees it. If the plan declares an ADR, the demand gets an `arquitetura` stage before build: the architect writes the ADR and the new JSON.

### Changed
- `docs/arquitetura/**` joins the always-protected paths. Outside the architect, rule `arquitetura-protegida` denies writes, including via shell.

## [0.55.0] - 2026-12-14

### Added
- Stage 5, wave 1 — technical team:
  - **Per-role identity with a hub-enforced limit.** Each persona (`plugin/agy-plugin/agents/sdlc-*.md` and the orchestrator) opens with six fixed sections: Profession and purpose, Artifact, Decides and vetoes, Limit, Bar, Handoff. The frontmatter declares `escreve:` and `nunca:` (globs). The policy denies file-tool writes outside that limit with rule `limite-do-papel`, on top of the existing guards (which win, including `plano-protegido`), and explains the limit to the agent. A format test enforces the six sections and the match between the written Limit and the frontmatter.
  - **`produto`, `arquiteto` and `qualidade` roles.** They enter the hub, `team.json` (engine, model, MCP), doctor, the Team panel and the Studio from a single role source (`plugin/hub/lib/papeis.mjs`), with no scattered fixed lists. They have their own personas, `resultado.json` contracts in CONTRATO and deliver through the channel. Doctor warns when architect or quality use the same engine and model as the dev. They join no stage yet; that comes in the next waves.
  - **ADR 0001 (Archify spike).** The architecture law will be a minimal own JSON in `docs/arquitetura/arquitetura.json` (modules, paths and allowed dependencies, deny by default). Archify v3.3.5 stays for drawing and as an optional checking engine for JS/TS.

### Changed
- The orchestrator only conducts: module boundary, domain and ADR decisions move to the architect (`codebase-design` and `domain-modeling` triggers leave its persona).
- `docs/arquitetura/**` and ADRs are outside the dev, manager and document limits.

## [0.54.7] - 2026-12-13

### Fixed
- An orchestrator question no longer stalls silently: when the Orchestrator card opens an `AskUserQuestion`, the hook records a `pergunta_orquestrador` event (questions and options, truncated) and fires the new `pergunta_dono` alert, once per question. The hook only warns; in away mode it still denies the question as before.
- `parar` on a demand in `aguardando_infra` now moves it to `bloqueado` (as the contract already said). Before, the automatic infra resume revived the stopped demand and ran build and verify again against the orchestrator's or owner's decision.

## [0.54.6] - 2026-12-13

### Fixed
- Agents' heavy tests respect the machine verify lock: while a hub verify runs, a test or typecheck command that uses the whole machine (`vitest`, `jest`, `npm test`, `test:coverage`, `playwright test`, `node --test`, `tsc --noEmit`, `verify*.sh`, loops included) is denied with rule `teste-pesado-trava-ocupada` and an explanation to the agent: wait ~N min or run just the file with `--maxWorkers=1`. Commands limited to 1-2 workers, git and reads stay allowed. Before, one dev's test loop made another demand's integration verify fail by timeout.

## [0.54.5] - 2026-12-13

### Fixed
- An infra crash names the role's real engine and model (`opencode (openai/gpt-6-sol) crashed…`), no longer "agy". An authentication failure (expired token, `HTTP 401`, `not logged in`…) does not relaunch the agent: the stage stops with `infra:` and says which login to redo (`opencode auth login` with the model's provider, `claude /login`, `codex login`, agy login); `infra` event with `fase:"auth"` and `auth` alert.
- Verify failing on a loaded machine: Testing Library async timeouts (`findBy*`/`waitFor` with "Unable to find an element", `Timed out in waitFor`, `exceeded timeout`) count as load and go to the infra rerun instead of a code fix.
- A request denied by the policy now reaches the agent explained: rule, reason and what the role may do (e.g. tester → Playwright MCP tools), once per rule per run (`negacao_explicada` event). In the Claude/Codex TUIs the text goes in the hook reason.
- e2e passes only if the tester exercised the app: with no real test-tool call (browser MCP or an allowed test command) in the run, the stage returns `erro` ("e2e sem execução", `e2e_sem_execucao` event) and the demand stops for an e2e relaunch, without going back to build.
- Read-only git commands in the demand worktree (`git diff a...b`, `git log`, `git show`…) are no longer denied as `plano-protegido`: the `...` of a range no longer counts as a `..` traversal. The manager can also list branches (`git branch --show-current`, `-a`…).
- TUI resume: the request to the Studio retries when the keep-alive connection already closed (`fetch failed`) instead of opening a new conversation; test A6 no longer fails under load.

## [0.54.4] - 2026-12-12

### Fixed
- Resume absorbs the base that moved: when a blocked demand is resumed and its base branch got commits after it started (for example, a fix for a flaky test), the hub merges the base into the integration before running again; verify runs on the new commit. In a swarm mother, phases not yet integrated also receive the updated mother. On conflict the demand stays stopped and the reason lists the files (`codigo: conflito_base`). After review (e2e onward) `entregar` still merges the base.
- The batedor test no longer depends on the calendar date.

## [0.54.3] - 2026-12-10

### Fixed
- Base verify after merge: a load failure in files the demand did not touch no longer pauses deliveries. The hub applies the same load rule as the phase verify, reruns it and reports the `verify_base_infra` alert.

## [0.54.2] - 2026-12-10

### Fixed
- Agent TUI: a slow screen read no longer takes the session down. Before, the hub thought the terminal had died and tried to open another with the same id ("terminal already running"); now it reuses the live terminal or waits for the old one to close before reopening the conversation.
- Delivery outside the hub recognizes squash merges: `entregar --fora` and the automatic detection accept the demand when merging it into the ref changes nothing, and refuse listing the files that differ.

## [0.54.1] - 2026-12-10

### Added
- `verify.pastas` in `team.json`: when every file a phase changed falls under a declared folder, the phase integration verify runs only that folder's command. The parent demand and delivery still run the full verify.
- `agy-hub entregar <slug> --fora <ref> --motivo "..."`: records that the demand was delivered another way (branch, commit or PR). The hub only accepts it after confirming the demand's code is in the ref.

### Fixed
- Heavy verifies really run one at a time on the machine: a waiter no longer gives up after 15 minutes or takes the turn of a long verify.
- A failed verify reaches the dev with the log path, the files and the failing lines (vitest, jest, tsc, eslint), instead of an item with no file.
- A worker timeout in a test nobody touched counts as environment: the hub reruns it on its own and doesn't send the dev to fix it.
- The environment probe waits for the machine to calm down before counting an attempt, and the swarm parent demand resumes without probing the app.
- A finished demand whose code is already in the base no longer shows as "needs delivery" in autonomous mode or in the Studio.

## [0.54.0] - 2026-12-09

### Added
- **Claude Code and Codex in the real TUI on the card (E6).** Agents on these engines, including the swarm manager, run the harness's own interface on the Studio card, like agy. Permission stays with the hub: a hook checks the same policy as ACP mode before every tool, and the session only gets the task after that hook answers. The Team panel has "How each engine runs" (automatic, TUI or ACP per engine); automatic uses the TUI when the Studio is up.

### Fixed
- Preparing the worktree (`npm ci`) and running verify no longer freeze the hub: sessions already open keep answering instead of all dropping with "timeout initialize".
- In the Team panel, the swarm fields no longer show red while loading.

## [0.53.0] - 2026-12-09

### Added
- **Swarm and autonomy in the Team panel.** The panel has a Swarm section (phases in parallel, devs per phase and the project's total agents, with a warning when the numbers don't fit the caps) and an Autonomy section (manual, plan or dark factory, plus automatic resumes). None of it needs hand edits to `team.json` anymore.
- **Swarm visible in the Studio.** Each phase shows in a frame with its name, state and dependencies; the manager stands out as the lead and devs appear from the moment their worktree is being prepared.

### Fixed
- A conflict between devs of the same phase no longer stalls the phase: the dev restarts on top of the integration and redoes their part, instead of the build repeating without running anyone.
- A blocked dev no longer takes the phase down: the rest is integrated and the manager unblocks it in the integration; if it can't, the phase asks for a replan without losing the work done.
- Files changed in the checkout or by the worktree setup no longer end up in the hub's, dev's or manager's commits.
- The hub commits the `team.json` saved by the panel on its own during local delivery, without asking the owner to run a command.
- `agy-hub autonomia --modo` changes only the mode and keeps resumes and externals.
- The swarm manager's card shows in the Studio, and the agent cap fields are readable.

## [0.52.0] - 2026-12-08

### Added
- **Swarm with a manager (E4).** A large demand splits into phases in the SPEC (`## Fases`, with dependencies and files). Each phase gets a branch, worktrees and a team of up to 5 devs (`enxame.devs_por_fase`), and independent phases run at the same time (`enxame.max_fases`, default 3), within the agent and per-engine caps.
- **Manager role.** One per phase: nudges and relaunches whoever stalled, resolves merge conflicts only in the conflicted files and reviews the team's code before the demand's review. It doesn't edit the SPEC, tasks or another phase's tests, doesn't approve and doesn't deliver.
- A finished phase merges into the parent demand with verify; once all are in, the parent goes through review with lenses, e2e, document, approval and delivery.

### Fixed
- The owner-only command guard can no longer be bypassed with shell tricks (quotes inside a word, variables, `eval`, piping into a shell) and doesn't block the orchestrator's normal commands. Owner operations are also checked inside the hub, and the orchestrator can't write or run a script that tries to pass as the owner.

## [0.51.0] - 2026-12-08

### Added
- **Dark factory (E1).** With `autonomia: "escura"`, the orchestrator approves intent and SPEC, the pipeline resumes blocks, exhaustion and lack of progress on its own (capped per demand) and delivers into `dev` when checks, reviewer and approval pass. `main` and protected areas stay with the owner. External requests (scout, trigger, webhook) only get in with `autonomia.externos`, which belongs to the owner.
- **Reliable verify.** A per-machine lock stops suites from fighting for CPU. A test that fails by timeout runs again alone once. A failure only in a test the dev didn't touch that passes alone is infra, not a rejection. No test is skipped.
- **An agent without `resultado.json` no longer blocks the demand.** The hub nudges the session and relaunches it with the conversation resumed before counting it as infra.
- **E2E test account.** The owner sets `e2e.conta` (variable names `E2E_`/`TEST_`, never the secret in git); a tester without login becomes a request to the owner, not a block.
- **Claude Code and Codex as engines (E2).** Any role can use `claude` or `codex` through the official ACP adapters, with the owner's subscription. The hub forces the permission-asking mode, isolates personal settings (`settingSources: []`, `CODEX_HOME` with only the login), picks model and effort per role and caps agents per engine (`limites.agentes_por_motor`). Exhausted quota moves to the reserve engine.
- **Rotate token from the panel (E3).** Portal and Studio get "Rotate token": the old one stops working at once, including open connections.
- **Reason Network as a default app.** The doctor shows the agent network (daemon, MCP, team) and setup explains the install, including a self-hosted relay. Batuta never installs or signs in on its own.

### Changed
- The "3 blocked demands" brake now warns instead of stopping the factory (`freios.bloqueios: "pausa"` keeps the old behavior).

### Fixed
- The command policy checks commands given as a list (`argv`) and scripts inside `bash -lc`, `cmd /c` and `powershell -Command`.
- The doctor only runs absolute-path binaries, without a shell, configured in the hub folder.

## [0.50.1] - 2026-12-08

### Fixed
- Tests that checked real SPECs now read minimal copies in `tests/fixtures`, so the suite is green in the public repository too.

## [0.50.0] - 2026-12-08

### Added
- **The dev fixes with memory (F4).** The fix round reopens the dev's and the reviewer's conversation from the previous round, each with only its own items. No process stays alive between delivery and verdict.
- **Marks on the plan (F5b).**
  - The hub ticks each box in `plano.html` with evidence: file:line, run or command.
  - A large demand moves phase by phase.
  - The plan is protected: `approve` refuses a plan changed outside the hub.
  - A "Plan" button in the Studio opens the plan isolated.
- **Selective return (F6).** After a fix, the pipeline repeats only the stages the diff may have affected. The others stay pinned to the commit they approved. When in doubt, it repeats.
- **Demand types (F7).**
  - A bug only passes with the hub's proof that the test failed before and passes after.
  - A docs demand doesn't start the app.
  - The `e2e.navegador_visivel` option shows the tester's browser on the desktop.
  - The tester tests the Studio itself with a token, on a read-only instance.
- **Hub loop (F8).** With `laco: hub`, the hub runs the next stage on its own and only wakes the orchestrator when there is a decision to make.
- **Slots (F9).** Several demands move at once when their files don't overlap (`max_demandas`, `max_agentes`). Finishing has priority over starting.

### Fixed
- The hub waits for the agent process to really exit when closing, with no orphan process left behind.
- An environment block in review resumes without probing the app.
- Infrastructure errors no longer count as environment errors.
- Agents can't run the hub or write the demand's state files through the shell.

## [0.49.0] - 2026-12-07

### Added
- **Environment is not a defect.** Environment failures (app down, quota, network) become `aguardando_infra`: the hub resumes on its own with caps (`infra.max_retomadas`, `infra.max_sondas`) and alerts when exhausted, without spending a code round. The e2e stage watches the app (sentinel), restarts an app that died and tells the tester when it went down. New `agy-hub saude`.
- **The plan becomes the rubric (F5a).** `agy-hub plano` reads the HTML plan (phases, items, per-item evidence) and generates SPEC and tasks; the plan is protected and phase status follows the pipeline.
- **Faster verify without losing guarantees.** A dev's verify runs only affected tests (by import and by path reference; when in doubt, runs more); the full suite always runs at integration; approval, delivery and base reuse the verify when the commit is the same and the tree is clean. Slow tests tagged `[estúdio real]`. `verify_por_estagio` metric.
- `.gitattributes` with `merge=union` for history docs, so parallel demands don't conflict.

### Fixed
- A reviewer that rejects with gaps but reports `bloqueado` now counts as a rejection with a checklist, not a blocked agent.
- A dev only commits the files listed in its task (in the index, on renames and with parenthesized notes); failures in another owner's files are not a dev block.
- Tester shell uses an allowlist: writes only into the run's `tmp`, read-only git, no `~`, `cd`, expansions or writing tools.
- Health checks only on localhost and without following redirects.

## [0.48.0] - 2026-12-07

### Added
- **Free worktree for the dev.** New `remover_arquivos` tool on the hub channel (dev only, inside its own worktree, item by item with a re-check); `curl`/`wget` allowed only for the local network, never writing outside the worktree; `docker compose` only with `team.json → docker: true`; creating links (`mklink`, `ln -s`, junction) is denied to every agent; sessions run with `CI=true` and `npm_config_yes=true`.

### Fixed
- **Redo no longer throws work away.** It only redoes after rejections that do not converge (a shrinking checklist never redoes) and goes back to the current base tip, keeping what the review approved and base merges.
- **Environment counter** only counts failures (fail/error) and resets when the stage passes.
- **CLI e2e:** the tester gets `runDir/tmp`; a criterion not run because of the environment is not a code failure and does not go back to build.
- **Review against the remote base** (`origin/<base>`), and `entregar` updates the local base after the GitHub merge.
- **Studio "Deliver as owner" button** works (no `confirm()`), shows the result and logs an event.
- **Missing git credentials** in `entregar` become an instruction: `gh auth setup-git`.

## [0.47.0] - 2026-12-07

### Added
- **Hub delivery channel.** The agent delivers its result by calling the `entregar_resultado` tool of a hub MCP server (`batuta`) instead of writing a file outside its folder. The hub validates on the spot and sends the error back to the same agent, which fixes it in the same turn; project rules, hooks or .gitignore no longer block delivery. `reportar_bloqueio` records the reason and type (spec, environment, access).
- Works for every ACP session (agy and OpenCode) and for agy's TUI. Read order: channel → json block in the reply → file. `team.json → canal` key (on by default). Metrics count deliveries by route and engine.

### Fixed
- The scout's daily summary measures age by date, not file time (the test broke on its own at midnight).

## [0.46.1] - 2026-12-05

### Fixed
- **The environment no longer burns attempts.** A verify whose failures pass in isolation becomes "flaky verify" and the build goes on; infra retries, agents with no result and permissions denied by the policy don't count toward `max_tentativas_build` (own limit `max_tentativas_ambiente`, default 5, which blocks, never exhausts). The first review rejection always goes back to the devs with the checklist.
- **Verify gaps with names.** The gap and reason list up to 5 failed tests (name, first error line and file); thrash compares those names.
- **Verify and the e2e app run without the Studio's variables** (`AGY_SDLC_DENTRO_ESTUDIO` and friends), which made hook tests fail only inside the pipeline.
- **Delivery doesn't go back to build over a flaky test:** it re-runs only the failed files in isolation; if they pass, it proceeds and records it.
- **Guidance for everyone:** `specs/<slug>/orientacao.md` now reaches the tester, reviewer and document too; the tester knows curl/wget are denied and to use Playwright.
- **SPEC amendments reach the branch:** approve brings the current SPEC, tasks and guidance into the final commit.
- **No port races in tests:** test servers listen on port 0 (no race between suites, no Windows reserved range).
- `adopt` ignores `.agy-sdlc/team-origem.json` and `.agy-sdlc/autonomia.json`; `planejar-spec` requires listing consumers when a SPEC changes an output contract.

## [0.46.0] - 2026-12-05

### Added
- **planf3 inside the plugin** (`agy-sdlc:planf3`, MIT, credit to disler/planf3). In an adopted project the plan lives in `docs/planos/<slug>/plano.html`; `agy-hub plano caminho <slug>` returns the same path. Images are off by default (`team.json → planos.imagens: false`); the skill never ticks a box, the team does the work.
- **Matt Pocock's skills are required.** `doctor` requires `mattpocock-skills` and planf3; `doctor --fix` installs the official plugin. Warns when another loose planf3 sits in `~/.claude/skills`.
- **`adopt` prepares the agents' docs:** `docs/planos/`, `docs/adr/`, `docs/agents/issue-tracker.md`, `docs/agents/domain.md` and the `## Agent skills` block in `CLAUDE.md` or `AGENTS.md`, showing the draft first. The portal's "New project" commits all of it with the adoption.
- **Engineer-and-architect orchestrator:** the persona gained "How you decide" (smallest change, vertical slices, proof before opinion, stop at the criterion, blocker vs improvement, short ADR) and "Skill triggers" (grilling, domain-modeling, codebase-design, research, prototype, diagnosing-bugs, writing-for-agents, code-review, planf3).
- **agy side:** `tdd` with one test at a time and vertical slices; new `reproduzir-bug` (a failing test before the fix); `revisar-spec` with the project-standards and spec-conformance axes.

## [0.45.2] - 2026-12-05

### Fixed
- **Devs on OpenCode can write files again.** OpenCode 1.19 sends the file path relative to the agent's folder; the hub resolved it against the repository root and denied every dev write ("write outside the role's area"). Relative paths now resolve against the session's working folder; anything escaping it is still denied.
- **Blocks with the right reason.** When an agent ends blocked or without a result, the demand's reason quotes the last permission the hub denied (rule and path), instead of only "no file was changed".

## [0.45.1] - 2026-12-04

### Fixed
- **Objective review, no loop.** The first round becomes a numbered checklist (K1, K2…) with owner, file:line and the expected result; later rounds only check the checklist and what changed, and a new finding outside that becomes a suggestion. At most 3 rounds (`revisao.max_rodadas`): once exhausted, the demand goes to your inbox and only you can grant more. The rubric lives in `specs/<slug>/rubrica-revisao.md` and goes into the PR body.
- **Agent result without having to write the file.** If a project rule (for example Reversa) stops the agent from writing `resultado.json`, the hub accepts the same JSON at the end of its reply. A refusal with no result stops right away instead of being retried as infrastructure.
- **No extra review rounds by the orchestrator.** The final gate checks the rubric; whatever does not block goes to the backlog and opens no demand. Back-to-back fixes on a just-finished demand (`Corrige: <slug>`) warn you in the inbox.
- The orchestrator cannot edit or delete the review and pipeline state, neither through the editor nor the shell.

## [0.45.0] - 2026-12-04

### Added
- **Game room in the Factory.** Whoever finishes does not sit idle at the desk: after the confetti, they get up and play pool, ping-pong or foosball in pairs (spectators and a bench when the room fills up). When the demand ends, everyone leaves through the door; if it reopens, those on their way out come back.
- **Devs wait for the verdict.** A dev who delivered stays at the desk with an hourglass, "awaiting review", and only goes to play after the review approves. If it sends work back, they get back to work.
- **Team panel explained.** Each review and reserve-engine field got a short explanation: the swarm is review-only (never build), and lenses and limits are disabled when they do not apply.

## [0.44.0] - 2026-12-04

### Added
- **Factory at any angle.** Orbit and tilt the office with the right mouse button (or Alt + drag), two fingers on a phone, the Q/E, R/F and H keys, or the ↺ ↻ ⇡ ⇣ ⌂ buttons. The wall in front hides, monitors and signs follow the angle, and "Fit" works from any view. The angle is saved per project.
- **More human characters.** Adult proportions, elbows and knees, hands and shoes, a face that blinks, 8 hairstyles and beards, detailed clothes by role and a contact shadow. They really sit, type with their forearms and walk with their knees. The orchestrator mascot stays the same as on the site, with new animation.
- **Engine alerts.** When the hub falls back to the reserve engine, the inbox says which agent and stage, from which engine and model to which, and why (including the effort adjustment). It also tells you when the main engine is back. Engine, model or effort changes made outside the Team panel raise an alert with the before and after.

### Fixed
- **The reserve follows your settings.** When switching engines, the hub re-reads `team.json` and uses that role's model and effort for that engine.
- **Quota per model family.** Running out of Claude models inside agy no longer takes agy's Gemini offline.
- **Inbox "Open".** Opens the item in place, without reloading: a blocked demand with its reason and Resume and Guide the orchestrator; a review suggestion with Turn into intent and Discard; Scout and Brakes at the right section. Resume respects a stop and warns about a pause.
- **Dialogs close on outside click and on Esc**, in the Studio and the portal. With unsaved changes, "Discard changes?" shows up.

## [0.43.0] - 2026-12-04

### Changed
- **The Factory is now a virtual office.** Reception with the queue, developer desks, the hub rack, review room, test bench, docs library, the orchestrator's glass office, shipping and a support desk. The stage's musical theme is gone.
  - The orchestrator is the Claude Code mascot in voxels; dev, reviewer, tester and document are people with hair, skin and clothes by role, posed by state (typing, thinking, blocked, waiting for you, delivered, failed).

### Added
- **Each desk's monitor shows the agent's latest real steps** (tool and file, failure, denied permission, nudge, relaunch), with no arguments or tokens.
- **Stage trail** on the wall and in the bottom strip, with each stage's result and attempt.
- **Larger agent card:** build round, steps, denied permissions, nudges, relaunches, result and latest steps.
- Block icon by reason (quota, permission, question, infrastructure), the "waiting for you" reason, a queue with demand names, and brakes (pause, drain, protected area) at reception and on the rack.
- Confetti on delivery and smoke on failure, only when the state changes; off with "reduce motion".

## [0.42.0] - 2026-12-04

### Added
- **Project vision.** `VISION.md` at the root, with goals, users, principles, architecture, out of scope, quality bar and protected areas. The Studio has an editor with a section preview, and `adopt` creates the template.
  - The vision's protected areas add to the brakes'; themes such as auth, payments and migrations become file patterns.
  - Planning checks the intent against the vision, and the review's architecture lens gets the Architecture section.
- **Scout level 1, off by default.** A read-only agent walks the project by area (security, tests, architecture, performance, bugs, experience, docs, dependencies) and proposes work as **draft intents**. Nothing runs until you approve.
  - Turn it on in `team.json` → `batedor`. It runs when the intent queue gets short and the interval is up, never during pause, stop or drain, and it counts toward the daily limits.
  - A finding without a real `file:line` evidence is dropped. What you reject does not come back, not even under another title.
  - "Run scout" button and a card with the last round in the Studio.
- **Spot checks.** Part of the automatic deliveries (and every delivery that touched a protected area) becomes an inbox item for you to check: "All good" or "I found a problem", which becomes a draft intent.
- **Daily summary** in `.agy-sdlc/resumos/`, with deliveries, rejections, new lessons and what is waiting for you; it goes to the inbox and the notice.

### Changed
- **An intent you did not write only runs after your "Approve".** Scout drafts, triggers and review suggestions show under "Drafts waiting for you", in the Studio and the inbox. The orchestrator cannot approve any of them.
  - An intent approved outside the Studio (by editing the file or in chat) shows as "approved outside the Studio: confirm" and waits for you, without stalling away mode. In the terminal, `agy-hub intent --aprovar <slug>` (owner only).

## [0.41.0] - 2026-12-03

### Added
- **Brakes: limits the code enforces, not the agent.**
  - **Protected areas.** A delivery that touches a protected area only goes out with you: in away mode and plan autonomy, the automatic merge stops. Set it in `team.json` → `protegidos`. `.agy-sdlc/`, `.claude/`, `CLAUDE.md`, `AGENTS.md` and licenses are always protected, in any folder. Renaming out of the folder or changing case does not escape.
  - **Daily limits** in `team.json` → `limites` (demands started, automatic deliveries, agent sessions and hours; 0 = no limit). Hitting a limit pauses: nothing new starts, what runs finishes, and the pause clears at the turn of the day. Three demands blocked or exhausted in a row also pause, and then only you resume.
  - **Drain stop.** "Finish what is running and stop" in the Studio and "Stop all" in the portal: nothing new starts, what runs finishes, then the Studio stops. Optional deadline; once it passes, it becomes an immediate stop and you are told what was left halfway.
  - **Verify on the base after delivery.** If it fails: alert, automatic deliveries paused and a fix intent in draft.
  - **Overlap notice** when a new demand touches files of another open one.
  - **Brakes panel in the Studio**, with protected areas, today's usage against each limit, pause, stop and the "Deliver as owner" button.
- **The watchdog notifies when the team pauses** on a limit and respects the drain stop: it restarts a Studio that falls during the drain and only opens the orchestrator to finish what is running. The pause also shows in the inbox.

### Changed
- **Only the owner releases.** Hooks keep the orchestrator from using `entregar --confirmado`, resuming the global pause, changing limits, protected areas or autonomy, and touching the control files in `.agy-sdlc`. A command touching `.agy-sdlc` outside the worktrees only passes with known readers or the hub itself. It is not a sandbox: the CONTRATO lists what still escapes.

### Fixed
- **Stopping a demand on Linux also ends the agent**, which used to be left orphaned. Your own processes open in the demand folder are not killed, only reported.
- **Tests no longer read the real projects** of whoever runs the suite.

## [0.40.0] - 2026-12-03

### Added
- **Single inbox in the portal.** One list with everything waiting for you, across all projects, including the ones that are off: browser request, blocked or exhausted demand, agent question, quota with no backup engine, delivery touching a protected area, SPEC or intent to approve and watchdog findings.
  - Counter at the top, ordered by severity and age. **Seen** removes an item from the counter; it only leaves the list when the condition is gone.
  - **Open** starts the project's Studio if needed and lands on the right demand.
  - The Studio gets the same panel, filtered to the project.
  - Push without duplicating the watchdog: what the watchdog already notifies stays with it; the inbox notifies agent questions and quota with no backup after the same wait, and only when the orchestrator is free.
  - Texts are masked and shown as plain text.

### Changed
- **Default language follows the browser** (Portuguese, English or Spanish) in the portal and the Studio until you pick one.

## [0.39.0] - 2026-12-03

### Added
- **Baton pass between sessions.** When the same task restarts in another session (engine switch for quota, switch you asked for, or a retry after an infrastructure failure), the new session gets a summary of what the previous one did: where it came from and why, changed files, last steps and the agent's last words. No model, up to 6,000 characters, with secrets masked.
  - The new session checks the diff before editing and does not redo what is done.
  - If nothing was done, the prompt stays as before.

### Fixed
- **An engine switch asked in the TUI is not repeated** in the next session, and a message in the same batch arrives only once.
- **A message you send while the session opens is no longer lost.**
- **Slow git no longer turns into a wrong list in the handoff.** Each operation has a single 60 s budget (`AGY_SDLC_GIT_TIMEOUT_MS`); when it runs out, the session goes on with the original prompt.
- **A Studio that cannot write its own registry shuts down** instead of staying alive with no owner. On Windows, the write retries when the file is in use.
- **The portal no longer restarts any queued Studio while it closes.**

## [0.38.0] - 2026-12-03

### Added
- **Line watchdog in the portal.** Every 2 minutes the portal checks each project and tries to unblock it on its own before calling you. It is fixed code, with no model and no quota spent.
  - A Studio that went down is restarted. After a VPS reboot, the projects that were on come back by themselves. When you stop a project, it stays stopped.
  - A stopped orchestrator with a demand in progress is woken up with a state summary, if away mode or plan autonomy allows. With you present and no autonomy, the watchdog only notifies.
  - Anything waiting for you for more than 15 minutes (browser request, blocked demand, intent or SPEC to approve) sends a notice, repeated every 4 hours while it lasts.
  - Each portal card shows the watchdog badge (up to date, acting, notified) and a panel with the latest entries.
- **Notices outside the Studio.** Web Push on phone or computer, through the portal's "Enable notices on this device" button, and an optional webhook to plug in another system or a future app. A notice never carries a token or secret.
- **Orchestrator alarm clock.** `agy-hub despertar --em +20m --nota "..."` schedules a resume. Instead of waiting, the orchestrator schedules and ends its turn.
- **English, Portuguese and Spanish texts** for the watchdog, notices and alarm clock. Each device gets notices in the language it was enabled in.

### Fixed
- **Secret masking no longer eats the closing parenthesis** when the secret sits at the end of a parenthesized span.

## [0.37.0] - 2026-12-02

### Added
- **Cross reviewer.** With no fixed engine for the reviewer, the hub picks an installed engine that is not paused by quota and differs from the one that built: one model's code is reviewed by another. If that engine fails, the review reruns on the usual one. In the **Team** dialog the reviewer gets an **Automatic** option (`team.json` → `revisao.cruzada`).
- **Review swarm.** On large demands (over 400 lines or 15 files, not counting SPEC, intent and lockfiles), architecture, tests and security lenses run in parallel next to the conformance reviewer. Gaps are merged without duplicates and any lens with a gap fails the review. In the 3D Factory each lens shows at the Review station (`revisao.enxame`: `auto`, `sempre` or `nunca`).
- **Review suggestions.** What does not block goes to `specs/<slug>/sugestoes.json`, and in the Studio each suggestion can become a draft intent.

### Changed
- **Delivery only ships the reviewed commit.** After review only text and images in `docs/` may be added (md, txt, png, jpg, gif, webp, mmd, pdf); new code, executables, links or submodules send the demand back to review. On the third round trip the demand is blocked with the `entrega_volta` alert.
- **Checked GitHub delivery.** The PR merge uses the exact commit that was checked (`--match-head-commit`); if the PR changed, delivery stops.
- **Nothing is discarded on delivery.** Uncommitted changes in the integration folder are saved as a patch in `specs/<slug>/runs/` before any restore; without a copy, delivery stops.
- **A malformed review fails** instead of passing.

### Fixed
- A delivery blocked by a conflict or a verify timeout got stuck on resume; it now returns to done and the unverified merge is undone.
- Saving the **Team** dialog before the model list loaded wrote empty rows.

## [0.36.0] - 2026-12-02

### Added
- **Project lessons.** The reviewer and the tester can write down general rules they learned in a demand ("the logic module never changes the list it receives"). They go as notes into the dev, reviewer and tester prompts of the next demands, at most 20 (`team.json` → `licoes`).
  - Stored in `.agy-sdlc/licoes.json`, local and outside git. `licoes.ativo: false` turns it off.
  - The orchestrator also teaches when it rejects: `reject <slug> --gaps` accepts `{ "gaps": [...], "licoes": [...] }`.
  - **Lessons** button in the Studio: lists what the team learned, where it came from and how often it repeated, with an option to forget.

### Upgrading
- In an already adopted project, run `adopt` again so `.gitignore` gets the `.agy-sdlc/licoes.json` line.

## [0.35.0] - 2026-12-02

### Added
- **3D Factory mode in the Studio.** The **Flow | Factory** switch at the top replaces the cards with a 3D building. Each agent stands at the station of its current stage: intake, build, integration, review, E2E, docs, approval, delivery or repair.
  - Each figure shows by pose, color and symbol whether it is working, thinking, waiting for you, blocked, failed, done or idle. Amber is only for who waits for you.
  - The label shows the current action ("Edit src/app.js", "Run npm test"). Command arguments, tokens and passwords never show.
  - Boxes move with meaning: from dev to conveyor, from conveyor to review, back to the owner of the mistake and, once approved, to the truck.
  - Click a figure to open the agent in the inspector. Keyboard, screen reader and reduced motion are supported, and it works on phones.
  - View only: it does not change how the team works. The 3D code is downloaded only by those who pick Factory; without WebGL, the Flow stays on screen.
- **English, Portuguese and Spanish texts** for the new mode.

### Changed
- **Internal extension points.** New Studio and portal routes and screens now live in their own files. Nothing changes in daily use.
- **Sidebar avatars only animate while the agent works.** With the team idle, the Studio page barely uses the processor, in Flow and in Factory.
- **New Studio dependency:** `three` 0.187.0, installed by itself the first time it opens after the update.

## [0.34.0] - 2026-12-02

### Changed
- **Project browser on official Google Chrome.** When the `google-chrome-stable` package is installed, the Studio uses it instead of the Playwright Chromium: the "Chrome for Testing" banner goes away, and Google sign-in and sites accept it better. The package updates through `apt` and ships the Ubuntu AppArmor profile. The doctor warns when it is missing, and section 1b of `docs/instalacao-vps.md` shows how to install it. Existing profiles keep their logins.

## [0.33.3] - 2026-12-02

### Fixed
- **Copy and paste in the project Browser.** While you are in control (Take over), Ctrl+V (or Cmd+V) pastes text from your computer into the project Chrome, and what you copy there reaches your clipboard. If the browser does not allow reading the clipboard, the **Paste text** button opens a hidden field: paste and press Enter (handy for API keys).
- **Project browser in German.** The VPS is outside Brazil and sites answered in the language of the IP country. The project Chrome now starts in Brazilian Portuguese with the Brasília time zone (`team.json → estudio.navegador.idioma` and `.fuso` change it). It applies when the browser restarts. The IP is still the VPS one, so European cookie notices may still show.

## [0.33.2] - 2026-12-02

### Fixed
- **Deleting a project left its browser behind.** The portal now stops the project Chrome and deletes its profile, with the saved logins, together with the folder. The preview before deleting warns when the project has a browser.

## [0.33.1] - 2026-12-02

### Fixed
- **Browser view stuck on "connection lost".** With the dialog open, the screen now reconnects by itself after 2 s while the project browser is still running.

## [0.33.0] - 2026-12-02

### Added
- **Browser: border while the orchestrator acts.** The Browser screen gets an amber border while the orchestrator is using Chrome, and the status reads "Orchestrator acting…", so you know when to keep your hands off.
- **Browser: action history.** Next to the screen, a list of what the orchestrator did (time, action, target), read from its conversation. Typed text, form values and scripts never show, and URLs drop their query and fragment.
- **Browser: the orchestrator asks for control.** `agy-hub navegador --pedir "<reason>"` alerts you in the Studio, opens the Browser with the request banner and the Take over button highlighted, and waits until you click Hand back. `--aguardar` keeps waiting and `--cancelar` gives up. Orchestrator rule 8 now uses it for passwords, 2FA and captchas.

## [0.32.0] - 2026-12-02

### Added
- **Apps, phase 2: OAuth login and MCP per team role.**
  - **Check connections** tests each server in Claude Code and OpenCode, flags the ones that need a login and shows how to authenticate in each engine; the token stays in the engine.
  - The **Team roles** column releases a server to dev, reviewer, tester or document (`team.json → mcp`). The hub now accepts any MCP an engine knows: it builds the definition with its values for the agent's session, and the permission policy still applies.
  - CLI: `agy-hub mcp --saude` and `mcp --papeis <name> --lista dev,tester`.

## [0.31.1] - 2026-12-02

### Fixed
- **Apps: adding to Claude Code with env or headers failed.** The `-e` and `-H` flags of `claude mcp add` take several values and swallowed the server name; the name now comes first. Removing a server Claude does not have counts as ok.

## [0.31.0] - 2026-12-02

### Added
- **Apps (MCP) in the Studio.** A top-bar button opens a table of every MCP server in each engine (Claude Code, agy, OpenCode), showing when one is off. The form adds a stdio server (command, arguments and env) or an http server (URL and headers) to the checked engines, and Remove takes it out of all of them. Claude and agy are configured through their own CLIs, without a shell; OpenCode through the `mcp` key of `opencode.json`. Env and header values never come back to the page. CLI: `agy-hub mcp --listar | --adicionar '<json>' | --remover <name> [--motores ...]`.

## [0.30.0] - 2026-12-02

### Added
- **Project browser on the VPS.** New Browser button in the Studio, shown only on Linux without a display. It starts a project Chrome with saved logins (Xvfb, openbox, x11vnc and a profile in `~/.agy-sdlc/navegadores/<project>`). You watch it live through noVNC, click **Take over** to type a password or 2FA and **Hand back** to return to view only. The orchestrator operates it through the `navegador` MCP (Playwright on the project's CDP); the team's agents do not get this browser. VNC uses a unix socket and CDP listens only on 127.0.0.1. CLI: `agy-hub navegador --subir|--parar|--estado`. `doctor` checks the dependencies, and the setup, with the AppArmor profile that keeps Chrome's sandbox on, is in `docs/instalacao-vps.md`.

## [0.29.0] - 2026-12-02

### Added
- **Base and in-progress project in the portal's "New project".** After the key, the portal reads the repository's branches and you choose the base for requests. With no `dev`/`develop` in a repository with history, it suggests "In-progress project": it adopts on the default branch with `--ignorar-local` and commits nothing, instead of creating a local `dev`. Also from the CLI: `agy-hub novo --continuar --base <b> --andamento` and `--branches`.

## [0.28.3] - 2026-12-02

### Fixed
- **Copy in the Studio terminal.** Claude Code turns on terminal mouse mode and copies its own selection through OSC 52, which the Studio terminal ignored; the text now reaches the clipboard. Right-clicking a selection (Shift+drag) also copies.

## [0.28.2] - 2026-12-01

### Fixed
- **Terminal window opening every 60 s on Windows.** The Studio runs without a console and called git and taskkill without hiding the window; every child process call now uses `windowsHide`, and a test fails if one appears without it.

## [0.28.1] - 2026-11-28

### Changed
- **Portal with the Batuta brand.** The project list shows the baton dropping notes in place of the three logos, and the tab title and icon now say Batuta.

## [0.28.0] - 2026-11-28

### Added
- **Batuta brand in the Studio.** The top bar shows the pixel baton, which keeps time and drops notes, and the name Batuta in place of the three logos; the tab icon also changed.
- **Custom tooltip on icon buttons.** Hovering or focusing with the keyboard shows the menu name in a label, with no default browser tooltip.
- **Pixel avatars.** Sessions appear with the characters from the site: the Claude Code mascot on the orchestrator, the Antigravity arc on the agy agents, the OpenCode block and the baton on the hub. Each one looks around, blinks and makes randomized movements; while working, it sways faster. They are drawn in the browser, so the `@dicebear` dependency was removed.
- **Notes on the wires.** A message in transit between two sessions became musical notes running along the wire, in place of the dot.
- **Musical notes with code.** When you turn the sound on or go back to the project list, notes and code symbols pop out of the button. Respects the reduced motion preference.

### Changed
- **Metrics and Team with icon only.** The top buttons (machine, metrics, team and sound) lost their border and background.

### Fixed
- **Long orchestrator activity still took over the top bar.** The "live" indicator now has a maximum of 300 px.

## [0.27.0] - 2026-11-27

Public release as **Batuta**, with the fixes from the security audit.

### Added
- **Batuta site.** Bilingual static page (English by default, Portuguese in the top selector) in `site/`: stage with curtain and sound, How it works, Features, Install, Roadmap, Changelog, Contributing, Security and License.
- **Public repository.** MIT license, contribution guide, README in English and `scripts/exportar-publico.mjs`, which exports the tree and blocks personal data leaks.
- **Orchestrator panel in the Studio.** When the orchestrator is selected, the tabs show Pending items, Your turn (draft intents and SPECs, deliveries waiting for your OK), Agent alerts and Decisions from `docs/decisions.md`.
- **`agy-hub confiar`.** Confirms a cloned project so the plugin starts acting on it.

### Fixed
- **Cloned project acted on its own.** A third-party repository with `.agy-sdlc/` started the Studio and followed away mode or an approved plan without your confirmation. Now it only acts on a project you adopted or confirmed, and ignores `ausente.json` and tokens versioned in git.
- **Studio token readable by the agents.** The permission policy denies reading the Studio and portal registry and calls to the orchestrator routes; the files get 0600 permission.
- **Status forged with a Unicode line separator.** `Status: approved` counts only on the first `Status:` line and lines with U+2028/2029/0085 are rejected; the external text of triggers is sanitized.
- **Gaps in the denied command list.** `git -C ... push`, `rm` and `del` in any form and inline interpreters with network, process or delete access are now denied.
- **`GET //` request brought down the Studio and the portal.** It now answers 400.
- **Local panel without token.** `agy-hub painel` prints the link with the token, checks the Host and escapes all text on the page (CSP with nonce).
- **Studio top bar broke with long names.** Project, demand and activity are truncated with an ellipsis, with the full text in the `title`.

## [0.26.2] - 2026-11-26

### Fixed
- **Open tab stayed on the old version.** When the Studio restarted on a new version, the open page kept the old files (for example, the side panel box that had already been removed and without the new buttons). Now the page detects the version change, shows a notice and reloads itself.

## [0.26.1] - 2026-11-26

### Added
- **Triggers on all projects.** `gatilho github --todos` looks at the issues of all registered projects, and `gatilho agendar` installs a single schedule for the machine (user systemd on Linux, Task Scheduler on Windows). A project adopted later joins on its own and updating the plugin does not require reinstalling anything. To remove a project: `team.json → gatilhos.github: false`.

## [0.26.0] - 2026-11-26

Trust in the agents' work, based on the talk "All Code Is Slop (Except Mine)" by Lauren Tan: verification is the most important step, and a rule that matters becomes a check, not text.

### Added
- **Deferral blocked at build.** A new comment with TODO, FIXME, XXX or HACK in code (outside markdown) fails the dev's build, with `file:line`. The agent underestimates its own time and defers what would take minutes. Turn it off with `team.json → barrar_adiamentos: false`.
- **Base verified again on delivery.** Before the merge, the hub merges the current base (another demand may have landed) and runs `verify` again. If it breaks, the demand goes back to build with the error. If there is a conflict, it stays blocked with the files. Turn it off with `reverificar_na_entrega: false`.
- **Restart from scratch.** After 2 consecutive rejections (review, e2e or approval), the build discards the demand's code and restarts from the initial commit, with a prompt asking for a new, simpler solution (`refazer_apos`, default 2; 0 turns it off). The same failure twice restarts once before blocking.
- **Trust metrics.** "Metrics" button in the Studio and `agy-hub metricas`: approved on the first try, builds per demand, median hours from request to delivery and revert rate on the base, with one line per demand.
- **External triggers.** `agy-hub gatilho github` (issues with the `agy-sdlc` label), `gatilho texto` (cron, alert) and `POST /api/gatilho` (webhook) create a draft intent, with the outside text marked as data. Nothing runs until you approve. Guide in `docs/instalacao-vps.md`, section 5b.

### Changed
- Personas:
  - dev: "do it now" and "don't copy hacks";
  - reviewer: rejects bad patterns that will be copied and deferred work;
  - document: a one-off adjustment does not become a decision;
  - orchestrator: a problem that comes back becomes a test or lint, and a one-off adjustment does not become a rule.

## [0.25.0] - 2026-11-25

### Added
- **Take over an agent.** "Take over" button on the card (and in the panel) of a working agent: the hub stops nudging, stops demanding the result and stops counting that agent's maximum time. You control it through the card's terminal: Esc, another model (`/model` in agy, Ctrl+P in OpenCode), conversation.
  - When the agent writes `resultado.json`, the stage continues on its own and the orchestrator receives it as usual.
  - "Hand back" returns control to the hub, which resumes watching.
  - The card you took over gets a blue border and the status "you are in control"; the orchestrator does not touch it.

## [0.24.1] - 2026-11-25

### Fixed
- The card logo follows the agent's engine: after the switch (quota → fallback, or Switch engine), the dev card shows the OpenCode logo, not the Antigravity one.

## [0.24.0] - 2026-11-25

### Added
- **Away mode resumes on its own.** When stopped, it depended on no one to stay stopped: now the Studio checks every minute and wakes the orchestrator when
  - the scheduled time arrives: `ausente --parar --motivo "..." --retomar-em +80m` (or `17:15`, or an ISO date), for example the quota reset;
  - the project moves (you approved an intent, a demand changed state);
  - there is a pending item and 30 min have passed (at most 6 times in a row without progress).
  - With no pending item (everything delivered, or waiting for you to approve something), it does not wake up.
- **Message box on agent cards without a terminal (ACP)**, with attachments. The message enters the agent's next turn.

### Changed
- The agent side panel lost the text box (now redundant): Nudge, Relaunch and Switch engine remain.

### Fixed
- **Switching engine on Windows left agy alive.** Closing the terminal did not end the agy process (nor its child MCPs). Now the whole tree is terminated.
- **The card did not show OpenCode after the switch.** The card stayed on "error" because of the previous session's error (quota) and the old agy terminal, still alive, prevented OpenCode from appearing. Now the card considers only the current session and opens a clean OpenCode in place of agy.

## [0.23.0] - 2026-11-25

### Added
- **Switch an agent's engine mid-task.** In the agent panel (Studio), choose the engine (agy or OpenCode) and, if you want, the model, and click Switch engine: the same task restarts in a new session on the chosen one. The orchestrator does the same with `agy-hub controle <slug> <agente> trocar --motor opencode [--modelo X]`.

### Fixed
- **Exhausted quota froze the agent.** The agy warning ("Individual quota reached ... Resets in 1h17m43s") was not recognized: the hub nudged every 8 min and relaunched the session, going nowhere. Now the session ends right away and the task goes to the fallback engine (Team → Fallback engine). The exhausted engine stays out until the reset it announced, not just 30 min.
  - With no fallback engine, the orchestrator receives the `cota` alert, with the time the quota returns and the command to switch the engine.
- A new session of the same agent does not re-read the requests (message, switch) that the previous one already handled.

## [0.22.0] - 2026-11-25

### Added
- **Attachments in the message box.** Image or any file (PDF, CSV, spreadsheet, zip, code), up to 25 MB each, via the paperclip button, pasting (Ctrl+V) or dragging into the box.
  - Each attachment becomes a label above the box (thumbnail for images, extension for others), with × to remove it; Backspace with empty text removes the last one.
  - On Enter, the paths go in quotes together with the text, in a single message. You can send attachments only.
  - The files stay in `.agy-sdlc/anexos/`, with the original name cleaned (no folder, no accents). The folder has its own `.gitignore`: it never enters a commit, not even in projects adopted before this version.

## [0.21.0] - 2026-11-25

### Added
- **Message box under each Studio terminal.** Writing in the box happens in the browser, with no delay, and Enter sends the whole message at once (paste followed by Enter). On a distant VPS (about 250 ms round trip), typing directly in the terminal waited for the round trip of each key; with the box, that wait happens once per message.
  - Shift+Enter breaks the line.
  - With the box empty, Enter, Esc, arrows, Tab and Ctrl+C go straight to the terminal (menus and interrupt). Esc always goes to the terminal.
  - An image pasted into the box takes the same path as the terminal.
  - The terminal still accepts direct typing.

## [0.20.2] - 2026-11-25

### Fixed
- **e2e without Google Chrome (VPS).** Playwright MCP looks for stable Chrome (`/opt/google/chrome`) by default; on a machine with only Playwright's Chromium, the tester's first action failed ("Chromium distribution 'chrome' is not found"). Without Chrome installed, the hub and `doctor` pass `--browser chromium`. `doctor` also checks whether Chromium is downloaded and, with `--fix`, downloads it.
- **Co-author on the orchestrator's commits.** Claude Code adds `Co-Authored-By` by default. `doctor` checks `attribution.commit = ""` in `~/.claude/settings.json` and, with `--fix`, writes it.
- **Portal reported a live Studio as stopped.** The check had a 1.5 s limit; a busy Studio missed the deadline and the portal answered 503 and, worse, the orphan sweep could terminate its agents. Now a live process that is just slow counts as busy; stopped means connection refused or dead process. The proxy caches "up" for 5 s, instead of checking on every request.
- Portal tests without a fragile fixed deadline (they failed about 1 in 6 runs).

## [0.20.1] - 2026-11-24

### Changed
- **Portal with finer polish:**
  - translucent, fixed top bar, with content passing underneath;
  - buttons react to touch (slight compression);
  - the ⋯ menu grows out of the button that opened it;
  - windows appear as a material (blur and scale), with the background receding to give focus;
  - the notice enters and leaves by the same path;
  - cards have a slight elevation on hover;
  - indicator numbers have fixed width;
  - the hash and time of the last commit are never cut off (only the message, with the full text in the title);
  - the portal respects "reduce motion", "reduce transparency" and "increase contrast".

### Fixed
- The "New project" window showed the key step and the "I already added it" button right from the start. The component style overrode the `hidden` attribute.

## [0.20.0] - 2026-11-24

### Added
- **Whose turn it is (F3).** The pipeline in "awaiting approval" is the orchestrator's gate, and it asked nothing of the owner, which was confusing. Now the Studio distinguishes:
  - "orchestrator reviewing", while the gate is theirs;
  - **"Waiting for you"**, when the orchestrator stops at the prompt waiting for an answer: push/PR OK, a question or the plan. In that case a purple button appears at the top, which leads to its terminal, with notification and sound.
  - The portal shows "waiting for you", "agents working" or "orchestrator working" on each project, and puts those waiting for you first. Available at `GET /api/vez`.
- **Quota per project (R1, Linux with systemd).** Each Studio starts in its own unit (`agy-projeto-<nome>`) with `MemoryMax` (default 16G), `CPUQuota` (600%) and `TasksMax` (4096). The values change in `team.json → estudio.limites { memoria, cpu, tarefas }` or in `AGY_SDLC_LIMITE_*`. A heavy build does not take down the other projects, and **Stop** terminates the whole tree: orchestrator, agents and e2e apps. `AGY_SDLC_SYSTEMD=0` goes back to the old mode.
- **Orphan sweep (R3, Linux).** Every 2 min, the portal terminates processes left over inside a stopped project (folder or worktrees) and logs it. Shells (bash, tmux, ssh) never count. `AGY_SDLC_ORFAOS=0` turns it off.

## [0.19.1] - 2026-11-24

### Fixed
- Machine monitor: the `ps` used for the measurement itself appeared at the top of the process list.

## [0.19.0] - 2026-11-24

### Added
- **Portal that looks like a product:**
  - header with the logos;
  - project cards with GitHub repository (with link), branch and base, last commit, demand and port;
  - buttons with icons and windows for New project, Help and Delete.
- **Delete project (⋯ menu):**
  - before deleting, shows the commits not on GitHub and the uncommitted files;
  - requires typing the project name;
  - stops the Studio and deletes the folder, the worktrees and the project's SSH key;
  - only deletes inside the projects folder; the GitHub repository stays.
- **Server usage in the portal:** CPU, memory, disk and load, plus the htop-style "Processes" panel, with cores, memory, swap, disk and the top consuming processes.
- **Machine monitor in the Studio:** an icon in the top bar opens the same htop-style panel, which updates every 2 s.
- **Help in the portal:** how to create a project and how to register the deploy key on GitHub.

### Changed
- The Studio top bar shows the Claude, Antigravity and OpenCode logos, without the name.

### Fixed
- **Team panel stuck on "loading models".** The model list (`agy models` and `opencode models`) ran synchronously and froze the Studio server on first open. Now it runs in the background and is ready when the Studio starts.
- **Text lost in the orchestrator terminal.** A burst of keys (dictation, automation, fast typing) lost chunks inside Claude Code. The browser → portal → Studio → terminal path was measured with no loss: 3,000 of 3,000 keys. The fix is that the Studio now delivers bursts as a paste (*bracketed paste*). Control keys still go out immediately and in order.

## [0.18.0] - 2026-11-24

### Added
- **New project through the portal.** The "+ New project" button asks for a name and origin.
  - **GitHub:** the portal generates an SSH key just for the project (`~/.ssh/agy_<nome>`, Host `github-agy-<nome>`) and shows the public part with the link to Deploy keys. After you paste the key with "Allow write access", it clones, uses the remote's `dev`/`develop` as base (or creates `dev`), adopts agy-sdlc, commits the adoption and opens the Studio. No GitHub token stays on the server.
  - **Empty:** creates `main` and `dev`, adopts and opens.
  - The clone runs in a separate process (`agy-hub novo`), and the portal does not freeze. A key not yet accepted gives a clear message.
- **Stopping idle Studios.** The portal stops the Studio that has been idle for `AGY_SDLC_OCIOSO_MIN` minutes (default 60; 0 turns it off). Idle means: no open page, no demand running or awaiting approval, no away mode and no output in the terminals in the last 2 min. The Studio reports this at `/api/ocioso`.
- **Stopped project:** opening `/<nome>/` shows the "Start and open" button.

### Fixed
- The portal only redraws the list when something changes. Before, the redraw every 5 s could swallow the click on Open.
- VPS guide: the portal service with `KillMode=process`. Without it, restarting the portal took down the Studios it had started.

## [0.17.0] - 2026-11-24

### Added
- **Project portal (`agy-hub portal`).** A single address for all projects: `/` lists the projects with the state of the most recent demand and the Open, Start and Stop buttons; `/<nome>/` opens the project's Studio. The portal forwards the page, the API, SSE and the terminal (WebSocket). The portal has its own token, and each Studio still requires its own. The project name is the folder in lowercase, without accents, or `team.json → estudio.nome`. Projects whose Studio has started once and the folders in `AGY_SDLC_PROJETOS` are included. On the VPS, the tunnel now points to the portal, and the domain no longer changes when a new project is added.

### Changed
- **Studio works behind a prefix.** The page uses relative paths, and the token and preferences stored in the browser are separated by project. Behind the portal, the header shows "← Projects". The Studio accepts the portal's origin (port 4700 or `AGY_SDLC_PORTAL_PORTA`).

## [0.16.0] - 2026-11-24

### Added
- **e2e recording.** The tester records video (`.webm`, with one chapter per criterion) and a Playwright trace on every e2e. The hub stores both in `runs/e2e-N/tester/playwright-mcp/` and packs the trace into `trace.zip`. In the Studio, the Result tab of the tester card shows the video and the trace link, which opens at trace.playwright.dev or with `npx playwright show-trace`. The playwright MCP runs with `--caps devtools`; `doctor --fix` updates the registration in agy and keeps the version pinned.

### Changed
- **Infra failure repeats the stage, instead of going back to build.** Before, an agent that finished without `resultado.json` (crashed, froze, downloaded the browser midway) counted as a rejection: the dev redid correct code and the demand burned an attempt. Now the hub repeats the same agent in a new run folder (`e2e-1b`…) up to `team.json → max_repeticoes_infra` times (default 2), without counting an attempt. If exhausted, the state becomes `bloqueado` with the reason `infra: …` and the `infra_esgotado` alert arrives. Each repetition appears in `.agy-sdlc/eventos.jsonl` (`tipo: infra`) and raises the `infra_repeticao` alert.

## [0.15.4] - 2026-11-24

### Fixed
- **Studio behind a tunnel (VPS + Cloudflare Access).** The terminal did not open and nothing accepted typing: the `https` page tried `ws://`, which the browser blocks, and the server only accepted the `127.0.0.1`/`localhost` origin. Now the terminal uses `wss://` when the page is `https`. The public origin goes in `AGY_SDLC_ESTUDIO_ORIGENS` (comma-separated) or in `team.json → estudio.origens`; `https` only, exact origin. The token is still required.

## [0.15.3] - 2026-11-24

### Fixed
- **Stage killed by lack of RAM.** Claude Code terminates background shells when memory gets tight, and the hub's stage runs in one of them. In Prumo this killed the build 3 times, and away mode stopped waiting for the owner. Now the Studio opens the orchestrator with `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1`.

## [0.15.2] - 2026-11-23

### Fixed
- **Linux: cleanup of forgotten processes.** The hub only terminated the root process, and the children (for example, the server a smoke test started) stayed alive holding the worktree. Now it terminates the whole tree, as `taskkill /T` already did on Windows.
- **Linux: Studio terminal that would not close.** Stopping a terminal only sent SIGHUP, which a hung program ignores (agy waiting for login, for example). Now, if the process is still alive 2 s later, it receives SIGKILL.
- **Tests:** the tests that start the Studio in the same process use the fake agy. Before, they opened the real agy, which without login froze the suite. The suite passes on Ubuntu 24.04 (62 of 62), validated on the work VPS.

## [0.15.1] - 2026-11-23

### Fixed
- **Exhausted demand stopped the orchestrator.** The Stop hook did not count the `esgotado` state as pending, so the orchestrator could end the turn without trying again. Now the pending item asks for a diagnosis and one of two outcomes: resume with `--mais-tentativas 2` or escalate. Meanwhile, no other demand starts.
- **The reason for the verify failure disappeared.** The gap kept only the last 30 lines of output, and the name of the failing test (for example, `panicked at tests/login.rs:42`) was left out. Now the gap also includes the failure lines from the middle of the output. The full output goes to `runs/<build>/integracao/verify.log` and to `runs/<build>/dev-N/verify.log`.

## [0.15.0] - 2026-11-23

### Added
- **Plan autonomy** (default, `team.json → autonomia: "plano"`). The SPEC the owner approved authorizes the whole plan, even with the owner present. The orchestrator:
  - drives the stages and delivers to the integration base with `HUB entregar <slug>`, without `--confirmado` and never to `main`/`master`;
  - moves on to the next approved SPEC, one demand at a time, without asking whether it may proceed.
- The Stop hook of the Orchestrator card applies in this mode too: with authorized work pending, it returns the next action instead of letting the turn end on a question.
- `HUB autonomia [--status | --parar --motivo "..." | --modo plano|manual]`. `--parar` is for escalating through the closed list; the hook applies again when progress changes. `autonomia: "manual"` keeps the old flow (asks before delivering).

### Kept
- A draft SPEC and a new intent remain the owner's gate when the owner is present (in away mode, the orchestrator approves the SPEC, as in 0.14.1).

## [0.14.2] - 2026-11-22

### Fixed
- **Restarting the Studio changed the port.** Without `--port`, it took the first free port from 4710. With two projects restarted together, the ports swapped and the saved link opened the wrong project. Now it goes back to the port from the previous registry (`estudio-servidor.json`) when it is free.

## [0.14.1] - 2026-11-22

### Fixed
- **Away mode stopped to ask for SPEC approval.** The hook only saw demands with `pipeline.json`; an approved intent with a SPEC still to be written or in draft was invisible, and the orchestrator ended the turn asking. Now those intents become pending items:
  - no SPEC or in `draft`: the orchestrator writes or reviews it, approves it itself (`Status: approved (modo ausente, orquestrador)`) and records it in `docs/decisions.md`;
  - approved SPEC: `init` and the `run` loop, one demand at a time, respecting the intent's dependencies.
- A `draft` intent remains the owner's, and a merge into `main`/`master` still requires `--permitir-main`.

## [0.14.0] - 2026-11-21

### Added
- **Reasoning effort per role.** The Team panel gained the Effort column, which shows only the levels of the row's model. Examples: glm-5.3-flash has low, high and max; gemini-4-hydrogen goes from low to xhigh; deepseek-v4-pro has high and max. A model without levels appears as "fixed". The value goes in `team.json → esforco` and applies to both engines:
  - agy via ACP: the level goes in the model id;
  - agy in the TUI: `--model <base> --effort <level>`;
  - OpenCode: `set_config_option effort`.
- **Nearest level.** If the model in use does not have the requested level (for example, when the fallback engine takes over), the hub uses the nearest level; on a tie, the lower one. This is recorded in the `esforco-ajustado` event.
- **Orchestrator effort** in the Team panel (`estudio.esforco_orq`). Claude Code opens with `--effort`, and the start panel shows the level.
- The card subtitle shows model and level (for example, "glm-5.3-flash · max"), and the session log records the applied effort.

### Fixed
- Several agy devs opening together sometimes failed to mark the folder as trusted. On Windows, writing agy's settings fails if another process is reading the file at that instant; now it retries.

### Changed
- In the Team panel, the agy Model column lists the base model ("gemini-4-hydrogen"), and the level goes in the Effort column. Old `team.json` files remain valid.

## [0.13.1] - 2026-11-21

### Fixed
- **The side panel shows only the current demand.** In 0.13.0, the other active demands (for example, a blocked one) were still listed below the selector. Now they all appear only in the side panel. With no demand chosen, the selector shows the most recent one.

## [0.13.0] - 2026-11-21

### Changed
- **Demands in the sidebar became a selector.** The sidebar shows the current demand (with the state as a badge and the total) and only the other still-active ones; finished ones leave the sidebar, leaving room for the agents. Clicking the selector opens a side panel with all demands, split into "In progress" and "Finished", with date, a state-colored badge and a name filter. It closes with Esc or a click outside.

## [0.12.3] - 2026-11-21

### Fixed
- **Studio terminals in black and white** (Claude Code and agy). When the Studio was opened from a shell with `NO_COLOR` (such as an agent's shell that restarts the Studio), the terminals inherited the variable and turned colors off. Now the terminals always receive `TERM=xterm-256color` and `COLORTERM=truecolor`, without `NO_COLOR`/`FORCE_COLOR`.

## [0.12.2] - 2026-11-21

### Fixed
- **The Studio orchestrator opened the old panel** (`http://127.0.0.1:4700`) on every demand. The panel is for whoever drives from outside the Studio; inside it, the Studio already shows the agents, the stages and the history.

## [0.12.1] - 2026-11-21

### Fixed
- **Shift+Enter in the Studio terminals sent the message** instead of breaking the line (only Alt+Enter worked). Now Shift+Enter sends the newline that Claude Code and agy understand.

## [0.12.0] - 2026-11-21

The orchestrator can run with another LLM (GLM, DeepSeek, Qwen, MiniMax, OpenCode Go) and takes one of them on its own when the Claude quota runs out.

### Added
- **Orchestrator LLM profiles**, read from claude-kit (`~/.claude-kit/profiles.json` and `secrets.env`), the same ones as the `ccd`, `glm`, `cqwen` shortcuts. The stopped orchestrator card shows "Start" and "with GLM", "with DeepSeek", "with Claude"…; switching keeps the same conversation (or starts another, if checked).
- **■ button on the orchestrator card** to stop it (a second click confirms).
- **Fallback orchestrator** (Team panel): with the Claude quota exhausted, the Studio restarts the orchestrator on the chosen profile, in the same conversation, tells it to continue and notifies. At most one switch every 30 min.
- The card shows the profile in use ("Claude Code · GLM").

### Fixed
- The orchestrator inherited the `ANTHROPIC_*` variables from the terminal that opened the Studio (it could run on another provider without you knowing). Now the environment is cleaned on every start.
- Going back to the original Claude in a conversation that ran on another profile gave "issue with the selected model": Claude Code reuses the model saved in the session. The original Claude now opens with an explicit `--model`.

## [0.11.3] - 2026-11-20

### Fixed
- **The sidebar "Sessions" list showed agents that had already finished.** Now it follows the stage: the orchestrator, the Hub and the agents that are working or need attention remain. Finished ones are one click away, in the "N finished · show" item (or in the "Show finished" button).

## [0.11.2] - 2026-11-20

### Fixed
- **Ctrl+V in the Studio terminals did not paste.** xterm sent `^V` to the program instead of letting the browser paste; so the pasted image did not upload and dictated text (Wispr Flow, which pastes with Ctrl+V) did not come in. Now Ctrl+V (and Ctrl+Shift+V) really pastes: text goes to the terminal, an image becomes a file in the project.
- **Ctrl+C with selected text copies** (without a selection it still interrupts).
- **Selection fell on the line above with zoom other than 100%.** xterm measured the mouse without counting the stage scale; the Studio now corrects the coordinates beforehand.

## [0.11.1] - 2026-11-20

### Fixed
- **`adopt --ignorar-local` left pending files in `git status`** (`.agy-sdlc/team.json`, `intent/TEMPLATE.md`, `docs/*.md`). Now `.agy-sdlc/` and `intent/TEMPLATE.md` go to `.git/info/exclude`, and the `docs/*.md` are not created: `info/exclude` applies to all worktrees, and ignoring them would take the documentation out of the demand's commit. The document agent creates and commits the docs, on the demand's branch (its prompt now says to create the file when missing).

## [0.11.0] - 2026-11-20

OpenCode covers the whole team, and takes over when the quota of the role's engine runs out.

### Added
- **Fallback engine.** `team.json` → `motores.reserva` (or the Team panel). If the role engine's API fails even after retries (exhausted quota, 429, 5xx), the same task runs again on the fallback, in a new session, and the orchestrator receives an alert. The original engine stays out for 30 min: the next sessions already open on the fallback.
- **Whole team on OpenCode, truly validated:** devs in parallel (each in its own worktree), reviewer, tester with browser (Playwright MCP) and document. In a test project the demand went through build, review, e2e 3/3 and documentation in about 3 min.
- **Tester browser pinned to the app under test.** The role's Playwright MCP opens with `--allowed-origins` (the `run` origin, on 127.0.0.1 and localhost). Applies to any engine; in OpenCode the MCP's permission request arrives without the URL, so the lock lives in the MCP itself.
- `doctor` requires OpenCode also when it is the fallback engine.

## [0.10.0] - 2026-11-20

The OpenCode session appears on the card with its real TUI.

### Added
- **Real OpenCode TUI on the card.** The hub starts `opencode acp` with a local server (127.0.0.1, own port and random password) and the card opens `opencode attach` on the same session. You see OpenCode working as in the terminal, and the hub still decides the permissions. The password stays in a file in the run folder that the browser never receives; without it the server answers 401.
- **Reopen the OpenCode conversation.** After the session ends, the card goes back to the events with the "Open TUI" button, which reopens the conversation with `opencode --session`, already with the team configuration.

### Fixed
- **OpenCode agents inherited the user's personal instructions** (`~/.claude/CLAUDE.md` and external skills): the reviewer even answered in the personal style. Now the team's OpenCode opens without them; the project's `AGENTS.md` still applies.
- The saved screen of an OpenCode session reappeared scrambled after the end (full-screen TUI); the card goes back to the events.
- The lock on agy's `trustedWorkspaces` gave up without marking the folder when it read the file halfway; now it retries for up to 30 s.
- Studio tests occasionally picked ports reserved by Windows (EACCES).

## [0.9.0] - 2026-11-20

The team can mix engines: each role chooses agy (Gemini) or OpenCode, and the model.

### Added
- **OpenCode as a team engine.** The hub opens `opencode acp` over the same protocol as agy: same events on the card, alerts, resume and model choice. Command, edit and network go through the hub policy; OpenCode itself denies folders outside the project. The role persona goes at the start of the task.
- **Engine and model per role** in `team.json` (`motores`, `modelos.agy`, `modelos.opencode`). The OpenCode default is `opencode-go/glm-5.3-flash`. The old `modelos` format remains valid, as agy models.
- **"Team" panel in the Studio.** Button in the top bar: engine and model of each role, with the lists taken from `agy models` and `opencode models`. Saves to `team.json` and applies from the next session onward.
- **OpenCode logo** on the cards, in the session list and in notifications.
- **`doctor`** checks OpenCode (required only when some role uses it) and whether the chosen models are available.

### Fixed
- The hub policy did not recognize the `filePath` field (used by OpenCode) as a file path.

## [0.8.0] - 2026-11-20

The stage shows only what matters now, and what the orchestrator is doing.

### Added
- **Finished sessions leave the stage.** The orchestrator, the Hub and the agents that are working or need attention (error, block, rejection) remain. Those that finished well stay in the sidebar "Sessions" list and in the inspector. The "Show finished" button brings them all back.
- **Paste or drag an image into the terminals.** The browser only passes text to the terminal, so an image pasted (Ctrl+V) or dragged onto a card is saved in `.agy-sdlc/imagens/` and the path goes to the prompt; Claude Code and agy read the image through it. Accepts PNG, JPEG, GIF and WebP up to 15 MB.
- **What the orchestrator is running.** The Studio reads the last action in its conversation (tool and description, for example "Bash: Wait for the sweep") and shows it on the card and in the top bar, also when it works outside a demand.

### Fixed
- **The forgotten-process cleanup did not terminate anything in two cases.**
  - Any process on the machine with a control character in its command line made the PowerShell 5.1 list become invalid JSON. Now those characters are replaced before reading the list.
  - The 0.7.2 rule skipped everything that descends from Claude Code, including the agents in ACP mode and the e2e app, which the hub opens from the orchestrator. Now only what reaches Claude without going through the hub or agy is left out (the orchestrator's own tools).
- Working orchestrator showed as "monitoring": Claude Code only redraws what changes, and the "esc to interrupt" text almost never appeared in the stretch read. Now it counts as busy when the terminal wrote something in the last 4 s (the spinner updates constantly while it works).

## [0.7.4] - 2026-11-20

The Studio shows what is actually happening.

### Fixed
- The orchestrator card showed "delivered" while it was working. Now the status comes from its terminal: "working" when Claude is processing, "monitoring" when it is open and quiet, "stopped" when the terminal is closed. Also applies to the agents: a processing terminal is "working".
- An approved demand with the merge still pending (away mode) appeared as "finished". Now it counts as alive, at the "delivery" step: the top badge shows "approved · delivering (merge)" and the "Live" indicator leads to it.
- The demand list and the graph report whether the demand has already been delivered.

## [0.7.3] - 2026-11-20

Studio follow-up: what is running is always visible.

### Added
- **Follow the live demand.** If the screen shows a stopped demand and another is running, the Studio switches on its own and notifies. A manual choice in the list holds for 15 min.
- **"Live: <demand> · <stage>" indicator** in the top bar, when the running demand is not the one on screen. Clicking it leads there.

### Fixed
- **Restarting the Studio no longer changes the link.** The previous token is reused, and the open tab reconnects on its own instead of staying on "reconnecting…". `agy-hub estudio --novo-token` changes the link when needed.
- **False `sandbox` alerts.** Now they only fire when a command fails with access denied, not when the agent mentions the word in text.

## [0.7.2] - 2026-11-20

### Fixed
- The forgotten-process cleanup now also covers the integration worktree, where review, e2e and document run. It runs before each of those stages, and e2e cleans again after bringing the app down, because the children of `next dev` survive the shell. In Prumo, the reviewer hit "access denied" because of a leftover from the previous stage.
- Orchestrator processes (descendants of Claude Code) are never terminated: it also checks the work in the integration.

## [0.7.1] - 2026-11-20

Fixes from the Prumo resume.

### Fixed
- **"Access denied" (EPERM) in the worktrees.** The cause was a process the agent started in the background and did not terminate (`npm run smoke` with `next start` alive inside the worktree), holding files open. It was not the agy sandbox. Now the hub terminates the processes running from inside the worktree at the end of each session (TUI and ACP), before each dev starts and on `parar`. It is recorded as a `limpeza` event.
- **Stage that did not close with the agy status line.** The worker did not recognize the end of the turn: the links (OSC 8) and the status line took up the stretch of screen it read. Now it clears the screen and decides from the agent's conversation (turn ended) and from the absence of ongoing work on screen.
- **Alert pasted without Enter.** The text stayed in the orchestrator's typing box. Now the Studio checks that the message went out and repeats Enter when needed.
- The lock on the trusted folders list waits longer (up to ~10 s) with the machine under load.

## [0.7.0] - 2026-11-20

`/agy-sdlc:adopt` configures new and in-progress projects on its own.

### Added
- Project detection (`plugin/hub/lib/detectar.mjs`), with the evidence for each choice:
  - `pr_base`: integration branch with an open worktree > `dev`/`develop`/`staging` > the remote's default branch, with a warning if it falls on `main`/`master`;
  - `verify`: the project's `typecheck` + `test` scripts (otherwise `build`; pytest, cargo and go too);
  - e2e `run`: Next (health at `/login` if it exists), Vite, `dev` script or static HTML;
  - `wt_dir`: worktrees outside the repo when `tsconfig`, vitest/jest or eslint sweep everything;
  - `preparar`: really installs the dependencies from the lockfile, runs the project's database script (`db:prepare` etc.) or Prisma, and copies the `.env` from the base worktree.
- `agy-hub adopt --simular`: shows the proposal without writing anything.
- `agy-hub adopt --ignorar-local`: ignores the plugin files through `.git/info/exclude`, without changing any versioned project file.
- `/agy-sdlc:adopt` simulates, shows the proposal and only asks for the base branch.

### Validated
- Simulation on Prumo (read-only) reproduced the hand-made `team.json`: base `integ/paridade`, worktrees outside the repo, verify, e2e on `/login`, `npm ci` + `npm run db:prepare` and the integration `.env`.

### Fixed
- Reading `tsconfig.json` with comments no longer confuses `"**/*.ts"` with the start of a comment.

## [0.6.0] - 2026-11-19

The orchestrator now knows, immediately, everything that happens with the team, and can act in the middle of a stage. Includes the fixes seen in the first real build on Prumo.

### Added
- **Team alerts:** every event that calls for a decision becomes an alert, written to `.agy-sdlc/alertas.jsonl` and delivered immediately in the Orchestrator card terminal. Alerts that arrive together become a single message; if it is stopped, the alert wakes it, and in away mode the Studio opens the orchestrator if it is closed. It also appears as an on-screen notification. Codes:
  - `bloqueado`, `sandbox` (EPERM/access denied), `pergunta` (stalled TUI), `permissao` (repeated denials), `travado`, `sem_resultado`;
  - `caiu_teto`, `api`, `nao_abriu`, `preparo`, `tempo`;
  - informational: `caiu`, `modo_acp`.
  
  The map with the action for each code is in CONTRATO.md.
- `agy-hub controle <slug> <agente> tela|mensagem|cutucar|relancar`: act on an agent in the middle of a stage.
- `agy-hub parar <slug> --motivo`: ends the stage in progress (hub and agents) and leaves the demand ready for `retomar`.
- `agy-hub alertas [slug]`: alert history.
- Orchestrator persona and `/agy-sdlc:run`: handle alerts immediately, without waiting for the stage to end.

### Fixed
- Dev fell into ACP mode (no screen) when the Studio was slow to respond with several devs opening together. Now the hub waits up to 5 s and tries 3 times before concluding the Studio is down.
- Devs opening in parallel erased each other's trusted folder in agy's `settings.json`, and the session stopped at "Do you trust the contents of this project?". Now the write is serialized by a lock and checked afterward.
- Documented: `preparar.links` does not work for `node_modules` (the agy sandbox and Turbopack refuse the link); install in `cmd`.
- The "Open TUI" button appeared with the session still running and opened a second agy in the same conversation. Now it only appears after the session ends, and marks the folder as trusted before opening.

### Added
- README: "Quick usage guide", with the steps per machine, per project (new or in progress), day to day and for updating.

## [0.5.0] - 2026-11-19

Projects already in progress (first case: Prumo).

### Added
- `team.json` → `wt_dir`: team worktrees outside the repo, for projects that sweep everything (`tsc` with `**/*.ts`, `vitest`, `eslint`). The orchestrator guard also blocks edits in that folder, and the Studio opens terminals in it.
- `team.json` → `preparar`: each new worktree is prepared once before the agent starts. It makes links (junction/symlink) to folders such as `node_modules`, copies files such as `.env` and runs a command (database, seed). A preparation failure becomes an infrastructure error, not a dev gap.
- `agy-hub limpar <slug>`: removes the worktrees of a delivered demand, first undoing the preparation links, so as not to delete the target (for example the project's integration `node_modules`).
- README: "Projects already in progress" section.

### Validated
- Path with a space ("Meus Projetos"), worktrees outside the repo, preparation and delivery to the integration branch: automated test.
- On the real Prumo: preparation in 13 s (integration `node_modules` link, `.env`, `db push` and seed) and verify with 837 tests passing, without dirtying git.

## [0.4.0] - 2026-11-19

### Added
- Away mode (`/agy-sdlc:ausente`, `/agy-sdlc:presente` and the "Away mode" button in the Studio): the orchestrator continues on its own; a stop hook returns the next action and another denies questions (decisions go to `docs/decisions.md`). It stops after 8 stops without progress. Turning it on and off through the button asks for confirmation.
- `agy-hub entregar <slug>`: merge of the demand into the base after the gates (approved stages, review after the last build). GitHub: PR and merge; no remote: local merge. Never on main/master without clearance.
- Orchestrator session with a fixed id per project: after a crash, the card resumes the same conversation and, in away mode, continues on its own.
- Zoom (buttons, Ctrl + wheel, fit), drag the background to move the environment and pin cards (they do not move even with Rearrange).
- Model and effort per role in agy sessions (`--model`/`--effort`; `team.json` → `modelos`, `esforco`).
- Status line in agy sessions (context, model · effort, quota, mode), installed by `doctor --fix`.

### Fixed
- Stage lock from before the PC was restarted no longer blocks (pid reused by Windows).
- The working Hub card turned into a gradient block.

### Validated with real agy
- Demand driven in away mode: e2e rejected (6/7), the team fixed it on its own, forced crash in the middle of e2e, resume through the named session and automatic merge into `dev` (e2e 7/7).

## [0.3.0] - 2026-11-19

### Added
- Help per role: `?` icon in each card's bar explains what the orchestrator, the devs, the reviewer, the tester, the document agent and the Hub do (en/pt/es).
- "Project" and "Demand" labels in the top bar.
- `npm run notas X.Y.Z` extracts the release notes from the CHANGELOG; release step in the README.

### Changed
- Footer pipeline as a trail of steps: ✓ on completed ones, a pulsing dot on the current one, a line that turns green as it advances.
- Demand list without a button look; legend at the foot of the sidebar; sidebar collapse buttons with only the icon.

## [0.2.0] - 2026-11-19

### Added
- Studio (ClaudeGravity) in English, Portuguese and Spanish, with a selector in the top bar. English is the default; the choice is saved in the browser.
- Session avatars (DiceBear "gaze", CC0), generated locally, with random movement per session and a rhythm that follows the state (working, normal, delivered).
- Collapsed sidebar shows only the avatars, clickable.
- `npm run versao X.Y.Z` bumps the version in all packages; a test fails if the versions diverge.

### Fixed
- Clean install through the marketplace: the Studio installs its own dependencies in the first session, and the hook instructs Claude to deliver the link.
- `init` broke when the SPEC was already committed on the base (difference only in line endings, CRLF × LF).
- Each dev's verify in an isolated worktree no longer fails the build; the integration verify decides.

### Changed
- Sober look: no gradients, glows or animated borders; brand colors only where they inform.
- Flow and pipeline bars without a frame.

### Validated with real agy
- Review cycle: the reviewer rejected a planted error (counter plural), only the owning dev redid it and the second review approved.

## [0.1.0] - 2026-11-19

First version: hub with ACP and TUI, pipeline build → review → e2e → document → approve, agy personas, Claude plugin (autonomous orchestrator) and the Studio with real terminals per session.

