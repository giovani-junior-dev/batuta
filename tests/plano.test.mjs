import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerPlano, gerarDoPlano, hashDoPlano, pendenciasDoPlano, normalizarId } from '../plugin/hub/lib/plano.mjs';
import { arquivosDaSpec, protegidosDe, protegidosTocados, SEMPRE_PROTEGIDOS } from '../plugin/hub/lib/freios.mjs';
import { lerTarefas } from '../plugin/hub/lib/stages.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const curto = readFileSync(join(AQUI, 'planos', 'curto.html'), 'utf8');
const faseado = readFileSync(join(AQUI, 'planos', 'faseado.html'), 'utf8');
const run = (repo, ...args) => {
  try {
    const stdout = execFileSync(process.execPath, [HUB, ...args, '--repo', repo], { cwd: repo, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    return { codigo: 0, json: JSON.parse(stdout.trim().split('\n').pop()) };
  } catch (e) { return { codigo: e.status ?? 1, json: JSON.parse(String(e.stdout || '').trim().split('\n').pop()) }; }
};
const git = (repo, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, stdio: 'ignore', windowsHide: true });

function repoPlano({ comPlano = true } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-plano-'));
  git(repo, 'init', '-q', '-b', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'planos', 'curto'), { recursive: true });
  mkdirSync(join(repo, 'specs', 'curto', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', verify: { cmd: 'node -e "process.exit(0)"', timeout_s: 10 } }));
  if (comPlano) writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), curto);
  writeFileSync(join(repo, 'intent-curto.md'), '# intent\n');
  git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'initial');
  if (comPlano) {
    writeFileSync(join(repo, 'specs', 'curto', 'SPEC.md'), `<!-- gerado de docs/planos/curto/plano.html em ${hashDoPlano(curto)}; não edite -->\n# SPEC — Curto\nStatus: approved\nIntent: intent/curto.md\n\n## Arquivos e donos\n| Arquivo | Dono | Conteúdo |\n|---|---|---|\n| src/pessoas.mjs | dev-1 | Criar cadastro simples |\n| tests/pessoas.test.mjs | dev-1 | Criar cadastro simples |\n`);
    writeFileSync(join(repo, 'specs', 'curto', 'tarefas', 'dev-1.md'), '# dev-1: cadastro\n');
    git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'spec');
  }
  const branch = 'feat/curto';
  git(repo, 'branch', branch);
  mkdirSync(join(repo, '.agy-sdlc', 'wt', 'curto', 'integracao'), { recursive: true });
  git(repo, 'worktree', 'add', '-q', join(repo, '.agy-sdlc', 'wt', 'curto', 'integracao'), branch);
  return repo;
}

test('lerPlano lê fases, itens, donos, arquivos e evidências; detecta ID duplicado', () => {
  const p = lerPlano(faseado);
  assert.equal(p.slug, 'faseado');
  assert.equal(p.intent, 'intent/faseado.md');
  assert.deepEqual(p.fases.map((f) => [f.n, f.status]), [[1, 'approved'], [2, 'draft']]);
  assert.deepEqual(p.fases[0].itens[0], {
    id: 'T1.1', tipo: 'tarefa', dono: 'dev-1', arquivos: ['src/validar.mjs', 'tests/validar.test.mjs'], por: '', status: '[]',
    texto: 'Validar os dados', evid: [{ run: 'run-2', texto: 'src/validar.mjs:8 · run-2' }],
  });
  const duplicado = faseado.replace('data-id="A2"', 'data-id="A1"');
  assert.ok(lerPlano(duplicado).erros.some((e) => /A1/.test(e)));
  const semDono = faseado.replace(' data-dono="dev-1"', '');
  assert.ok(lerPlano(semDono).erros.some((e) => /sem data-dono/.test(e)));
  const semArquivos = faseado.replace(' data-arquivos="src/validar.mjs tests/validar.test.mjs"', '');
  assert.ok(lerPlano(semArquivos).erros.some((e) => /sem data-arquivos/.test(e)));
  assert.ok(lerPlano(faseado.replace('data-id="T1.1" ', '')).erros.some((e) => /item sem data-id/.test(e)));
  const statusArbitrario = curto.replace('<code class="status">[]</code>', '<em class="status">[x]</em>');
  assert.equal(lerPlano(statusArbitrario).fases[0].itens[0].status, '', 'status em outra tag não é contrato');
  assert.equal(normalizarId('  t1.1  '), 'T1.1');
});

