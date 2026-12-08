// F9: o Estúdio mostra as demandas em voo lado a lado, com estágio e agentes. A6 da SPEC.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { demandas, demandasEmVoo } from '../plugin/estudio/modelo.mjs';

const PUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'estudio', 'public');
const repoNovo = (team = {}) => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-vagas-est-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
};
const demanda = (repo, slug, p, devs = 0) => {
  mkdirSync(join(repo, 'specs', slug, 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({ slug, estado: 'rodando', estagio: 'build', tentativa_build: 1, atualizado: '2026-12-08T10:00:00.000Z', ...p }));
  for (let i = 1; i <= devs; i++) writeFileSync(join(repo, 'specs', slug, 'tarefas', `dev-${i}.md`), '# dev\n');
};
const travaViva = (repo, slug) => writeFileSync(join(repo, 'specs', slug, '.lock'), JSON.stringify({ pid: process.pid, inicio: Date.now() }));

test('A6: o modelo lista 2 demandas em voo com estágio e agentes', () => {
  const repo = repoNovo({ max_paralelo: 3 });
  demanda(repo, 'a', { estagio: 'build', atualizado: '2026-12-08T11:00:00.000Z' }, 2); travaViva(repo, 'a');
  demanda(repo, 'b', { estagio: 'review', atualizado: '2026-12-08T10:30:00.000Z' }, 1); travaViva(repo, 'b');
  demanda(repo, 'c', { estado: 'concluido', estagio: 'fim' });
  demanda(repo, 'd', { estado: 'aguardando_aprovacao', estagio: 'aprovar', atualizado: '2026-12-08T09:00:00.000Z' });
  const voo = demandasEmVoo(repo);
  assert.deepEqual(voo.map((d) => [d.slug, d.estagio, d.agentes]), [['a', 'build', 2], ['b', 'review', 1], ['d', 'aprovar', 0]]);
  assert.equal(demandas(repo).find((d) => d.slug === 'c').emVoo, false);
});

test('agentes: stage sem trava viva (morto) não conta', () => {
  const repo = repoNovo();
  demanda(repo, 'a', { estagio: 'build' }, 2);
  writeFileSync(join(repo, 'specs', 'a', '.lock'), JSON.stringify({ pid: 2147483646, inicio: Date.now() }));
  assert.equal(demandas(repo)[0].agentes, 0);
  assert.equal(demandas(repo)[0].emVoo, true);
});

test('tela: o painel de demandas tem o grupo "em voo" e os textos existem em pt, en e es', () => {
  const js = readFileSync(join(PUB, 'estudio.js'), 'utf8');
  assert.match(js, /t\('dem\.emVoo'\)/);
  assert.match(js, /t\('dem\.agentes'\)/);
  const i18n = readFileSync(join(PUB, 'i18n.js'), 'utf8');
  assert.equal([...i18n.matchAll(/'dem\.emVoo':/g)].length, 3);
  assert.equal([...i18n.matchAll(/'dem\.agentes':/g)].length, 3);
  assert.doesNotThrow(() => new vm.Script(js));
});
