// Projetos que o dono confirmou NESTA máquina. Um repositório clonado pode trazer .agy-sdlc/ inteiro
// (team.json com comandos, ausente.json, estudio-servidor.json), e o Claude Code não pede confiança por causa
// dessa pasta: só pede quando vê a própria configuração dele (.claude/). Então o plugin decide sozinho:
// nada sobe nem age por conta própria num projeto até o dono dizer que é dele.
//
// Confirma: /agy-sdlc:adopt, /agy-sdlc:estudio (ou agy-hub estudio), o portal ao criar o projeto e `agy-hub confiar`.
// Projetos que já estavam no registro do portal (projetos.json) ou em $AGY_SDLC_PROJETOS contam como confirmados,
// para quem já usava o plugin não perder nada ao atualizar.
// Onde: $AGY_SDLC_HOME/confiados.json (padrão ~/.agy-sdlc), fora de qualquer repositório.
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { gravarJson, lerJson } from './util.mjs';
import { homeAgy, listarProjetos } from './projetos.mjs';

const arq = () => join(homeAgy(), 'confiados.json');
const chave = (repo) => {
  const c = resolve(repo).replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? c.toLowerCase() : c;
};

/** Marca o projeto como confirmado pelo dono nesta máquina. */
export function confiar(repo, como = 'manual') {
  const lista = lerJson(arq(), {}) || {};
  const k = chave(repo);
  if (!lista[k]) { lista[k] = { pasta: resolve(repo), desde: new Date().toISOString(), como }; gravarJson(arq(), lista, { privado: true }); }
  return true;
}

/** O dono já confirmou este projeto nesta máquina? */
export function confiado(repo) {
  const k = chave(repo);
  if ((lerJson(arq(), {}) || {})[k]) return true;
  try { return Object.values(listarProjetos()).some((r) => chave(r) === k); } catch { return false; }
}

/**
 * O arquivo está versionado no git? Estado local (token do Estúdio, modo ausente) nunca deveria estar;
 * se está, veio de outra máquina pelo repositório e não vale aqui.
 */
export function versionado(repo, rel) {
  try { execFileSync('git', ['ls-files', '--error-unmatch', '--', rel], { windowsHide: true, cwd: repo, stdio: 'ignore', timeout: 5000 }); return true; } catch { return false; }
}
