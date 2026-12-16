// Commit da configuração do time (.agy-sdlc/team.json), do dono. O orquestrador preenche verify, run e qualidade.cmd, mas
// só o dono commita `.agy-sdlc/`; sem esse commit a entrega é barrada (config_base). Aqui o dono revê o diff e o hub
// commita só esse arquivo, na branch atual (nunca main/master). Usado por `team --commitar` e pela caixa do Estúdio.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, branchAtual, head } from './git.mjs';
import { chavesDoDonoMudadas } from '../../hooks/dono.mjs';

export const ARQ_TEAM = '.agy-sdlc/team.json';
const PROTEGIDAS = ['main', 'master'];
const MAX_DIFF = 20000;

const lerArquivo = (repo) => { try { return readFileSync(join(repo, ARQ_TEAM), 'utf8'); } catch { return null; } };

/** Confere o formato do CONTRATO que dá para conferir sem o resto do hub: objeto, e os blocos conhecidos com o tipo certo. */
export function validarTeam(texto) {
  let t;
  try { t = JSON.parse(String(texto ?? '').replace(/^﻿/, '')); } catch (e) { return { ok: false, erros: [`JSON inválido: ${e.message}`] }; }
  if (!t || typeof t !== 'object' || Array.isArray(t)) return { ok: false, erros: ['o team.json deve ser um objeto'] };
  const erros = [];
  for (const k of ['verify', 'run', 'qualidade', 'e2e']) if (t[k] !== undefined && (!t[k] || typeof t[k] !== 'object' || Array.isArray(t[k]))) erros.push(`"${k}" deve ser um objeto`);
  for (const [k, c] of [['verify', t.verify?.cmd], ['run', t.run?.cmd], ['qualidade', t.qualidade?.cmd]]) if (c !== undefined && typeof c !== 'string') erros.push(`"${k}.cmd" deve ser texto`);
  if (t.pr_base !== undefined && (typeof t.pr_base !== 'string' || !t.pr_base.trim())) erros.push('"pr_base" deve ser o nome de uma branch');
  if (t.protegidos !== undefined && !Array.isArray(t.protegidos)) erros.push('"protegidos" deve ser uma lista');
  return erros.length ? { ok: false, erros } : { ok: true, erros: [] };
}

/**
 * O team.json tem mudança por commitar? Devolve { pendente, novo, diff, chavesDono, valido, erros, branch }.
 * Sem git, sem arquivo ou ignorado pelo projeto (adopt --ignorar-local): pendente false.
 */
export function revisarTeam(repo) {
  const base = { pendente: false, novo: false, diff: '', chavesDono: [], valido: true, erros: [], branch: null };
  const texto = lerArquivo(repo);
  if (texto === null) return base;
  let st;
  try { st = git(repo, ['status', '--porcelain', '--', ARQ_TEAM], { permitirFalha: true }); } catch { st = null; }
  if (!st) return { ...base, branch: safeBranch(repo) };
  const novo = st.startsWith('??') || st.startsWith('A ');
  const antes = novo ? '{}' : (git(repo, ['show', `HEAD:${ARQ_TEAM}`], { permitirFalha: true }) ?? '{}');
  let diff = novo ? texto.split('\n').map((l) => `+${l}`).join('\n') : (git(repo, ['diff', 'HEAD', '--', ARQ_TEAM], { permitirFalha: true }) ?? '');
  if (diff.length > MAX_DIFF) diff = `${diff.slice(0, MAX_DIFF)}\n... (cortado)`;
  const v = validarTeam(texto);
  return { pendente: true, novo, diff, chavesDono: v.ok ? chavesDoDonoMudadas(antes, texto) : [], valido: v.ok, erros: v.erros, branch: safeBranch(repo) };
}
const safeBranch = (repo) => { try { return branchAtual(repo) || null; } catch { return null; } };

/** Commita só o team.json na branch atual. Recusa main/master, JSON inválido e o que não tem mudança. */
export function commitarTeam(repo, { mensagem } = {}) {
  const r = revisarTeam(repo);
  if (!existsSync(join(repo, ARQ_TEAM))) throw Object.assign(new Error('não há .agy-sdlc/team.json neste projeto'), { codigo: 'sem_team' });
  if (!r.valido) throw Object.assign(new Error(`team.json inválido, não commito: ${r.erros.join('; ')}`), { codigo: 'invalido' });
  if (!r.pendente) throw Object.assign(new Error('o team.json não tem mudança por commitar'), { codigo: 'sem_mudanca' });
  if (!r.branch) throw Object.assign(new Error('sem branch atual (HEAD solto): entre numa branch de trabalho'), { codigo: 'sem_branch' });
  if (PROTEGIDAS.includes(r.branch)) throw Object.assign(new Error(`você está em "${r.branch}": crie uma branch (git switch -c chore/config-time) e rode de novo; o hub nunca commita direto em main/master`), { codigo: 'main' });
  const msg = String(mensagem || '').trim().slice(0, 200) || 'chore: configuração do time (team.json)';
  git(repo, ['add', '--', ARQ_TEAM]);
  git(repo, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'commit', '-q', '-m', msg, '--', ARQ_TEAM]);
  return { ok: true, hash: head(repo), branch: r.branch, arquivo: ARQ_TEAM, chavesDono: r.chavesDono };
}
