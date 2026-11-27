// Detecta como o projeto funciona e sugere o team.json, para projetos novos e já em andamento.
// Só lê arquivos e o git; nunca grava. Cada escolha vem com a evidência (o arquivo ou script que a justifica).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { git } from './git.mjs';

const ler = (arq) => { try { return readFileSync(arq, 'utf8'); } catch { return null; } };
// JSON com comentários (tsconfig): tira comentários fora de strings, para não confundir "**/*.ts" com "/*".
export function semComentarios(t) {
  let out = '', i = 0, str = false;
  while (i < t.length) {
    const c = t[i], d = t[i + 1];
    if (str) { out += c; if (c === '\\') { out += d ?? ''; i += 2; continue; } if (c === '"') str = false; i++; continue; }
    if (c === '"') { str = true; out += c; i++; continue; }
    if (c === '/' && d === '/') { while (i < t.length && t[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < t.length && !(t[i] === '*' && t[i + 1] === '/')) i++; i += 2; continue; }
    out += c; i++;
  }
  return out;
}
const lerJsonc = (arq) => {
  const t = ler(arq);
  if (!t) return null;
  const limpo = t.replace(/^﻿/, '');
  try { return JSON.parse(limpo); } catch { /* tem comentário ou vírgula sobrando */ }
  try { return JSON.parse(semComentarios(limpo).replace(/,(\s*[}\]])/g, '$1')); } catch { return null; }
};

/** Gerenciador de pacotes pelo lockfile: comando de instalação limpa e de rodar script. */
function gerenciador(repo) {
  if (existsSync(join(repo, 'pnpm-lock.yaml'))) return { nome: 'pnpm', instalar: 'pnpm install --frozen-lockfile', rodar: (s) => `pnpm ${s}`, lock: 'pnpm-lock.yaml' };
  if (existsSync(join(repo, 'yarn.lock'))) return { nome: 'yarn', instalar: 'yarn install --frozen-lockfile', rodar: (s) => `yarn ${s}`, lock: 'yarn.lock' };
  if (existsSync(join(repo, 'bun.lockb')) || existsSync(join(repo, 'bun.lock'))) return { nome: 'bun', instalar: 'bun install --frozen-lockfile', rodar: (s) => `bun run ${s}`, lock: 'bun.lock' };
  if (existsSync(join(repo, 'package-lock.json'))) return { nome: 'npm', instalar: 'npm ci --no-audit --no-fund', rodar: (s) => (s === 'test' ? 'npm test' : `npm run ${s}`), lock: 'package-lock.json' };
  return { nome: 'npm', instalar: 'npm install --no-audit --no-fund', rodar: (s) => (s === 'test' ? 'npm test' : `npm run ${s}`), lock: null };
}

