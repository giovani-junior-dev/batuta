// "Novo projeto" do portal: cria a pasta do projeto (clone do GitHub ou repo vazio), adota o agy-sdlc,
// commita a adoção na branch de trabalho e deixa pronto para o Estúdio subir.
// GitHub sem token na máquina: o portal gera uma chave SSH só deste projeto e o dono cola a parte pública em
// "Deploy keys" do repositório (com "Allow write access"). A chave só abre aquele repo.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homeAgy, listarProjetos, NOME_PROJETO } from './projetos.mjs';
import { gravarJson, lerJson } from './util.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'agy-hub.mjs');
// Chave publicada pelo GitHub (docs.github.com, "GitHub's SSH key fingerprints"): grava se o known_hosts não tiver.
const GITHUB_HOST = 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl';
const RESERVADOS = new Set(['api', 'portal', 'favicon.ico', 'marcas', 'vendor']);

export const raizProjetos = () => String(process.env.AGY_SDLC_PROJETOS || '').split(',').map((s) => s.trim()).find(Boolean) || join(homedir(), 'projetos');
const arqPendentes = () => join(homeAgy(), 'novos.json');
const sshDir = () => process.env.AGY_SDLC_SSH_DIR || join(homedir(), '.ssh');
const alias = (nome) => `github-agy-${nome}`;

function rodar(cmd, args, opcoes = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 300000, ...opcoes });
  return { ok: r.status === 0, saida: `${r.stdout || ''}${r.stderr || ''}`.trim(), erro: r.error?.message };
}
// BatchMode: sem chave aceita, falha na hora em vez de pedir senha. Pasta SSH alternativa (testes): usa o config dela.
const sshCmd = () => (process.env.AGY_SDLC_SSH_DIR
  ? `ssh -F "${join(sshDir(), 'config').replace(/\\/g, '/')}" -o UserKnownHostsFile="${join(sshDir(), 'known_hosts').replace(/\\/g, '/')}" -o BatchMode=yes`
  : 'ssh -o BatchMode=yes');
const git = (cwd, ...args) => rodar('git', args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || sshCmd() } });

