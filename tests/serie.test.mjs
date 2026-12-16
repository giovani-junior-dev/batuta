// R3: rodadas de ajustes em série. Demanda nova que segue uma concluída há pouco conta na série; da 2ª em diante, o hub
// avisa o dono (evento + caixa) sem barrar o init. Persona, skill aprovar e run.md proíbem abrir rodadas sem fim.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seguimentoDe } from '../plugin/hub/lib/serie.mjs';
import { TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';
import { projetoHub } from './projeto-hub.mjs';

const H = 3600000;
const AQUI = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(AQUI, '..', 'plugin');

function repoCom(demandas) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-serie-'));
  for (const [slug, p, intent = null] of demandas) {
    mkdirSync(join(repo, 'specs', slug), { recursive: true });
    writeFileSync(join(repo, 'specs', slug, 'SPEC.md'), '# SPEC\n');
    if (intent) { mkdirSync(join(repo, 'intent'), { recursive: true }); writeFileSync(join(repo, 'intent', `${slug}.md`), intent); }
    if (p) writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({ slug, ...p }));
  }
  return repo;
}

const AGORA = Date.parse('2026-12-04T12:00:00Z');
const em = (h) => new Date(AGORA - h * H).toISOString();
const intent = (titulo, extra = '') => `# Intent: ${titulo}\n\nStatus: approved\n${extra}\n## Problema\nx\n`;

test('A3: marcador "Corrige: <slug>" conta, na janela e com a demanda concluída; citação solta e "Depende de" não', () => {
  const repo = repoCom([
    ['nits', { estado: 'concluido', atualizado: em(3) }, intent('Títulos e tabelas')],
    ['velha', { estado: 'concluido', atualizado: em(30) }, intent('Velha')],
    ['aberta', { estado: 'rodando', atualizado: em(1) }, intent('Aberta')],
    ['marcada', null, intent('Ajustes', 'Corrige: nits\n')],
    ['marcada-crase', null, intent('Ajustes', 'Corrige: `nits`\n')],
    ['citada', null, intent('Outra coisa', 'Isto usa a tela que nits mexeu.\nDepende de: nits\n')],
    ['fora', null, intent('Ajustes', 'Corrige: velha\n')],
    ['naoconcluida', null, intent('Ajustes', 'Corrige: aberta\n')],
  ]);
  assert.deepEqual(seguimentoDe(repo, 'marcada', TEAM_PADRAO, AGORA), { de: 'nits', serie: 1 });
  assert.deepEqual(seguimentoDe(repo, 'marcada-crase', TEAM_PADRAO, AGORA), { de: 'nits', serie: 1 });
  assert.equal(seguimentoDe(repo, 'citada', TEAM_PADRAO, AGORA), null, 'citação e Depende de não contam');
  assert.equal(seguimentoDe(repo, 'fora', TEAM_PADRAO, AGORA), null, 'fora da janela');
  assert.equal(seguimentoDe(repo, 'naoconcluida', TEAM_PADRAO, AGORA), null);
  assert.deepEqual(seguimentoDe(repo, 'fora', { ...TEAM_PADRAO, revisao: { ...TEAM_PADRAO.revisao, janela_serie_h: 48 } }, AGORA), { de: 'velha', serie: 1 });
});

test('A3: "-N" (1 a 9) só conta com o mesmo intent de origem; cadeia planejada e fix-404 depois de fix-500 não', () => {
  const repo = repoCom([
    ['nits', { estado: 'concluido', atualizado: em(3) }, intent('Títulos e tabelas')],
    ['nits-2', { estado: 'concluido', atualizado: em(1), serie: 1, seguimento_de: 'nits' }], // sem intent próprio: o de origem
    ['nits-3', null, intent('Títulos e tabelas')],
    ['etapa-1', { estado: 'concluido', atualizado: em(2) }, intent('Etapa 1: cadastro')],
    ['etapa-2', { estado: 'concluido', atualizado: em(1) }, intent('Etapa 2: listagem', 'Depende de: etapa-1\n')],
    ['etapa-3', null, intent('Etapa 3: relatório', 'Depende de: etapa-2\n')],
    ['fix-500', { estado: 'concluido', atualizado: em(1) }, intent('Erro 500 no login')],
    ['fix-404', null, intent('Erro 404 na busca')],
    ['fix-12', null, intent('Erro 500 no login')],
  ]);
  assert.deepEqual(seguimentoDe(repo, 'nits-3', TEAM_PADRAO, AGORA), { de: 'nits-2', serie: 2 }, 'caso real alerta');
  assert.equal(seguimentoDe(repo, 'etapa-3', TEAM_PADRAO, AGORA), null, 'cadeia planejada não alerta');
  assert.equal(seguimentoDe(repo, 'etapa-2', TEAM_PADRAO, AGORA), null);
  assert.equal(seguimentoDe(repo, 'fix-404', TEAM_PADRAO, AGORA), null, 'fix-404 depois de fix-500 não');
  assert.equal(seguimentoDe(repo, 'fix-12', TEAM_PADRAO, AGORA), null, 'N acima de 9 não é rodada');
  assert.equal(seguimentoDe(repo, 'nitsx', TEAM_PADRAO, AGORA), null);
});

