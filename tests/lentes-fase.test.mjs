// F16: as lentes de revisão recebem a fase, os critérios dela, a orientação e a lista real de arquivos por dono.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arquivosDaTarefa, promptLente } from '../plugin/hub/lib/prompts.mjs';

const tarefas = [
  { n: 1, resumo: '<!-- gerado de docs/planos/x/plano.html em abc; não edite -->', texto: '<!-- gerado de x; não edite -->\n# Tarefa\nArquivos seus (só estes): src/a.mjs (novo), tests/a.test.mjs, `src/db/`\n' },
  { n: 2, resumo: '# Tarefa dev-2', texto: '# Tarefa dev-2\nsem lista\n' },
];
const base = { slug: 'x', wt: '/w', spec: 'SPEC.md', base: 'main', tarefas, licoes: [], resultado: 'r' };
const plano = { fases: [{ n: 1, itens: [{ tipo: 'tarefa', dono: 'dev-2', arquivos: ['src/b.mjs'] }] }] };

test('lente numa fase 1 cita a fase, só os critérios dela, a orientação e os arquivos por dono', () => {
  const p = promptLente('testes', { ...base, fase: 1, plano, orientacao: 'Use node:test', criteriosPlano: [{ id: 'A1', texto: 'cria o link' }] });
  assert.match(p, /fase 1 do plano/);
  assert.match(p, /A1 — cria o link/);
  assert.doesNotMatch(p, /A2|A3/);
  assert.match(p, /fase futura[\s\S]*NÃO conta como gap/);
  assert.match(p, /Orientação do orquestrador\nUse node:test/);
  assert.match(p, /- dev-1: src\/a\.mjs, tests\/a\.test\.mjs, src\/db\//);
  assert.match(p, /- dev-2: src\/b\.mjs/);
  assert.doesNotMatch(p, /gerado de/);
});

test('sem fases o prompt da lente não ganha a seção de fase', () => {
  const p = promptLente('seguranca', base);
  assert.doesNotMatch(p, /fase futura|Fase \d do plano/);
  assert.match(p, /- dev-1: src\/a\.mjs/);
});

test('arquivosDaTarefa tira anotações e crases', () => {
  assert.deepEqual(arquivosDaTarefa('Arquivos seus: a.mjs (novo, D-1), `b/`, src/app/(auth)/p.tsx'), ['a.mjs', 'b/', 'src/app/(auth)/p.tsx']);
  assert.deepEqual(arquivosDaTarefa('nada'), []);
});
