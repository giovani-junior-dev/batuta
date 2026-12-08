import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

test('planf3 declara rotas, localização agy e comportamento de imagens', () => {
  const skill = ler('plugin/skills/planf3/SKILL.md');
  for (const literal of [
    'name: planf3',
    'docs/planos/<slug>/plano.html',
    'docs/planos/<slug>/img/',
    '.agy-sdlc/team.json',
    'planos.imagens',
    'agy-hub plano caminho',
    'disler/planf3',
    'A skill nunca marca caixa',
  ]) assert.ok(skill.includes(literal), `planf3/SKILL.md precisa conter ${literal}`);
  assert.ok(!skill.includes('.claude/sdlc'));
  assert.match(skill, /mantenha sempre os slots de imagem comentados[\s\S]{0,180}planos\.imagens: false/);
  assert.match(skill, /com `true`, o workflow pode preencher esses mesmos slots/);
});

test('workflow de imagens não interpola conteúdo do plano em comandos shell', () => {
  const workflow = ler('plugin/skills/planf3/workflows/image-generation.md');
  assert.match(workflow, /generate_gpt_image\.py - <saida\.png>[\s\S]*< prompt\.txt/);
  assert.match(workflow, /edit_gpt_image\.py - <saida\.png>[\s\S]*< instrucao\.txt/);
  assert.match(workflow, /conteúdo pela entrada padrão/);
  assert.ok(!workflow.includes('"<prompt>"'));
  assert.ok(!workflow.includes('"<instrução>"'));
});

test('planf3 inclui os workflows permitidos, licença e créditos', () => {
  const workflows = readdirSync(new URL('../plugin/skills/planf3/workflows/', import.meta.url)).sort();
  assert.deepEqual(workflows, ['create-plan.md', 'entregue-ao-hub.md', 'image-generation.md', 'update-plan.md', 'update-references.md']);
  const license = ler('plugin/skills/planf3/LICENSE');
  assert.ok(license.includes('MIT License'));
  assert.ok(license.includes('IndyDevDan'));
  const readme = ler('plugin/skills/planf3/README.md');
  assert.ok(readme.includes('disler/planf3'));
  assert.ok(readme.includes('MIT'));
});

test('persona do orquestrador cobre decisões e gatilhos sem ultrapassar 110 linhas', () => {
  const persona = ler('plugin/agents/orquestrador.md');
  assert.ok(persona.includes('## Como você decide'));
  assert.ok(persona.includes('## Gatilhos de skill'));
  assert.ok(persona.trimEnd().split(/\r?\n/).length <= 110);
  for (const regra of [
    'Prefira a menor mudança',
    'Fatias verticais; donos de tarefas paralelas disjuntos.',
    'Exija prova antes de opinião',
    'Pare ao cumprir critérios e verify da SPEC.',
    'Separe bloqueio real de melhoria opcional',
    'Decisão técnica relevante vira ADR curto em `docs/adr/`.',
  ]) assert.ok(persona.includes(regra), `persona precisa manter a regra: ${regra}`);
  for (const nome of ['grilling', 'grill-with-docs', 'domain-modeling', 'codebase-design', 'research', 'prototype', 'diagnosing-bugs', 'writing-for-agents', 'code-review', 'planf3']) {
    assert.ok(persona.includes(nome), `persona precisa citar ${nome}`);
  }
  for (const gatilho of [
    'Entrevistar e esclarecer intent → `grilling`.',
    'Intent que depende do glossário/docs → `grill-with-docs`.',
    'Domínio ou fronteiras de contexto → `domain-modeling`.',
    'Fronteiras, módulos e arquitetura de código → `codebase-design`.',
    'Conhecimento externo que precisa ser pesquisado → `research`.',
    'Dúvida sobre abordagem ou design → `prototype`.',
    'Dividir trabalho em tarefas → `planf3`.',
    'Bug relatado/reprodução difícil → `diagnosing-bugs`.',
    'Escrever ou editar persona/prompt de agente → `writing-for-agents`.',
    'Aprovar demanda grande ou área protegida → `code-review`.',
  ]) assert.ok(persona.includes(gatilho), `persona precisa manter o gatilho: ${gatilho}`);
  assert.ok(persona.includes('docs/adr/'));
});

test('comandos intent/plan apontam para as skills adequadas', () => {
  assert.ok(ler('plugin/commands/intent.md').includes('grilling'));
  assert.ok(ler('plugin/commands/plan.md').includes('agy-sdlc:planf3'));
});

test('skills agy têm os créditos e regras adicionais da SPEC', () => {
  const tdd = ler('plugin/agy-plugin/skills/tdd/SKILL.md');
  for (const literal of ['fatia vertical', 'um teste por vez', 'Matt Pocock', 'MIT']) assert.ok(tdd.includes(literal));
  const bug = ler('plugin/agy-plugin/skills/reproduzir-bug/SKILL.md');
  for (const literal of ['name: reproduzir-bug', 'diagnosing-bugs', 'MIT', 'Matt Pocock']) assert.ok(bug.includes(literal));
  assert.match(bug, /Na base, antes de qualquer correção, escreva o teste de regressão/i);
  assert.ok(!/se não for viável, use script|reprodução de trace|harness mínimo/i.test(bug));
  const revisar = ler('plugin/agy-plugin/skills/revisar-spec/SKILL.md');
  assert.ok(revisar.includes('Padrões do projeto'));
  assert.ok(revisar.includes('Conformidade com a spec'));
});