/** O projeto varre todos os arquivos (então worktrees dentro dele entrariam no typecheck/testes)? */
function varreTudo(repo) {
  const motivos = [];
  const ts = lerJsonc(join(repo, 'tsconfig.json'));
  if (ts && (!ts.include || ts.include.some((p) => /^\*\*\//.test(p) || p === '.' || p === './')) && !(ts.exclude || []).some((e) => /agy-sdlc/.test(e))) motivos.push(`tsconfig.json inclui ${JSON.stringify(ts.include || '(tudo)')}`);
  for (const f of ['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js', 'jest.config.js', 'jest.config.ts']) {
    const t = ler(join(repo, f));
    if (t && !/include\s*:/.test(t) && !/roots\s*:|testMatch\s*:/.test(t)) motivos.push(`${f} sem include (busca testes no projeto inteiro)`);
  }
  if (!motivos.length && existsSync(join(repo, 'package.json')) && (existsSync(join(repo, 'eslint.config.js')) || existsSync(join(repo, 'eslint.config.mjs')) || existsSync(join(repo, '.eslintrc.json')))) motivos.push('eslint configurado na raiz');
  return motivos;
}

/** Branch base: integração em andamento > dev > branch padrão do remoto > atual. */
function base(repo) {
  const existe = (b) => git(repo, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`], { permitirFalha: true }) !== null;
  const linhas = (git(repo, ['worktree', 'list', '--porcelain'], { permitirFalha: true }) || '').split(/\r?\n/);
  const nosWorktrees = linhas.filter((l) => l.startsWith('branch refs/heads/')).map((l) => l.slice(18));
  const integ = nosWorktrees.filter((b) => /^(integ|integra|integration|integracao)[/-]/i.test(b));
  if (integ.length) {
    const recente = integ.map((b) => ({ b, t: Number(git(repo, ['log', '-1', '--format=%ct', b], { permitirFalha: true }) || 0) })).sort((a, c) => c.t - a.t)[0].b;
    return { valor: recente, evidencia: `branch de integração com worktree aberto (${integ.join(', ')}); a mais recente` };
  }
  for (const b of ['dev', 'develop', 'staging']) if (existe(b)) return { valor: b, evidencia: `existe a branch ${b}` };
  const remoto = git(repo, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { permitirFalha: true });
  if (remoto) return { valor: remoto.replace(/^origin\//, ''), evidencia: 'branch padrão do remoto origin', protegida: true };
  return { valor: git(repo, ['branch', '--show-current'], { permitirFalha: true }) || 'main', evidencia: 'branch atual (sem remoto nem dev)', protegida: true };
}

/** Pasta de onde copiar o .env: a do worktree da base (estado atual do projeto), senão a raiz do repo. */
function origemEnv(repo, branchBase) {
  const linhas = (git(repo, ['worktree', 'list', '--porcelain'], { permitirFalha: true }) || '').split(/\r?\n/);
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i] === `branch refs/heads/${branchBase}`) {
      const wt = linhas.slice(0, i).reverse().find((l) => l.startsWith('worktree '))?.slice(9);
      if (wt && existsSync(join(wt, '.env'))) return { de: relativo(repo, join(wt, '.env')), evidencia: `.env do worktree da base (${branchBase})` };
    }
  }
  if (existsSync(join(repo, '.env'))) return { de: '.env', evidencia: '.env na raiz do repo' };
  return null;
}
function relativo(de, para) {
  const a = de.replace(/\\/g, '/').split('/'), b = para.replace(/\\/g, '/').split('/');
  let i = 0; while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++;
  return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/') || '.';
}

/**
 * Sugestão de team.json + evidências + avisos. `andamento` = sinais de projeto já em andamento
 * (worktrees, muitos commits, branches de feature).
 */
export function detectarProjeto(repo) {
  const evid = [];
  const avisos = [];
  const sug = {};
  const pkg = lerJsonc(join(repo, 'package.json'));
  const scripts = pkg?.scripts || {};
  const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  const pm = gerenciador(repo);

  const b = base(repo);
  sug.pr_base = b.valor; evid.push(`pr_base = ${b.valor}: ${b.evidencia}`);
  if (b.protegida && /^(main|master)$/.test(b.valor)) avisos.push(`a base sugerida é ${b.valor}: o modo ausente nunca faz merge nela; considere criar uma branch dev ou de integração`);

  // Projeto em andamento?
  const worktrees = (git(repo, ['worktree', 'list'], { permitirFalha: true }) || '').split(/\r?\n/).filter(Boolean).length;
  const commits = Number(git(repo, ['rev-list', '--count', 'HEAD'], { permitirFalha: true }) || 0);
  const andamento = worktrees > 1 || commits > 50;
  if (andamento) evid.push(`projeto em andamento: ${commits} commits, ${worktrees} worktree(s)`);

  // Verify: typecheck + testes (scripts existentes), senão build.
  const partes = [];
  if (scripts.typecheck) partes.push(pm.rodar('typecheck'));
  else if (scripts['type-check']) partes.push(pm.rodar('type-check'));
  if (scripts.test && !/no test specified/.test(scripts.test)) partes.push(pm.rodar('test'));
  if (!partes.length && scripts.build) partes.push(pm.rodar('build'));
  if (partes.length) { sug.verify = { cmd: partes.join(' && '), timeout_s: 1500 }; evid.push(`verify = ${sug.verify.cmd}: scripts do package.json`); }
  else if (pkg) avisos.push('package.json sem typecheck/test/build: o verify fica vazio e o e2e vira a única prova');
  else if (existsSync(join(repo, 'pyproject.toml')) || existsSync(join(repo, 'pytest.ini'))) { sug.verify = { cmd: 'python -m pytest -q', timeout_s: 1500 }; evid.push('verify = pytest: pyproject/pytest.ini'); }
  else if (existsSync(join(repo, 'Cargo.toml'))) { sug.verify = { cmd: 'cargo test', timeout_s: 1500 }; evid.push('verify = cargo test: Cargo.toml'); }
  else if (existsSync(join(repo, 'go.mod'))) { sug.verify = { cmd: 'go test ./...', timeout_s: 1500 }; evid.push('verify = go test: go.mod'); }

  // Run (e2e): pelo framework.
  const temLogin = ['src/app/login', 'app/login', 'src/pages/login.tsx', 'pages/login.tsx', 'src/app/(auth)/login'].some((p) => existsSync(join(repo, p)));
  if (deps.next) { sug.run = { cmd: 'npx next dev -p {port}', health: `http://127.0.0.1:{port}/${temLogin ? 'login' : ''}`, port: 3040, timeout_s: 300 }; evid.push(`run = next dev: dependência next${temLogin ? '; health em /login' : ''}`); }
  else if (deps.vite) { sug.run = { cmd: 'npx vite --port {port} --strictPort', health: 'http://127.0.0.1:{port}/', port: 5180, timeout_s: 120 }; evid.push('run = vite: dependência vite'); }
  else if (scripts.dev) { sug.run = { cmd: `${pm.rodar('dev')} -- --port {port}`, health: 'http://127.0.0.1:{port}/', port: 3040, timeout_s: 180 }; evid.push('run = script dev (confira se aceita --port)'); avisos.push('confira se o script dev aceita --port {port}'); }
  else if (existsSync(join(repo, 'index.html'))) { sug.run = { cmd: 'python -I -m http.server {port} --bind 127.0.0.1', health: 'http://127.0.0.1:{port}/', port: 8765, timeout_s: 30 }; evid.push('run = servidor estático: index.html na raiz'); }
  else avisos.push('não achei como subir o app: preencha run.cmd e run.health para o e2e');

  // Worktrees fora do repo quando o projeto varre tudo.
  const varre = varreTudo(repo);
  if (varre.length) { sug.wt_dir = `../wt-agy-${basename(repo)}`; evid.push(`wt_dir = ${sug.wt_dir}: ${varre.join('; ')}`); }

  // Preparar: dependências instaladas de verdade (link não funciona no sandbox do agy nem no Turbopack), .env e banco.
  const cmd = [];
  if (pkg && Object.keys(deps).length) { cmd.push(pm.instalar); evid.push(`preparar instala dependências (${pm.instalar}): ${pm.lock || 'package.json'}`); }
  const prisma = existsSync(join(repo, 'prisma', 'schema.prisma'));
  const scriptDb = ['db:prepare', 'db:setup', 'db:prepare:test', 'setup:db'].find((s) => scripts[s]);
  if (scriptDb) { cmd.push(pm.rodar(scriptDb)); evid.push(`preparar roda ${scriptDb}: script do projeto para o banco`); }
  else if (prisma) {
    const sqlite = /provider\s*=\s*"sqlite"/.test(ler(join(repo, 'prisma', 'schema.prisma')) || '');
    cmd.push('npx prisma generate');
    if (sqlite) cmd.push('npx prisma db push --skip-generate');
    evid.push(`preparar roda prisma generate${sqlite ? ' + db push (SQLite: um banco por worktree)' : ''}`);
    if (!sqlite) avisos.push('banco não é SQLite: cada worktree usaria o mesmo banco; confira a DATABASE_URL antes de rodar devs em paralelo');
  }
  const env = origemEnv(repo, sug.pr_base);
  if (cmd.length || env) {
    sug.preparar = { ...(env ? { copiar: [{ de: env.de, para: '.env' }] } : {}), ...(cmd.length ? { cmd: cmd.join(' && '), timeout_s: 1200 } : {}) };
    if (env) evid.push(`preparar copia .env: ${env.evidencia}`);
  }
  if (existsSync(join(repo, '.env.example')) && !env) avisos.push('existe .env.example mas nenhum .env: crie um .env (com valores de teste) para os worktrees');

  // Specs já existentes em outro formato: o orquestrador converte ao planejar.
  const specs = join(repo, 'specs');
  if (existsSync(specs)) {
    const outros = readdirSync(specs).filter((f) => { try { return statSync(join(specs, f)).isFile() && /\.(html|md)$/i.test(f); } catch { return false; } });
    if (outros.length) evid.push(`specs/ já tem ${outros.length} arquivo(s) do projeto (ex.: ${outros[0]}); o orquestrador converte ao planejar`);
  }
  return { andamento, sugestao: sug, evidencias: evid, avisos };
}