test('init: 2ª rodada de ajustes em série avisa o dono (evento, caixa, saída do init) sem barrar', { timeout: 120000 }, () => {
  const t = projetoHub({ slug: 'nits', intent: intent('Títulos e tabelas') });
  const concluir = (s) => { const p = t.p(s); t.gravarP({ ...p, estado: 'concluido', estagio: 'fim' }, s); };
  concluir('nits');
  t.demanda('nits-2');
  const i2 = t.hub('init', 'nits-2', '--adw', 'hotfix');
  assert.equal(i2.ok, true, JSON.stringify(i2));
  assert.equal(i2.serie, 1); assert.equal(i2.precisa_do_dono, undefined);
  assert.equal(t.p('nits-2').seguimento_de, 'nits');
  assert.equal(itensDoProjeto(t.repo).some((i) => i.tipo === 'rodadas_serie'), false);
  concluir('nits-2');
  t.demanda('nits-3', { intentTexto: intent('Ajustes do code-review', 'Corrige: nits-2\n') });
  const i3 = t.hub('init', 'nits-3', '--adw', 'hotfix');
  assert.equal(i3.ok, true, 'não barra');
  assert.equal(i3.serie, 2);
  assert.match(i3.precisa_do_dono, /rodadas de ajustes em série: 2/);
  assert.equal(t.p('nits-3').serie, 2);
  assert.ok(t.eventos().some((e) => e.tipo === 'rodadas_em_serie' && e.slug === 'nits-3' && e.serie === 2 && e.de === 'nits-2'));
  const it = itensDoProjeto(t.repo).find((i) => i.tipo === 'rodadas_serie');
  assert.ok(it); assert.equal(it.gravidade, 'alta'); assert.equal(it.slug, 'nits-3');
  assert.match(it.titulo, /rodadas de ajustes em série: 2/);
});

test('persona, skill aprovar e run.md: gate pela rubrica, sem code-review extra, achado novo vai ao backlog, no máximo uma correção', () => {
  const ler = (...p) => readFileSync(join(PLUGIN, ...p), 'utf8');
  const orq = ler('agents', 'orquestrador.md');
  const apr = ler('skills', 'aprovar', 'SKILL.md');
  const run = ler('procedimentos', 'run.md');
  for (const [nome, txt] of [['orquestrador', orq], ['aprovar', apr], ['run', run]]) {
    assert.match(txt, /rubrica-revisao\.md/, nome);
    assert.match(txt, /nunca abre demanda nova/i, nome);
    assert.match(txt, /Corrige: <slug>/, nome);
    assert.match(txt, /docs\/bugs\.md/, nome);
    assert.match(txt, /sugestoes\.json/, nome);
  }
  for (const txt of [orq, apr]) {
    assert.match(txt, /não rode (?:uma )?revis(?:ão|ões) (?:de código )?extra/i);
    assert.match(txt, /no máximo uma demanda de correção/i);
    assert.match(txt, /OK do dono/);
  }
  assert.match(orq, /rodadas de ajustes em série/);
  assert.match(orq, /teto de rodadas/);
  assert.doesNotMatch(apr, /Um caso que o tester não cobriu/);
  assert.match(run, /corpo da PR/);
  const rev = ler('agy-plugin', 'agents', 'sdlc-reviewer.md');
  assert.match(rev, /sugestoes/); assert.match(rev, /checklist/); assert.match(rev, /Re-review/i);
  assert.match(rev, /bloco ```json```/);
});

test('PR da entrega: o corpo traz a rubrica da revisão quando ela existe (mascarada)', async () => {
  const { corpoDaPr } = await import('../plugin/hub/lib/entrega.mjs');
  const repo = repoCom([['s', null]]);
  const p = { slug: 's', estagios: ['build', 'review', 'aprovar'] };
  assert.doesNotMatch(corpoDaPr(repo, p), /Rubrica/);
  writeFileSync(join(repo, 'specs', 's', 'rubrica-revisao.md'), '# Rubrica da revisão — s (rodada 2)\n\n## Checklist\n- K1 · feito · [dev-1] x token=ghp_abcdefghijklmnop\n');
  const c = corpoDaPr(repo, p);
  assert.match(c, /Estágios aprovados: build → review → aprovar/);
  assert.match(c, /K1 · feito/);
  assert.doesNotMatch(c, /ghp_abcdefghijklmnop/);
});

