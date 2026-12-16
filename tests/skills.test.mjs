import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferirSkills } from '../plugin/hub/lib/skills.mjs';
import { prepararDocsAgentes } from '../plugin/hub/lib/docs-agentes.mjs';
import { clonarDe, criarVazio } from '../plugin/hub/lib/novo-projeto.mjs';

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const HUB = join(RAIZ, 'plugin', 'hub', 'agy-hub.mjs');
const hub = (repo, ...args) => execFileSync(process.execPath, [HUB, ...args], {
  windowsHide: true, cwd: repo, encoding: 'utf8',
  env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' },
});
const git = (cwd, ...args) => execFileSync('git', args, { windowsHide: true, cwd, stdio: 'ignore' });
const commit = (cwd) => { git(cwd, 'add', '.'); git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init'); };
const novoRepo = (comClaude = false) => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-skills-repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'CLAUDE.md'), '# Projeto\n');
  if (comClaude) writeFileSync(join(repo, 'CLAUDE.md'), '# Projeto\n');
  return repo;
};
const item = (itens, nome) => itens.find((x) => x.nome === nome);

function claudeFalso(dir, state, argsLog) {
  mkdirSync(dir, { recursive: true });
  const js = join(dir, 'fake-claude.mjs');
  writeFileSync(js, `import { readFileSync, writeFileSync } from 'node:fs';\nconst [state, log] = process.argv.slice(2);\nconst args = process.argv.slice(4);\nconst calls = JSON.parse(readFileSync(log, 'utf8')); calls.push(args); writeFileSync(log, JSON.stringify(calls));\nconst s = JSON.parse(readFileSync(state, 'utf8'));\nif (args[0] === 'plugin' && args[1] === 'install') { s.enabled = true; writeFileSync(state, JSON.stringify(s)); process.exit(0); }\nif (args[0] === 'plugin' && args[1] === 'list' && args[2] === '--json') { process.stdout.write(s.invalid ? '{' : JSON.stringify(s.enabled ? [{id:'mattpocock-skills@claude-plugins-official',enabled:true}] : [])); process.exit(0); }\nprocess.exit(2);\n`);
  const launcher = process.platform === 'win32' ? join(dir, 'claude.cmd') : join(dir, 'claude');
  if (process.platform === 'win32') writeFileSync(launcher, `@node "${js}" "${state}" "${argsLog}" %*\r\n`);
  else { writeFileSync(launcher, `#!/bin/sh\nexec node "${js}" "${state}" "${argsLog}" "$@"\n`); chmodSync(launcher, 0o755); }
  return launcher;
}

test('conferirSkills: exige só planf3; mattpocock é opcional e o fix não o instala; confere avisos/imagens', () => {
  const raizPlugin = mkdtempSync(join(tmpdir(), 'agy-plugin-skills-'));
  const home = mkdtempSync(join(tmpdir(), 'agy-home-skills-'));
  const fakeBin = mkdtempSync(join(tmpdir(), 'agy-fake-claude-'));
  const state = join(fakeBin, 'state.json');
  const log = join(fakeBin, 'args.json');
  writeFileSync(state, JSON.stringify({ enabled: false }));
  writeFileSync(log, '[]');
  claudeFalso(fakeBin, state, log);
  const oldPath = process.env.PATH;
  process.env.PATH = `${fakeBin}${delimiter}${oldPath || ''}`;
  let itens = conferirSkills({ raizPlugin, home });
  assert.deepEqual(item(itens, 'planf3 (skill do plugin)'), {
    nome: 'planf3 (skill do plugin)', ok: false, detalhe: 'ausente', obrigatorio: true, acao: 'reinstale o plugin agy-sdlc',
  });
  assert.equal(item(itens, 'mattpocock-skills (plugin de terceiro, opcional)').obrigatorio, false);
  assert.equal(itens.some((x) => x.nome.startsWith('uv') || x.nome.startsWith('OPENAI_API_KEY')), false);

  mkdirSync(join(raizPlugin, 'skills', 'planf3'), { recursive: true });
  writeFileSync(join(raizPlugin, 'skills', 'planf3', 'SKILL.md'), 'skill');
  mkdirSync(join(home, '.claude', 'skills', 'planf3'), { recursive: true });
  try {
    itens = conferirSkills({ raizPlugin, home, fix: true, team: { planos: { imagens: true } } });
  } finally { process.env.PATH = oldPath; }
  assert.equal(item(itens, 'mattpocock-skills (plugin de terceiro, opcional)').ok, false);
  assert.equal(JSON.parse(readFileSync(log, 'utf8')).some((args) => args[1] === 'install'), false, 'o fix não instala plugin de terceiro');
  assert.equal(item(itens, 'outra planf3 em ~/.claude/skills').obrigatorio, false);
  assert.equal(item(itens, 'uv (imagens dos planos)').obrigatorio, false);
  const chave = item(itens, 'OPENAI_API_KEY (imagens dos planos)');
  assert.equal(chave.obrigatorio, false);
  assert.match(chave.detalhe, /ausente|definida/);
  assert.equal(chave.detalhe.includes(process.env.OPENAI_API_KEY || '\0'), false);
});

