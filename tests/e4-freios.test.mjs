// E4/E1 A11: "3 demandas bloqueadas" avisa (alerta e caixa) em vez de pausar a fábrica; "pausa" volta ao freio de antes.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { barrarInicio, bloqueiosSeguidos, conferirBloqueios, lerBloqueiosAviso, lerPausa, retomarFreios, slugsBloqueados } from '../plugin/hub/lib/freios.mjs';
import { lerTeam, TEAM_PADRAO } from '../plugin/hub/lib/pipeline.mjs';
import { itensDoProjeto } from '../plugin/hub/lib/caixa.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const DIA = new Date(2026, 11, 8, 12, 0, 0).getTime();
const pasta = (team = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-e4-freios-'));
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return dir;
};
const eventos = (dir) => lerJsonl(join(dir, '.agy-sdlc', 'eventos.jsonl'));
const grava = (dir, ...linhas) => writeFileSync(join(dir, '.agy-sdlc', 'eventos.jsonl'), [...eventos(dir), ...linhas].map((l) => JSON.stringify(l)).join('\n') + '\n');
const e = (slug, estado, extra = {}) => ({ tipo: 'estado', slug, estado, ...extra });

test('A11: o padrão do freio de bloqueios é avisar', () => {
  assert.equal(TEAM_PADRAO.freios.bloqueios, 'aviso');
  assert.equal(lerTeam(pasta()).freios.bloqueios, 'aviso');
  assert.equal(lerTeam(pasta({ freios: { bloqueios: 'pausa' } })).freios.bloqueios, 'pausa');
});

test('A11: 3 bloqueadas avisam uma vez, sem pausa; a fábrica segue (barrarInicio livre)', () => {
  const dir = pasta();
  grava(dir, e('a', 'bloqueado'), e('b', 'esgotado'), e('c', 'bloqueado'));
  assert.deepEqual(slugsBloqueados(dir), ['a', 'b', 'c']);
  assert.equal(conferirBloqueios(dir, DIA), false, 'não pausou');
  assert.equal(lerPausa(dir, DIA), null);
  assert.equal(barrarInicio(dir, lerTeam(dir), 'stage', DIA), null);
  assert.equal(barrarInicio(dir, lerTeam(dir), 'init', DIA), null);
  assert.equal(eventos(dir).filter((x) => x.tipo === 'bloqueios_aviso').length, 1);
  assert.equal(lerBloqueiosAviso(dir).n, 3);
  assert.ok(lerJsonl(join(dir, '.agy-sdlc', 'alertas.jsonl')).some((a) => a.codigo === 'bloqueios'), 'alerta registrado');
  conferirBloqueios(dir, DIA + 1000);
  assert.equal(eventos(dir).filter((x) => x.tipo === 'bloqueios_aviso').length, 1, 'a mesma sequência não avisa de novo');
  // a 4ª demanda muda a sequência: avisa de novo
  grava(dir, e('d', 'bloqueado'));
  conferirBloqueios(dir, DIA + 2000);
  assert.equal(eventos(dir).filter((x) => x.tipo === 'bloqueios_aviso').length, 2);
  // push e caixa: item de gravidade alta, fora dos que o vigia já cobre
  const item = itensDoProjeto(dir, DIA + 3000).find((i) => i.tipo === 'bloqueios_aviso');
  assert.ok(item, 'a caixa mostra o aviso');
  assert.equal(item.gravidade, 'alta');
  // o retomar do dono apaga o aviso
  retomarFreios(dir);
  assert.equal(lerBloqueiosAviso(dir), null);
  assert.equal(bloqueiosSeguidos(dir), 0);
});

test('A11: freios.bloqueios "pausa" pausa como antes', () => {
  const dir = pasta({ freios: { bloqueios: 'pausa' } });
  grava(dir, e('a', 'bloqueado'), e('b', 'esgotado'), e('c', 'bloqueado'));
  assert.equal(conferirBloqueios(dir, DIA), true);
  assert.ok(lerPausa(dir, DIA)?.tudo);
  assert.equal(eventos(dir).filter((x) => x.tipo === 'bloqueios_aviso').length, 0);
});

test('A17: pedido de conta de teste não conta nos bloqueios seguidos', () => {
  const dir = pasta();
  grava(dir, e('a', 'bloqueado'), e('b', 'bloqueado', { pedido_conta: true }), e('c', 'bloqueado'));
  assert.deepEqual(slugsBloqueados(dir), ['c'], 'b não é bloqueio; a sequência recomeça depois dele');
  assert.equal(conferirBloqueios(dir, DIA), false);
  assert.equal(eventos(dir).filter((x) => x.tipo === 'bloqueios_aviso').length, 0);
});