test('M6: init junta os precisa_do_dono da série e da área protegida', { timeout: 120000 }, () => {
  const t = projetoHub({ slug: 'nits', intent: intent('Títulos e tabelas') });
  const concluir = (s) => { const p = t.p(s); t.gravarP({ ...p, estado: 'concluido', estagio: 'fim' }, s); };
  concluir('nits');
  t.demanda('nits-2');
  t.hub('init', 'nits-2', '--adw', 'hotfix');
  concluir('nits-2');
  t.demanda('nits-3', { texto: '# SPEC\n\n## Arquivos e donos\n| arquivo | dono |\n|---|---|\n| AGENTS.md | dev-1 |\n', intentTexto: intent('Ajustes', 'Corrige: nits-2\n') });
  const i3 = t.hub('init', 'nits-3', '--adw', 'hotfix');
  assert.equal(i3.ok, true, JSON.stringify(i3));
  assert.match(i3.precisa_do_dono, /área protegida/);
  assert.match(i3.precisa_do_dono, /rodadas de ajustes em série: 2/);
  assert.match(i3.precisa_do_dono, /; /);
});

test('B1: a PR é criada com --body-file (arquivo temporário apagado depois), não com --body', async () => {
  const { abrirPr } = await import('../plugin/hub/lib/entrega.mjs');
  const repo = repoCom([['s', null]]);
  writeFileSync(join(repo, 'specs', 's', 'rubrica-revisao.md'), '# Rubrica\n- K1 · feito · `x` $(rm -rf /) "aspas"\n');
  const dir = mkdtempSync(join(tmpdir(), 'agy-ghb-'));
  const gh = join(dir, 'gh.cjs');
  writeFileSync(gh, `const fs=require('fs');const a=process.argv.slice(2);const i=a.indexOf('--body-file');fs.writeFileSync(process.env.GH_LOG,JSON.stringify({a,corpo:i>=0?fs.readFileSync(a[i+1],'utf8'):null,arq:i>=0?a[i+1]:null}));console.log('https://github.com/o/r/pull/7');`);
  const antes = { bin: process.env.AGY_SDLC_GH_BIN, log: process.env.GH_LOG };
  process.env.AGY_SDLC_GH_BIN = `${process.execPath}|${gh}`; process.env.GH_LOG = join(dir, 'log.json');
  try {
    const pr = abrirPr(repo, { slug: 's', branch: 'feat/s', estagios: ['build', 'review'] }, 'dev');
    assert.deepEqual(pr, { url: 'https://github.com/o/r/pull/7', number: 7 });
    const log = JSON.parse(readFileSync(join(dir, 'log.json'), 'utf8'));
    assert.equal(log.a.includes('--body'), false);
    assert.match(log.corpo, /K1 · feito · `x` \$\(rm -rf \/\) "aspas"/);
    const { existsSync } = await import('node:fs');
    assert.equal(existsSync(log.arq), false, 'arquivo temporário apagado');
  } finally {
    if (antes.bin === undefined) delete process.env.AGY_SDLC_GH_BIN; else process.env.AGY_SDLC_GH_BIN = antes.bin;
    if (antes.log === undefined) delete process.env.GH_LOG; else process.env.GH_LOG = antes.log;
  }
});

test('B5: marcador Corrige em negrito, com crase e com texto depois', async () => {
  const { marcadorCorrige } = await import('../plugin/hub/lib/serie.mjs');
  for (const [t, s] of [['**Corrige:** nits-2', 'nits-2'], ['Corrige: nits-2 (títulos que sobraram)', 'nits-2'], ['- Corrige: `nits`', 'nits'], ['Corrige: nits', 'nits'], ['**Corrige**: nits', 'nits'], ['> Corrige: "nits-3" — ajustes', 'nits-3']]) assert.equal(marcadorCorrige(`# Intent: x\n\n${t}\n`), s, t);
  for (const t of ['Não corrige: nits', 'Isto corrige: nits', 'Corrige:']) assert.equal(marcadorCorrige(t), null, t);
});

test('resíduo: "Corrige: specs/a" pega o último segmento do caminho', async () => {
  const { marcadorCorrige } = await import('../plugin/hub/lib/serie.mjs');
  assert.equal(marcadorCorrige('Corrige: specs/a'), 'a');
  assert.equal(marcadorCorrige('Corrige: `specs/nits-2/`'), 'nits-2');
  assert.equal(marcadorCorrige('Corrige: specs\\nits'), 'nits');
  assert.equal(marcadorCorrige('Corrige: nits-2 (títulos)'), 'nits-2');
});