test('doctor CLI: sem o plugin de terceiro o doctor não reprova por ele e o lista como opcional', () => {
  const fakeBin = mkdtempSync(join(tmpdir(), 'agy-doctor-claude-'));
  const state = join(fakeBin, 'state.json');
  const log = join(fakeBin, 'args.json');
  writeFileSync(state, JSON.stringify({ enabled: false }));
  writeFileSync(log, '[]');
  claudeFalso(fakeBin, state, log);
  const resultado = spawnSync(process.execPath, [HUB, 'doctor'], {
    windowsHide: true, cwd: RAIZ, encoding: 'utf8',
    env: { ...process.env, PATH: `${fakeBin}${delimiter}${process.env.PATH || ''}`, AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_AGY_BIN: 'teste' },
  });
  const r = JSON.parse(resultado.stdout.trim().split('\n').pop());
  assert.deepEqual(r.itens.filter((i) => i.obrigatorio && !i.ok && /mattpocock/.test(i.nome)), [], 'terceiro nunca reprova o doctor');
  assert.equal(item(r.itens, 'planf3 (skill do plugin)').obrigatorio, true);
  assert.equal(item(r.itens, 'mattpocock-skills (plugin de terceiro, opcional)').obrigatorio, false);
  assert.equal(item(r.itens, 'mattpocock-skills (plugin de terceiro, opcional)').ok, false);
});

test('conferirSkills informa Claude ausente e JSON inválido como erros', () => {
  const raizPlugin = mkdtempSync(join(tmpdir(), 'agy-plugin-skills-'));
  const home = mkdtempSync(join(tmpdir(), 'agy-home-skills-'));
  const pathVazio = mkdtempSync(join(tmpdir(), 'agy-path-vazio-'));
  const oldPath = process.env.PATH;
  try {
    process.env.PATH = pathVazio;
    const ausente = item(conferirSkills({ raizPlugin, home }), 'mattpocock-skills (plugin de terceiro, opcional)');
    assert.equal(ausente.ok, false);
    assert.match(ausente.detalhe, /claude indisponível/i);

    const fakeBin = mkdtempSync(join(tmpdir(), 'agy-invalid-claude-'));
    const state = join(fakeBin, 'state.json');
    const log = join(fakeBin, 'args.json');
    writeFileSync(state, JSON.stringify({ enabled: false, invalid: true }));
    writeFileSync(log, '[]');
    claudeFalso(fakeBin, state, log);
    process.env.PATH = `${fakeBin}${delimiter}${oldPath || ''}`;
    const invalido = item(conferirSkills({ raizPlugin, home, fix: true }), 'mattpocock-skills (plugin de terceiro, opcional)');
    assert.equal(invalido.ok, false);
    assert.match(invalido.detalhe, /JSON inválido/);
    assert.deepEqual(JSON.parse(readFileSync(log, 'utf8')), [['plugin', 'list', '--json']]);
  } finally { process.env.PATH = oldPath; }
});

test('conferirSkills --fix não reinstala mattpocock-skills já habilitado', () => {
  const raizPlugin = mkdtempSync(join(tmpdir(), 'agy-plugin-skills-'));
  const home = mkdtempSync(join(tmpdir(), 'agy-home-skills-'));
  const fakeBin = mkdtempSync(join(tmpdir(), 'agy-enabled-claude-'));
  const state = join(fakeBin, 'state.json');
  const log = join(fakeBin, 'args.json');
  writeFileSync(state, JSON.stringify({ enabled: true }));
  writeFileSync(log, '[]');
  claudeFalso(fakeBin, state, log);
  const oldPath = process.env.PATH;
  try {
    process.env.PATH = `${fakeBin}${delimiter}${oldPath || ''}`;
    assert.equal(item(conferirSkills({ raizPlugin, home, fix: true }), 'mattpocock-skills (plugin de terceiro, opcional)').ok, true);
    assert.deepEqual(JSON.parse(readFileSync(log, 'utf8')), [['plugin', 'list', '--json']]);
  } finally { process.env.PATH = oldPath; }
});

