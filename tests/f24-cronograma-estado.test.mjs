// F24: o cronograma mostra o estado final (concluido + data de fim) mesmo depois de um bloqueio antigo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gerarCronograma, estadoFinal } from '../plugin/hub/lib/cronograma.mjs';

const t = (m) => new Date(Date.UTC(2026, 11, 1, 12, m)).toISOString();
function repoCom(eventos) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-cron-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'eventos.jsonl'), eventos.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return repo;
}
const linhaDe = (repo, slug, extra) => readFileSync(gerarCronograma(repo, join(repo, 'docs', 'c.md'), extra), 'utf8').split('\n').find((l) => l.startsWith(`| ${slug} |`));

test('F24: bloqueio antigo seguido de aprovação e entrega vira concluido com fim', () => {
  const repo = repoCom([
    { t: t(0), slug: 'n', tipo: 'estagio', estagio: 'build', tentativa: 1, resultado: 'pass', inicio: t(0), fim: t(5) },
    { t: t(6), slug: 'n', tipo: 'estado', estado: 'bloqueado', motivo: 'x' },
    { t: t(10), slug: 'n', tipo: 'estagio', estagio: 'review', tentativa: 1, resultado: 'pass', inicio: t(8), fim: t(10) },
    { t: t(20), slug: 'n', tipo: 'entregue', via: 'merge' },
  ]);
  const l = linhaDe(repo, 'n');
  assert.match(l, /concluido \|$/, l);
  assert.doesNotMatch(l, /—/, l);
});

test('F24: aprovação em curso (extra) conta como concluido', () => {
  const repo = repoCom([{ t: t(0), slug: 'a', tipo: 'estado', estado: 'bloqueado', motivo: 'x' }]);
  const l = linhaDe(repo, 'a', [{ t: t(30), slug: 'a', tipo: 'estagio', estagio: 'aprovar', tentativa: 1, resultado: 'pass', inicio: t(29), fim: t(30) }]);
  assert.match(l, /concluido \|$/, l);
});

test('F24: bloqueado sem nada depois continua bloqueado; trabalho depois do bloqueio é em andamento', () => {
  assert.equal(estadoFinal([{ t: t(0), tipo: 'estado', estado: 'bloqueado' }]).estado, 'bloqueado');
  assert.equal(estadoFinal([{ t: t(0), tipo: 'estado', estado: 'bloqueado' }, { t: t(1), tipo: 'estagio', estagio: 'build', resultado: 'pass' }]).estado, 'em andamento');
  assert.equal(estadoFinal([{ t: t(0), tipo: 'estado', estado: 'concluido' }]).estado, 'concluido');
});

test('F33: demanda com fases: o fim é a aprovação da última fase, não a da fase 1', () => {
  const ap = (m, fim) => ({ t: t(m), slug: 'f', tipo: 'estagio', estagio: 'aprovar', tentativa: 1, resultado: 'pass', inicio: t(m - 1), fim: t(fim ?? m) });
  const repo = repoCom([
    { t: t(0), slug: 'f', tipo: 'estagio', estagio: 'build', tentativa: 1, resultado: 'pass', inicio: t(0), fim: t(5) },
    ap(45), // fase 1 aprovada (06:45 no caso real)
    { t: t(50), slug: 'f', tipo: 'estagio', estagio: 'build', tentativa: 1, resultado: 'pass', inicio: t(46), fim: t(50) }, // fase 2
    ap(131), // última fase aprovada (depois das 08:11)
  ]);
  const l = linhaDe(repo, 'f');
  assert.match(l, /concluido \|$/, l);
  assert.ok(l.includes(new Date(t(131)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })), `fim deve ser o da última fase: ${l}`);
  assert.equal(l.includes('2h 11min'), true, `duração até o fim real: ${l}`);
  const es = [ap(45), { t: t(50), tipo: 'estagio', estagio: 'build', resultado: 'pass' }];
  assert.equal(estadoFinal(es).estado, 'em andamento', 'depois da fase 1, o trabalho da fase 2 não é concluido');
  assert.equal(estadoFinal([ap(45), { t: t(60), tipo: 'estagio', estagio: 'build', resultado: 'pass' }, ap(131)]).fimT, t(131));
});

test('F33: a entrega depois da aprovação é o último fato terminal', () => {
  const es = [{ t: t(10), tipo: 'estagio', estagio: 'aprovar', resultado: 'pass' }, { t: t(40), tipo: 'entregue', via: 'merge' }];
  assert.deepEqual(estadoFinal(es), { estado: 'concluido', fimT: t(40) });
});
