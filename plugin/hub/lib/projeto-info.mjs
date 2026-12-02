// Informações de um projeto para o portal (repositório, branch, último commit) e a remoção segura de um projeto.
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { homeAgy, nomeDoProjeto, removerProjeto } from './projetos.mjs';
import { pastaPerfil, parar as pararNavegador } from './navegador.mjs';
import { raizProjetos } from './novo-projeto.mjs';
import { gravarJson, lerJson } from './util.mjs';

const git = (cwd, args) => new Promise((ok) => execFile('git', args, { cwd, encoding: 'utf8', timeout: 8000, windowsHide: true }, (e, out) => ok(e ? '' : String(out).trim())));

/** "dono/repo" a partir do remote (https, git@github.com: ou o alias github-agy-<nome>:). */
export function githubDoRemote(url) {
  const m = /(?:github\.com[:/]|^git@github-agy-[a-z0-9-]+:|^github-agy-[a-z0-9-]+:)([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/.exec(String(url || '').trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

const cacheInfo = new Map(); // repo → { em, info }: o portal pede a cada 5 s; git só a cada 20 s
export async function infoGit(repo) {
  const c = cacheInfo.get(repo);
  if (c && Date.now() - c.em < 20000) return c.info;
  const [remote, branch, ultimo] = await Promise.all([
    git(repo, ['remote', 'get-url', 'origin']),
    git(repo, ['branch', '--show-current']),
    git(repo, ['log', '-1', '--format=%h%x09%s%x09%cI']),
  ]);
  const [hash, msg, quando] = ultimo.split('\t');
  const gh = githubDoRemote(remote);
  const team = lerJson(join(repo, '.agy-sdlc', 'team.json'), {}) || {};
  const info = {
    remote: remote || null, github: gh, link: gh ? `https://github.com/${gh}` : null,
    branch: branch || null, base: team.pr_base || null,
    ultimo: hash ? { hash, msg, quando } : null,
  };
  cacheInfo.set(repo, { em: Date.now(), info });
  return info;
}

/** O portal só apaga o que está dentro da pasta de projetos (nunca um repo registrado de fora, como o do PC). */
export function podeApagar(repo) {
  const r = relative(resolve(raizProjetos()), resolve(repo));
  return !!r && !r.startsWith('..') && !r.includes(sep) && !/^[A-Za-z]:/.test(r);
}

/** O que se perde ao apagar: alterações não commitadas e commits que não estão no GitHub. */
export async function previaApagar(repo) {
  const [status, naoEnviados, wts] = await Promise.all([
    git(repo, ['status', '--porcelain']),
    git(repo, ['log', '--branches', '--not', '--remotes', '--oneline']),
    git(repo, ['worktree', 'list', '--porcelain']),
  ]);
  const worktrees = wts.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)).filter((p) => resolve(p) !== resolve(repo));
  const info = await infoGit(repo);
  return {
    pasta: repo, podeApagar: podeApagar(repo),
    alterados: status ? status.split('\n').length : 0,
    commitsNaoEnviados: naoEnviados ? naoEnviados.split('\n').length : 0,
    worktrees: worktrees.length,
    // Perfil do navegador do projeto (VPS): leva os logins salvos e é apagado junto.
    navegador: existsSync(pastaPerfil(nomeDoProjeto(repo))),
    deployKeys: info.github ? `https://github.com/${info.github}/settings/keys` : null,
  };
}

/** Tira a chave do projeto (~/.ssh/agy_<nome>) e o bloco Host github-agy-<nome> do ~/.ssh/config. */
export function removerChave(nome) {
  const dir = process.env.AGY_SDLC_SSH_DIR || join(homedir(), '.ssh');
  for (const f of [`agy_${nome}`, `agy_${nome}.pub`]) rmSync(join(dir, f), { force: true });
  const cfg = join(dir, 'config');
  if (!existsSync(cfg)) return;
  const linhas = readFileSync(cfg, 'utf8').split('\n');
  const out = [];
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i] === `# agy-sdlc: projeto ${nome}`) continue;
    if (linhas[i] === `Host github-agy-${nome}`) { while (i + 1 < linhas.length && /^\s+\S/.test(linhas[i + 1])) i++; continue; }
    out.push(linhas[i]);
  }
  writeFileSync(cfg, out.join('\n').replace(/\n{3,}/g, '\n\n'), { mode: 0o600 });
}

/** Apaga o projeto da máquina: worktrees, pasta, chave SSH, registro e pendência. O repositório no GitHub fica. */
export async function apagarProjeto(nome, repo) {
  if (!podeApagar(repo)) throw new Error(`por segurança, o portal só apaga projetos dentro de ${raizProjetos()}`);
  const wts = (await git(repo, ['worktree', 'list', '--porcelain'])).split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)).filter((p) => resolve(p) !== resolve(repo));
  // O nome do perfil vem do team.json do projeto: calcula antes de apagar a pasta. Desliga o Chrome antes.
  const perfil = pastaPerfil(nomeDoProjeto(repo));
  await pararNavegador(repo);
  for (const w of wts) rmSync(w, { recursive: true, force: true, maxRetries: 3 });
  rmSync(repo, { recursive: true, force: true, maxRetries: 3 });
  if (process.platform === 'win32' && existsSync(repo)) spawnSync('cmd', ['/c', 'rmdir', '/s', '/q', repo], { windowsHide: true });
  if (existsSync(repo)) throw new Error(`não consegui apagar ${repo} (arquivo em uso?)`);
  removerChave(nome);
  for (const p of [perfil, `${perfil}.run`]) rmSync(p, { recursive: true, force: true, maxRetries: 3 });
  removerProjeto(nome);
  const arq = join(homeAgy(), 'novos.json');
  const p = lerJson(arq, {}) || {};
  if (p[nome]) { delete p[nome]; gravarJson(arq, p); }
  cacheInfo.delete(repo);
  return { ok: true, apagado: repo, worktrees: wts.length };
}