test('prepararDocsAgentes: planeja e grava os documentos, bloco único e exclusão local', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-docs-agentes-'));
  const sim = prepararDocsAgentes(repo, { simular: true });
  assert.ok(sim.criados.includes('docs/agents/domain.md'));
  assert.ok(sim.rascunho.includes('## Agent skills'));
  assert.equal(existsSync(join(repo, 'docs')), false);
  const semDono = prepararDocsAgentes(repo);
  assert.equal(semDono.bloco.acao, 'pulado');
  assert.match(semDono.bloco.motivo, /dono/i);
  const comAgents = mkdtempSync(join(tmpdir(), 'agy-docs-agents-owner-'));
  writeFileSync(join(comAgents, 'AGENTS.md'), '# Projeto\n');
  const agentsResult = prepararDocsAgentes(comAgents);
  assert.deepEqual(agentsResult.bloco, { arquivo: 'AGENTS.md', acao: 'adicionado' });
  assert.match(readFileSync(join(comAgents, 'AGENTS.md'), 'utf8'), /## Agent skills/);
  assert.equal(existsSync(join(comAgents, 'CLAUDE.md')), false);
  const comDono = novoRepo(true);
  const first = prepararDocsAgentes(comDono);
  const second = prepararDocsAgentes(comDono);
  assert.equal(first.bloco.acao, 'adicionado');
  assert.equal(second.bloco.acao, 'ja_existe');
  assert.equal((readFileSync(join(comDono, 'CLAUDE.md'), 'utf8').match(/## Agent skills/g) || []).length, 1);
  assert.ok(existsSync(join(comDono, 'docs', 'planos', '.gitkeep')));
  assert.ok(existsSync(join(comDono, 'docs', 'adr', '.gitkeep')));
  assert.ok(existsSync(join(comDono, 'docs', 'agents', 'issue-tracker.md')));
  assert.ok(existsSync(join(comDono, 'docs', 'agents', 'domain.md')));
  const local = novoRepo(true);
  commit(local);
  const localResult = prepararDocsAgentes(local, { local: true });
  assert.equal(localResult.bloco.acao, 'pulado');
  assert.ok(!existsSync(join(local, 'docs', 'planos', '.gitkeep')));
  assert.deepEqual(localResult.exclude, ['/docs/agents/']);
  assert.ok(readFileSync(join(local, '.git', 'info', 'exclude'), 'utf8').includes('/docs/agents/'));
});

test('adopt prepara docs_agentes, simula e respeita --ignorar-local sem sujeira git', () => {
  const repo = novoRepo(true);
  const sim = JSON.parse(hub(repo, 'adopt', '--simular').trim().split('\n').pop());
  assert.equal(sim.simulacao, true);
  assert.ok(sim.docs_agentes.rascunho);
  assert.equal(existsSync(join(repo, 'docs')), false);
  const first = JSON.parse(hub(repo, 'adopt').trim().split('\n').pop());
  const again = JSON.parse(hub(repo, 'adopt').trim().split('\n').pop());
  assert.ok(first.docs_agentes.criados.includes('docs/agents/issue-tracker.md'));
  assert.ok(existsSync(join(repo, 'docs', 'planos', '.gitkeep')));
  assert.ok(existsSync(join(repo, 'docs', 'adr', '.gitkeep')));
  assert.ok(existsSync(join(repo, 'docs', 'agents', 'issue-tracker.md')));
  assert.ok(existsSync(join(repo, 'docs', 'agents', 'domain.md')));
  assert.equal(again.docs_agentes.bloco.acao, 'ja_existe');
  assert.equal((readFileSync(join(repo, 'CLAUDE.md'), 'utf8').match(/## Agent skills/g) || []).length, 1);

  const local = novoRepo(true);
  commit(local);
  const adopted = JSON.parse(hub(local, 'adopt', '--ignorar-local').trim().split('\n').pop());
  assert.ok(adopted.docs_agentes.criados.includes('docs/agents/domain.md'));
  assert.ok(existsSync(join(local, 'docs', 'agents', 'domain.md')));
  assert.ok(existsSync(join(local, 'docs', 'agents', 'issue-tracker.md')));
  assert.ok(existsSync(join(local, 'docs', 'planos')));
  assert.ok(existsSync(join(local, 'docs', 'adr')));
  assert.equal(existsSync(join(local, 'docs', 'planos', '.gitkeep')), false);
  assert.equal(existsSync(join(local, 'docs', 'adr', '.gitkeep')), false);
  assert.equal(readFileSync(join(local, 'CLAUDE.md'), 'utf8'), '# Projeto\n');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { windowsHide: true, cwd: local, encoding: 'utf8' }).trim(), '');
});

test('novo projeto inclui docs-agentes no commit da adoção', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'agy-novo-skills-'));
  const vars = ['AGY_SDLC_PROJETOS', 'GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL'];
  const anteriores = Object.fromEntries(vars.map((k) => [k, process.env[k]]));
  try {
    process.env.AGY_SDLC_PROJETOS = raiz;
    process.env.GIT_AUTHOR_NAME = 't';
    process.env.GIT_AUTHOR_EMAIL = 't@t';
    process.env.GIT_COMMITTER_NAME = 't';
    process.env.GIT_COMMITTER_EMAIL = 't@t';
    const { repo } = criarVazio('novo-com-skills');
    assert.equal(execFileSync('git', ['status', '--porcelain'], { windowsHide: true, cwd: repo, encoding: 'utf8' }).trim(), '');
    const commitFiles = execFileSync('git', ['show', '--pretty=format:', '--name-only', 'HEAD'], { windowsHide: true, cwd: repo, encoding: 'utf8' });
    assert.match(commitFiles, /docs\/agents\/issue-tracker\.md/);
    assert.match(commitFiles, /docs\/agents\/domain\.md/);

    const origem = mkdtempSync(join(tmpdir(), 'agy-clone-skills-source-'));
    git(origem, 'init', '-q', '-b', 'main');
    writeFileSync(join(origem, 'CLAUDE.md'), '# Projeto\n');
    writeFileSync(join(origem, 'README.md'), '# Projeto\n');
    commit(origem);
    const clonado = clonarDe('clone-com-skills', origem, { base: 'main' }).repo;
    assert.equal(execFileSync('git', ['status', '--porcelain'], { windowsHide: true, cwd: clonado, encoding: 'utf8' }).trim(), '');
    const cloneFiles = execFileSync('git', ['show', '--pretty=format:', '--name-only', 'HEAD'], { windowsHide: true, cwd: clonado, encoding: 'utf8' });
    assert.match(cloneFiles, /CLAUDE\.md/);
    assert.match(cloneFiles, /docs\/agents\/issue-tracker\.md/);
    assert.match(cloneFiles, /docs\/agents\/domain\.md/);
  } finally { for (const k of vars) process.env[k] = anteriores[k]; }
});

test('plano caminho exige adoção e slug válido', () => {
  const repo = novoRepo();
  hub(repo, 'adopt');
  const r = JSON.parse(hub(repo, 'plano', 'caminho', 'x').trim().split('\n').pop());
  assert.deepEqual(r, { ok: true, slug: 'x', caminho: 'docs/planos/x/plano.html', absoluto: join(repo, 'docs', 'planos', 'x', 'plano.html') });
  const fora = novoRepo();
  let erro;
  try { hub(fora, 'plano', 'caminho', 'x'); } catch (e) { erro = e; }
  assert.ok(erro);
  const invalido = spawnSync(process.execPath, [HUB, 'plano', 'caminho', '../x'], { cwd: repo, encoding: 'utf8', windowsHide: true, env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' } });
  assert.equal(invalido.status, 1);
  assert.match(invalido.stdout, /slug inválido/);
  const desconhecido = spawnSync(process.execPath, [HUB, 'plano', 'desconhecido', 'x'], { cwd: repo, encoding: 'utf8', windowsHide: true });
  assert.equal(desconhecido.status, 1);
  assert.match(desconhecido.stdout, /use: plano caminho\|gerar\|conferir\|stories <slug>/);
});
