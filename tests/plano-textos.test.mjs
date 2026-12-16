import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

test('planf3 aponta para os dois modelos e define a regra curto versus faseado', () => {
  const skill = ler('plugin/skills/planf3/SKILL.md');
  assert.ok(skill.includes('modelos/curto.html'));
  assert.ok(skill.includes('modelos/faseado.html'));
  assert.match(skill, /curto\.html` para até 1 dev e cerca de 300 linhas[\s\S]*faseado\.html` para o restante/);
});

test('modelos curto e faseado preservam o contrato literal de marcação do plano', () => {
  for (const arquivo of ['curto.html', 'faseado.html']) {
    const modelo = ler(`plugin/skills/planf3/modelos/${arquivo}`);
    for (const literal of [
      '<body data-slug="{{SLUG}}" data-intent="intent/{{SLUG}}.md">',
      '<div class="phase" data-fase="1" data-status="draft">',
      '<li data-id="T1.1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="{{',
      '<li data-id="A1" data-tipo="aceite" data-prova="teste">',
      '<li data-id="V1" data-tipo="validacao" data-por="verify">',
      '<code class="status">[]</code>',
      '<span class="evid" data-run="{{',
      '<section id="contrato">',
      '<section id="nao-fazer">',
      '<section id="objetivo">',
      '<section id="comportamento">',
    ]) assert.ok(modelo.includes(literal), `${arquivo} precisa conter ${literal}`);

    const fases = [...modelo.matchAll(/<div class="phase"[\s\S]*?<\/div>/g)].map(([fase]) => fase);
    const itens = fases.flatMap((fase) => [...fase.matchAll(/<li\b[\s\S]*?<\/li>/g)].map(([item]) => item));
    assert.ok(itens.length > 0, `${arquivo} precisa ter itens marcáveis`);
    for (const item of itens) {
      assert.match(item, /<code class="status">\[\]<\/code>/, `${arquivo}: cada item deve conter seu status`);
      assert.match(item, /<span class="evid" data-run="\{\{/, `${arquivo}: cada item deve conter sua evidência dentro do li`);
    }
  }
});

test('comando plan manda gerar plano, SPEC e tarefas pelo hub após usar planf3', () => {
  const comando = ler('plugin/procedimentos/plan.md');
  assert.ok(comando.includes('agy-sdlc:planf3'));
  assert.ok(comando.includes('agy-hub plano gerar <slug>'));
  assert.match(comando, /data-status="approved"[\s\S]*agy-hub plano gerar <slug>/);
  assert.doesNotMatch(comando, /grave `Status: approved` na SPEC|grave `Status: approved \(modo ausente, orquestrador\)`/);
  assert.match(comando, /Modo ausente ligado[\s\S]*data-status="approved"[\s\S]*agy-hub plano gerar <slug>/);
});

test('planejar-spec redireciona integralmente para planf3 em uma linha', () => {
  const skill = ler('plugin/skills/planejar-spec/SKILL.md').trimEnd();
  assert.equal(skill.split(/\r?\n/).length, 1);
  assert.match(skill, /planf3/);
});

test('aprovar exige evidência que se sustenta para cada caixa marcada no plano', () => {
  const skill = ler('plugin/skills/aprovar/SKILL.md');
  assert.ok(skill.includes('Conferir no plano.html que cada [x] tem evidência que se sustenta'));
});