/** "dono/repo" a partir de dono/repo, https://github.com/dono/repo(.git) ou git@github.com:dono/repo.git. */
export function normalizarGithub(txt) {
  const s = String(txt || '').trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const m = /^(?:https?:\/\/github\.com\/|git@github\.com:|github\.com\/)?([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/.exec(s);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Valida o nome do projeto novo: formato, nome reservado, já existe no portal ou na pasta. */
export function validarNome(nome) {
  if (!NOME_PROJETO.test(nome || '')) return 'nome inválido: use minúsculas, números e hífen (até 41)';
  if (RESERVADOS.has(nome)) return `"${nome}" é reservado`;
  if (listarProjetos()[nome]) return `já existe um projeto "${nome}"`;
  if (existsSync(join(raizProjetos(), nome))) return `a pasta ${join(raizProjetos(), nome)} já existe`;
  return null;
}

/** Gera (ou reaproveita) a chave do projeto e o Host do ~/.ssh/config. Devolve a chave pública e o link do GitHub. */
export function prepararChave(nome, github) {
  const dir = sshDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const chave = join(dir, `agy_${nome}`);
  if (!existsSync(chave)) {
    const r = rodar('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', `agy-sdlc ${nome}`, '-f', chave]);
    if (!r.ok) throw new Error(`ssh-keygen falhou: ${r.erro || r.saida}`);
  }
  const cfg = join(dir, 'config');
  const atual = existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
  if (!new RegExp(`^Host ${alias(nome)}$`, 'm').test(atual)) {
    appendFileSync(cfg, `${atual && !atual.endsWith('\n') ? '\n' : ''}\n# agy-sdlc: projeto ${nome}\nHost ${alias(nome)}\n  HostName github.com\n  User git\n  IdentityFile ${chave.replace(/\\/g, '/')}\n  IdentitiesOnly yes\n`, { mode: 0o600 });
  }
  const kh = join(dir, 'known_hosts');
  const temGithub = existsSync(kh) && /(^|[\s,])github\.com[\s,]/m.test(readFileSync(kh, 'utf8'));
  if (!temGithub && !rodar('ssh-keygen', ['-F', 'github.com', '-f', kh]).ok) appendFileSync(kh, `${GITHUB_HOST}\n`, { mode: 0o600 });
  const pendentes = lerJson(arqPendentes(), {}) || {};
  pendentes[nome] = { github, desde: new Date().toISOString() };
  gravarJson(arqPendentes(), pendentes);
  return { pub: readFileSync(`${chave}.pub`, 'utf8').trim(), link: `https://github.com/${github}/settings/keys/new`, chave: `${chave}.pub` };
}

export const pendentes = () => lerJson(arqPendentes(), {}) || {};
function tirarPendente(nome) {
  const p = pendentes(); delete p[nome]; gravarJson(arqPendentes(), p);
}

/** Adota, cria a branch de trabalho e commita a adoção. `base`: branch onde as demandas entram (PR). */
function adotarECommitar(dest, base) {
  const a = rodar(process.execPath, [HUB, 'adopt', '--repo', dest, '--base', base], { cwd: dest });
  let j = null;
  try { j = JSON.parse(a.saida.split('\n').pop()); } catch { /* sem json */ }
  if (!j?.ok) throw new Error(`adopt falhou: ${(j?.erro || a.saida).slice(-400)}`);
  const caminhos = [...(j.criados || []), '.gitignore'].filter((p) => existsSync(join(dest, p)));
  if (caminhos.length) {
    git(dest, 'add', '--', ...caminhos);
    const c = git(dest, 'commit', '-q', '-m', 'chore: adota o agy-sdlc');
    if (!c.ok && !/nothing to commit/.test(c.saida)) throw new Error(`commit da adoção falhou: ${c.saida.slice(-300)}`);
  }
  return j;
}

/** Projeto vazio: git init, README, branch dev e adoção. */
export function criarVazio(nome) {
  const erro = validarNome(nome);
  if (erro) throw new Error(erro);
  const dest = join(raizProjetos(), nome);
  mkdirSync(dest, { recursive: true });
  const i = git(dest, 'init', '-q', '-b', 'main');
  if (!i.ok) throw new Error(`git init falhou: ${i.saida}`);
  writeFileSync(join(dest, 'README.md'), `# ${nome}\n`);
  git(dest, 'add', 'README.md');
  const c = git(dest, 'commit', '-q', '-m', 'chore: início do projeto');
  if (!c.ok) throw new Error(`primeiro commit falhou (git config user.name/user.email?): ${c.saida.slice(-300)}`);
  git(dest, 'checkout', '-q', '-b', 'dev');
  adotarECommitar(dest, 'dev');
  return { repo: dest, base: 'dev' };
}

/** Clona pelo alias da chave do projeto. Base: dev ou develop do remoto, se houver; senão cria dev. */
export function clonarGithub(nome, github) {
  const erro = validarNome(nome);
  if (erro) throw new Error(erro);
  const url = `git@${alias(nome)}:${github}.git`;
  const ls = git(raizProjetos(), 'ls-remote', '--heads', url);
  if (!ls.ok) {
    if (/Permission denied|publickey|not found|Repository not found/i.test(ls.saida)) throw new Error('o GitHub ainda não aceitou a chave: confira se ela está em Deploy keys do repositório certo');
    throw new Error(`não consegui acessar ${github}: ${ls.saida.slice(-300)}`);
  }
  mkdirSync(raizProjetos(), { recursive: true });
  const dest = join(raizProjetos(), nome);
  const cl = git(raizProjetos(), 'clone', '-q', url, dest);
  if (!cl.ok) throw new Error(`clone falhou: ${cl.saida.slice(-300)}`);
  const remotas = ls.saida.split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean);
  let base = ['dev', 'develop'].find((b) => remotas.includes(b));
  if (base) git(dest, 'checkout', '-q', base);
  else if (!remotas.length) {
    // Repositório vazio no GitHub: nasce com main + dev localmente.
    writeFileSync(join(dest, 'README.md'), `# ${nome}\n`);
    git(dest, 'checkout', '-q', '-b', 'main');
    git(dest, 'add', 'README.md');
    git(dest, 'commit', '-q', '-m', 'chore: início do projeto');
    base = 'dev'; git(dest, 'checkout', '-q', '-b', 'dev');
  } else { base = 'dev'; git(dest, 'checkout', '-q', '-b', 'dev'); }
  adotarECommitar(dest, base);
  tirarPendente(nome);
  return { repo: dest, base };
}