test('gerarDoPlano gera SPEC e tarefas legíveis pelos consumidores atuais', () => {
  const p = lerPlano(curto);
  const gerado = gerarDoPlano(p, hashDoPlano(curto));
  const repo = mkdtempSync(join(tmpdir(), 'agy-tarefas-plano-'));
  mkdirSync(join(repo, 'specs', 'curto', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'curto', 'SPEC.md'), gerado.spec);
  for (const [nome, texto] of Object.entries(gerado.tarefas)) writeFileSync(join(repo, 'specs', 'curto', 'tarefas', `${nome}.md`), texto);
  assert.match(gerado.spec.split('\n')[0], /^<!-- gerado de docs\/planos\/curto\/plano\.html em [a-f0-9]{12}; não edite -->$/);
  assert.deepEqual(arquivosDaSpec(gerado.spec), ['src/pessoas.mjs', 'tests/pessoas.test.mjs']);
  assert.deepEqual(lerTarefas(repo, 'curto').map((t) => t.n), [1]);
  assert.match(gerado.tarefas['dev-1'].split('\n')[0], /^<!-- gerado de docs\/planos\/curto\/plano\.html em [a-f0-9]{12}; não edite -->$/);
  assert.match(gerado.tarefas['dev-1'], /Arquivos seus \(só estes\): src\/pessoas\.mjs, tests\/pessoas\.test\.mjs/);
});

