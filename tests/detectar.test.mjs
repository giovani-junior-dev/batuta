import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');
const hub = (repo, ...a) => JSON.parse(execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: repo, encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' } }).trim().split('\n').pop());
const git = (cwd, ...a) => execFileSync('git', a, { windowsHide: true, cwd, stdio: 'ignore' });
const commit = (cwd, m) => { git(cwd, 'add', '.'); git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', m); };

// Projeto em andamento parecido com o Prumo: Next + Prisma (SQLite) + tsconfig que varre tudo, com uma
// branch de integração aberta num worktree fora do repo, onde está o .env atual.
function projetoEmAndamento() {
  const raiz = join(mkdtempSync(join(tmpdir(), 'agy-det-')), 'Meus Projetos');
  const repo = join(raiz, 'app');
  mkdirSync(join(repo, 'prisma'), { recursive: true });
  mkdirSync(join(repo, 'src', 'app', 'login'), { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'x', scripts: { dev: 'next dev', typecheck: 'tsc --noEmit', test: 'vitest run', 'db:prepare': 'prisma generate && prisma db push' }, dependencies: { next: '16.0.0' }, devDependencies: { prisma: '6.0.0' } }));
  writeFileSync(join(repo, 'package-lock.json'), '{}');
  // tsconfig com comentário e com "**/*.ts" (o padrão que quebrava a leitura).
  writeFileSync(join(repo, 'tsconfig.json'), '{\n  // opções\n  "compilerOptions": { "strict": true },\n  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],\n}\n');
  writeFileSync(join(repo, 'prisma', 'schema.prisma'), 'datasource db {\n  provider = "sqlite"\n  url = env("DATABASE_URL")\n}\n');
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n.env\n');
  commit(repo, 'init');
  git(repo, 'branch', 'integ/paridade');
  git(repo, 'worktree', 'add', '-q', join(raiz, 'wt', 'integracao'), 'integ/paridade');
  writeFileSync(join(raiz, 'wt', 'integracao', '.env'), 'DATABASE_URL="file:./dev.db"\n');
  return repo;
}

test('detectar: projeto em andamento (como o Prumo) — base de integração, worktrees fora, preparo e e2e', () => {
  const repo = projetoEmAndamento();
  const s = hub(repo, 'adopt', '--simular');
  assert.equal(s.simulacao, true);
  assert.equal(s.andamento, true, 'tem worktree aberto');
  const t = s.team_sugerido;
  assert.equal(t.pr_base, 'integ/paridade');
  assert.equal(t.wt_dir, '../wt-agy-app', 'tsconfig varre tudo → worktrees fora do repo');
  assert.equal(t.verify.cmd, 'npm run typecheck && npm test');
  assert.equal(t.run.cmd, 'npx next dev -p {port}');
  assert.match(t.run.health, /\/login$/);
  assert.equal(t.preparar.cmd, 'npm ci --no-audit --no-fund && npm run db:prepare', 'instala de verdade (sem link) e usa o script de banco do projeto');
  assert.deepEqual(t.preparar.copiar, [{ de: '../wt/integracao/.env', para: '.env' }], '.env do worktree da base');
  assert.ok(!existsSync(join(repo, '.agy-sdlc')), 'simular não grava nada');
  assert.ok(s.criaria.length > 0);
});

test('detectar: projeto simples (HTML estático) — sem worktrees fora nem preparo', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-det-simples-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'index.html'), '<!doctype html>\n');
  commit(repo, 'init');
  git(repo, 'branch', 'dev');
  const t = hub(repo, 'adopt', '--simular').team_sugerido;
  assert.equal(t.pr_base, 'dev');
  assert.equal(t.wt_dir, undefined);
  assert.equal(t.preparar, undefined);
  assert.match(t.run.cmd, /http\.server/);
});

test('adopt de verdade: grava a detecção no team.json e, com --ignorar-local, não toca o .gitignore', () => {
  const repo = projetoEmAndamento();
  const antes = readFileSync(join(repo, '.gitignore'), 'utf8');
  const r = hub(repo, 'adopt', '--ignorar-local');
  assert.equal(r.ok, true, JSON.stringify(r));
  const team = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'team.json'), 'utf8'));
  assert.equal(team.pr_base, 'integ/paridade');
  assert.equal(team.wt_dir, '../wt-agy-app');
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), antes, '.gitignore intacto');
  assert.match(readFileSync(join(repo, '.git', 'info', 'exclude'), 'utf8'), /\.agy-sdlc\/wt\//);
  // Nada do plugin fica pendente no git status, e os docs não são criados (o document cria e commita na demanda).
  assert.equal(execFileSync('git', ['status', '--porcelain'], { windowsHide: true, cwd: repo, encoding: 'utf8' }).trim(), '', 'git status limpo depois do adopt');
  assert.ok(!r.criados.some((f) => /^docs[\\/]/.test(f)), JSON.stringify(r.criados));
  // Rodar de novo não sobrescreve o team.json; a sugestão só aparece na saída.
  const de_novo = hub(repo, 'adopt', '--ignorar-local');
  assert.ok(de_novo.ja_existiam.some((f) => /team\.json/.test(f)));
  assert.ok(de_novo.sugestao_nao_aplicada);
});
