// F7: ADW por tipo de demanda (A7-A10), campos Tipo/Tela e rótulo do estágio reproduzir.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projetoHub } from './projeto-hub.mjs';
import { ADW, adwDoIntent } from '../plugin/hub/lib/pipeline.mjs';
import { promptReproduzir, promptReviewer } from '../plugin/hub/lib/prompts.mjs';
import { decidir } from '../plugin/hub/lib/policy.mjs';

const lerRepo = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('A8: adwDoIntent lê Tipo e Tela do cabeçalho do intent', () => {
  assert.equal(adwDoIntent('# Intent: x\n\nStatus: approved\nSlug: x\nTipo: bug\nTela: não\n\n## Problema\n'), 'bug-sem-tela');
  assert.equal(adwDoIntent('Tipo: bug\nTela: nao\n'), 'bug-sem-tela');
  assert.equal(adwDoIntent('Tipo: bug\nTela: sim\n'), 'bug');
  assert.equal(adwDoIntent('Tipo: bug\n'), 'bug', 'sem Tela: assume que tem tela');
  assert.equal(adwDoIntent('# I\n\nStatus: approved\nTipo: docs\n'), 'docs');
  assert.equal(adwDoIntent('Tipo: hotfix\n'), 'hotfix');
  assert.equal(adwDoIntent('Tipo: Feature\nTela: não\n'), 'feature', 'Tela só vale para bug');
  assert.equal(adwDoIntent('# I\n\nStatus: approved\nSlug: x\n'), 'feature', 'sem Tipo: feature');
  assert.equal(adwDoIntent(''), 'feature');
  assert.equal(adwDoIntent(undefined), 'feature');
  assert.equal(adwDoIntent('Tipo: nada\n'), 'feature', 'tipo desconhecido não vira outro caminho');
  // só o cabeçalho conta: texto do corpo e citação (intent de fora) não escolhem o caminho
  assert.equal(adwDoIntent('# I\n\nStatus: draft\n\n## Problema\nTipo: docs\n'), 'feature');
  assert.equal(adwDoIntent('# I\n\nStatus: draft\n> Tipo: docs\n'), 'feature');
});

test('C1: o ADW de cada tipo', () => {
  assert.deepEqual(ADW.bug, ['reproduzir', 'build', 'review', 'e2e', 'aprovar']);
  assert.deepEqual(ADW['bug-sem-tela'], ['reproduzir', 'build', 'review', 'aprovar']);
  assert.deepEqual(ADW.docs, ['build', 'review', 'aprovar']);
  assert.deepEqual(ADW.feature, ['build', 'review', 'e2e', 'document', 'aprovar']);
  assert.deepEqual(ADW.hotfix, ['build', 'review', 'aprovar']);
});

function projetoComIntent(texto, ...flags) {
  const t = projetoHub({ slug: 'tp', iniciar: false, intent: texto });
  const i = t.hub('init', 'tp', ...flags);
  assert.equal(i.ok, true, JSON.stringify(i));
  return { t, i };
}

test('A9: init escolhe o ADW pelo intent; --adw vence', { timeout: 300000 }, () => {
  const docs = projetoComIntent('# Intent: guia\n\nStatus: approved\nSlug: tp\nTipo: docs\n\n## Problema\nx\n');
  assert.equal(docs.i.adw, 'docs');
  const p = docs.t.p('tp');
  assert.equal(p.adw, 'docs');
  assert.deepEqual(p.estagios, ['build', 'review', 'aprovar']);
  assert.equal(p.estagios.includes('e2e'), false);
  assert.equal(p.estagios.includes('document'), false);
  assert.equal(p.estagio, 'build');

  const bug = projetoComIntent('# Intent: x\n\nStatus: approved\nSlug: tp\nTipo: bug\nTela: não\n');
  assert.equal(bug.t.p('tp').adw, 'bug-sem-tela');
  assert.equal(bug.t.p('tp').estagio, 'reproduzir');

  assert.equal(projetoComIntent('# Intent: x\n\nStatus: approved\nSlug: tp\n').t.p('tp').adw, 'feature');
  assert.equal(projetoComIntent('# Intent: x\n\nStatus: approved\nSlug: tp\nTipo: docs\n', '--adw', 'hotfix').t.p('tp').adw, 'hotfix');
});

test('A10: o reviewer de bug recebe a pergunta da causa; os outros não', () => {
  const o = { slug: 's', wt: '/w', spec: '/s', base: 'b', tarefas: [{ n: 1, resumo: 'r' }], licoes: [], resultado: '/r' };
  const PERGUNTA = /a causa foi corrigida ou só o sintoma\?/;
  assert.match(promptReviewer({ ...o, bug: true }), PERGUNTA);
  assert.match(promptReviewer({ ...o, bug: true, rodada: 2, desde: 'abc', checklist: [{ id: 'K1', dono: 'dev-1', descricao: 'x', estado: 'aberto' }] }), PERGUNTA, 'também na re-revisão');
  assert.doesNotMatch(promptReviewer(o), PERGUNTA);
  assert.doesNotMatch(promptReviewer({ ...o, bug: false }), PERGUNTA);
});

test('promptReproduzir: só o teste, com a ferramenta e a regra de não corrigir', () => {
  const p = promptReproduzir({ slug: 's', wt: '/w', spec: '/s', tarefa: 'corrigir soma', resultado: '/r', gaps: [{ descricao: 'o teste passou na base' }] });
  assert.match(p, /reportar_reproducao/);
  assert.match(p, /NÃO corrija o bug/);
  assert.match(p, /o teste passou na base/);
  assert.match(p, /entregar_resultado/);
  assert.doesNotMatch(promptReproduzir({ slug: 's', wt: '/w', spec: '/s', tarefa: 't', resultado: '/r' }), /não provou o bug/);
});

test('policy: o canal libera reportar_reproducao (a lista do papel é do MCP)', () => {
  const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
  const ctx = { papel: 'dev', cwd: '/w', leitura: ['/r'], escrita: ['/w'], mcp: [], rede: [] };
  for (const titulo of ['MCP Tool batuta__reportar_reproducao', 'reportar_reproducao']) {
    assert.equal(decidir({ toolCall: { kind: 'other', title: titulo }, options: opts }, ctx).decisao, 'permitir', titulo);
  }
  assert.equal(decidir({ toolCall: { kind: 'other', title: 'reportar_qualquer_coisa' }, options: opts }, ctx).decisao, 'negar');
});

test('K1: o Estúdio tem rótulo para o estágio reproduzir nos três idiomas', () => {
  const i18n = lerRepo('plugin/estudio/public/i18n.js');
  assert.equal((i18n.match(/'etapa\.reproduzir':/g) || []).length, 3);
});

test('intent/TEMPLATE.md e os modelos do plano trazem Tipo e Tela', () => {
  assert.match(lerRepo('intent/TEMPLATE.md'), /^Tipo: feature/m);
  assert.match(lerRepo('intent/TEMPLATE.md'), /^Tela: /m);
  assert.equal(adwDoIntent(lerRepo('intent/TEMPLATE.md')), 'feature');
  for (const f of ['curto', 'faseado']) {
    const html = lerRepo(`plugin/skills/planf3/modelos/${f}.html`);
    assert.match(html, /Tipo: \{\{TIPO\}\}/, f);
    assert.match(html, /Tela: \{\{TELA\}\}/, f);
  }
});