test('gerarDoPlano preserva donos e arquivos em SPEC e tarefas com múltiplos donos', () => {
  const p = lerPlano(faseado);
  const gerado = gerarDoPlano(p, hashDoPlano(faseado));
  const slug = 'faseado';
  const repo = mkdtempSync(join(tmpdir(), 'agy-tarefas-multi-'));
  mkdirSync(join(repo, 'specs', slug, 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'SPEC.md'), gerado.spec);
  for (const [nome, texto] of Object.entries(gerado.tarefas)) writeFileSync(join(repo, 'specs', slug, 'tarefas', `${nome}.md`), texto);
  const esperados = p.fases.flatMap((fase) => fase.itens.filter((item) => item.tipo === 'tarefa').flatMap((item) => item.arquivos.map((arquivo) => ({ arquivo, dono: item.dono }))));
  const linhasSpec = gerado.spec.split('\n').filter((linha) => /^\|\s*[^-]/.test(linha) && !/^\|\s*Arquivo\s*\|/i.test(linha));
  const tabela = linhasSpec.map((linha) => {
    const [, arquivo, dono] = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/.exec(linha) || [];
    return { arquivo, dono };
  });
  assert.deepEqual(tabela, esperados, 'cada arquivo da SPEC mantém o dono declarado no plano');
  assert.deepEqual(arquivosDaSpec(gerado.spec), esperados.map((item) => item.arquivo), 'o consumidor da SPEC lê todos os arquivos do plano');
  assert.deepEqual(Object.keys(gerado.tarefas), ['dev-1', 'dev-2']);
  assert.match(gerado.spec, /^Status: draft$/m);
  for (const secao of ['Objetivo', 'Arquivos e donos', 'Contrato', 'Comportamento', 'Não fazer', 'Critérios de aceite', 'Verify']) {
    assert.match(gerado.spec, new RegExp(`^## ${secao}$`, 'm'), `SPEC inclui ## ${secao}`);
  }
  assert.match(gerado.spec, /## Objetivo[\s\S]*Importar dados em etapas seguras/);
  assert.match(gerado.spec, /## Contrato[\s\S]*compatibilidade entre fases/);
  assert.match(gerado.spec, /## Comportamento[\s\S]*Validar antes de persistir/);
  assert.match(gerado.spec, /## Não fazer[\s\S]*apagar registros existentes/);
  assert.match(gerado.spec, /## Critérios de aceite[\s\S]*A1/);
  assert.match(gerado.spec, /## Verify[\s\S]*V1/);
  const tarefas = lerTarefas(repo, slug);
  assert.deepEqual(tarefas.map((t) => t.n), [1, 2]);
  for (const tarefa of tarefas) {
    const dono = `dev-${tarefa.n}`;
    const arquivosPlano = p.fases.flatMap((fase) => fase.itens.filter((item) => item.tipo === 'tarefa' && item.dono === dono).flatMap((item) => item.arquivos));
    assert.match(tarefa.texto, new RegExp(`^# ${dono}:`, 'm'));
    assert.match(tarefa.texto, new RegExp(`Arquivos seus \\(só estes\\): ${arquivosPlano.map((a) => a.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')).join(', ')}`));
  }
});

test('hash ignora marcas de status e evidência, mas muda com texto do plano', () => {
  const statusAlterado = curto.replace('<code class="status">[]</code>', '<code class="status">[x]</code>');
  const evidenciaAlterada = curto.replace('src/pessoas.mjs:10 · run-1', 'outro-evidencia');
  assert.equal(hashDoPlano(curto), hashDoPlano(statusAlterado));
  assert.equal(hashDoPlano(curto), hashDoPlano(evidenciaAlterada));
  assert.notEqual(hashDoPlano(curto), hashDoPlano(curto.replace('cadastro simples', 'cadastro diferente')));
});

test('pendências incluem itens sem [x] ou sem evidência', () => {
  const p = lerPlano(faseado);
  assert.deepEqual(pendenciasDoPlano(p), ['T1.1', 'A1', 'V1', 'A2', 'V2']);
  const xSemEvidencia = lerPlano(faseado.replace('<span class="evid" data-run="run-3">src/importar.mjs:22 · run-3</span>', ''));
  assert.ok(pendenciasDoPlano(xSemEvidencia).includes('T2.1'));
});

test('plano.html é sempre protegido contra entrega automática', () => {
  assert.ok(SEMPRE_PROTEGIDOS.includes('docs/planos/**/plano.html'));
  assert.deepEqual(protegidosTocados(['docs/planos/x/plano.html'], protegidosDe({})), ['docs/planos/x/plano.html']);
});

test('plano gerar escreve arquivos e stage rejeita hash desatualizado', () => {
  const repo = repoPlano();
  const gerado = run(repo, 'plano', 'gerar', 'curto');
  assert.equal(gerado.codigo, 0, JSON.stringify(gerado.json));
  assert.deepEqual(Object.keys(gerado.json).sort(), ['arquivos', 'hash', 'ok', 'slug']);
  assert.deepEqual(gerado.json, { ok: true, slug: 'curto', hash: hashDoPlano(curto), arquivos: ['specs/curto/SPEC.md', 'specs/curto/tarefas/dev-1.md'] });
  const spec = readFileSync(join(repo, 'specs', 'curto', 'SPEC.md'), 'utf8');
  assert.deepEqual(arquivosDaSpec(spec), ['src/pessoas.mjs', 'tests/pessoas.test.mjs']);
  assert.equal(existsSync(join(repo, 'specs', 'curto', 'tarefas', 'dev-2.md')), false);
  const altered = curto.replace('cadastro simples', 'cadastro alterado');
  writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), altered);
  writeFileSync(join(repo, 'specs', 'curto', 'pipeline.json'), JSON.stringify({ slug: 'curto', estado: 'rodando', estagio: 'build', branch: 'feat/curto', base: 'dev', tentativa_build: 1 }));
  const stage = run(repo, 'stage', 'curto');
  assert.equal(stage.codigo, 1);
  assert.match(stage.json.erro, /plano mudou depois da última geração: rode "agy-hub plano gerar curto"/);
});

test('approve exige caixas fechadas com evidência para plano, e preserva gate --rubrica sem plano', () => {
  const repo = repoPlano();
  const pipeline = join(repo, 'specs', 'curto', 'pipeline.json');
  writeFileSync(pipeline, JSON.stringify({ slug: 'curto', estado: 'aguardando_aprovacao', estagio: 'aprovar', branch: 'feat/curto', base: 'dev', historico: [], estagios: ['build', 'review', 'e2e', 'document'], tentativa_build: 1, atualizado: new Date().toISOString() }));
  const aberto = run(repo, 'approve', 'curto');
  assert.equal(aberto.codigo, 1);
  assert.match(aberto.json.erro, /plano com caixas abertas: .*A1/);
  writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), '<!doctype html><html><body data-slug="curto"></body></html>');
  const vazio = run(repo, 'approve', 'curto');
  assert.equal(vazio.codigo, 1);
  assert.match(vazio.json.erro, /plano inválido: plano sem fases/);
  writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), curto);
  const marcado = curto.replace(/<code class="status">\[\]<\/code>/g, '<code class="status">[x]</code>');
  writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), marcado.replace('src/pessoas.mjs:10 · run-1', 'src/pessoas.mjs:10 · run-1'));
  assert.deepEqual(pendenciasDoPlano(lerPlano(marcado)), [], 'todas as caixas marcadas têm evidência preenchida');
  writeFileSync(join(repo, 'specs', 'curto', 'SPEC.md'), `<!-- gerado de docs/planos/curto/plano.html em ${hashDoPlano(marcado)}; não edite -->\n# SPEC — Curto\nStatus: approved\nIntent: intent/curto.md\n`);
  const semRubrica = run(repo, 'approve', 'curto');
  assert.equal(semRubrica.json.ok, true, JSON.stringify(semRubrica.json));

  const repoComRubrica = repoPlano();
  const planoComRubrica = curto.replace(/<code class="status">\[\]<\/code>/g, '<code class="status">[x]</code>');
  writeFileSync(join(repoComRubrica, 'docs', 'planos', 'curto', 'plano.html'), planoComRubrica);
  writeFileSync(join(repoComRubrica, 'specs', 'curto', 'SPEC.md'), `<!-- gerado de docs/planos/curto/plano.html em ${hashDoPlano(planoComRubrica)}; não edite -->\n# SPEC — Curto\nStatus: approved\n`);
  const pipelineComRubrica = join(repoComRubrica, 'specs', 'curto', 'pipeline.json');
  writeFileSync(pipelineComRubrica, JSON.stringify({ slug: 'curto', estado: 'aguardando_aprovacao', estagio: 'aprovar', branch: 'feat/curto', base: 'dev', historico: [], estagios: ['build', 'review', 'e2e', 'document'], tentativa_build: 1, atualizado: new Date().toISOString() }));
  const rubricaPlano = join(repoComRubrica, 'specs', 'curto', 'aprovacao.md');
  writeFileSync(rubricaPlano, 'Aprovado com base nas evidências do plano.\n');
  const comRubricaPlano = run(repoComRubrica, 'approve', 'curto', '--rubrica', rubricaPlano);
  assert.equal(comRubricaPlano.json.ok, true, JSON.stringify(comRubricaPlano.json));
  assert.equal(JSON.parse(readFileSync(pipelineComRubrica, 'utf8')).nota_aprovacao, 'Aprovado com base nas evidências do plano.\n');
  const segredoExterno = join(repoComRubrica, 'fora.md');
  writeFileSync(segredoExterno, 'não persistir');
  const negada = run(repoComRubrica, 'approve', 'curto', '--rubrica', segredoExterno);
  assert.equal(negada.codigo, 1);
  assert.match(negada.json.erro, /rubrica deve ser rubrica\.md ou specs/);

  const semPlano = repoPlano({ comPlano: false });
  mkdirSync(join(semPlano, 'specs', 'curto'), { recursive: true });
  writeFileSync(join(semPlano, 'specs', 'curto', 'pipeline.json'), JSON.stringify({ slug: 'curto', estado: 'aguardando_aprovacao', estagio: 'aprovar', branch: 'feat/curto', base: 'dev', historico: [], estagios: ['build', 'review'], tentativa_build: 1, atualizado: new Date().toISOString() }));
  const requerido = run(semPlano, 'approve', 'curto');
  assert.equal(requerido.codigo, 1);
  assert.match(requerido.json.erro, /passe --rubrica/);
  const rubrica = join(semPlano, 'rubrica.md');
  writeFileSync(rubrica, 'Aprovado pelo dono.\n');
  const aprovado = run(semPlano, 'approve', 'curto', '--rubrica', rubrica);
  assert.equal(aprovado.codigo, 0, JSON.stringify(aprovado.json));
  assert.equal(aprovado.json.ok, true);
});

test('init rejeita plano alterado depois de gerar com a instrução C5 exata', () => {
  const repo = repoPlano();
  const gerado = run(repo, 'plano', 'gerar', 'curto');
  assert.equal(gerado.codigo, 0, JSON.stringify(gerado.json));
  writeFileSync(join(repo, 'docs', 'planos', 'curto', 'plano.html'), curto.replace('cadastro simples', 'cadastro revisado'));
  const stage = run(repo, 'init', 'curto');
  assert.equal(stage.codigo, 1);
  assert.equal(stage.json.erro, 'plano mudou depois da última geração: rode "agy-hub plano gerar curto"');
});
