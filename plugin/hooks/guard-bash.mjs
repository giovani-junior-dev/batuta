// PreToolUse (Bash/PowerShell): o orquestrador não roda os comandos do dono no hub (regras em dono.mjs).
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { lerEntrada, raizAdotada } from './comum.mjs';
import { raizWorktrees } from '../hub/lib/worktrees.mjs';
import { comandoDoDono } from './dono.mjs';
import { comandoDeScript, vale } from './script-dono.mjs';

const ent = lerEntrada();
const raiz = raizAdotada(ent.cwd);
const cmd = ent.tool_input?.command;
if (!raiz || typeof cmd !== 'string') process.exit(0);
// Os worktrees do time (.agy-sdlc/wt ou team.wt_dir, como escrito, relativo e absoluto) são da skill aprovar.
let wtDir = null;
try { wtDir = JSON.parse(readFileSync(join(raiz, '.agy-sdlc', 'team.json'), 'utf8').replace(/^\uFEFF/, '')).wt_dir || null; } catch { wtDir = null; }
const abs = raizWorktrees(raiz);
// O cwd do hook, relativo à raiz: um `..` dentro do worktree vale a partir dele.
const cwdRel = ent.cwd ? relative(raiz, ent.cwd) : '';
const motivo = comandoDoDono(cmd, { pastasWt: [wtDir, abs, relative(raiz, abs)].filter((p) => typeof p === 'string' && p && !p.startsWith('..')), cwdRel: cwdRel.startsWith('..') ? '' : cwdRel });
// Script em arquivo (node x.mjs, python x.py, pwsh x.ps1) que mexe na marca ou nas libs do hub: só na sessão do orquestrador.
const motivoScript = motivo ? null : (vale(raiz) ? comandoDeScript(cmd, ent.cwd || raiz) : null);
const negar = motivo || motivoScript;
if (negar) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[agy-sdlc] ${negar}` } }));
process.exit(0);
