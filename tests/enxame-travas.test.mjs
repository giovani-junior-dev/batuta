// Travas do enxame vistas numa VPS (crm-farma): conflito entre devs que repetia o build sem rodar ninguém, dev bloqueado que
// matava a fase e arquivo sujo do preparo que entrava no commit da fase.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, projetoHub } from './projeto-hub.mjs';
import { projetoEnxame } from './projeto-enxame.mjs';

test('conflito ao atualizar o dev com a integração: o dev recomeça da integração e roda (nada de build que falha sem agente)', { timeout: 300000 }, () => {
  const t = projetoHub({ cenario: { mesmo_arquivo: 'comum.txt' } });
  const b1 = t.hub('stage', 'todo');
  assert.equal(b1.resultado, 'fail', JSON.stringify(b1));
  assert.match(b1.motivo, /conflito ao integrar/);
  assert.deepEqual(t.p().gaps_pendentes.map((g) => g.dono), ['dev-2']);
  const b2 = t.hub('stage', 'todo');
  assert.equal(t.fake()['dev-2'], 2, `o dev-2 rodou de novo: ${JSON.stringify(t.fake())}`);
  assert.equal(b2.resultado, 'pass', JSON.stringify(b2));
  assert.equal(readFileSync(join(t.integ, 'comum.txt'), 'utf8').trim(), 'dev-2 vez 2', 'a entrega refeita do dev-2 entrou na integração');
  assert.ok(t.eventos().some((e) => e.tipo === 'dev_recomecou' && e.agente === 'dev-2'), 'o hub registra o recomeço');
});

test('E4 dev da fase bloqueado: o gerente destrava na integração e a fase segue (não para a mãe)', { timeout: 900000 }, () => {
  const t = projetoEnxame({
    fases: [{ id: 'a', arquivos: 'src/a/', devs: 2 }, { id: 'b', arquivos: 'src/b/', devs: 1 }],
    cenario: { dev_arquivo_por_fase: true, bloquear_dev2_vezes: 1, gerente: { cutucar_apos_s: 999 } },
  });
  const r = t.rodar('stage', t.mae);
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.ok(t.fake().gerente_destravar >= 1, `o gerente foi chamado para destravar: ${JSON.stringify(t.fake())}`);
  const ev = t.eventos().filter((e) => e.slug === `${t.mae}--a` && e.tipo === 'gerente' && e.modo === 'destravar');
  assert.ok(ev.some((e) => e.ok), 'sessão de destrave ok');
  const arquivos = git(t.repo, 'ls-tree', '-r', '--name-only', `feat/${t.mae}`).split('\n');
  for (const n of [1, 2]) assert.ok(arquivos.includes(`arquivo-${t.mae}--a-dev-${n}.txt`), `dev-${n} da fase a entrou na mãe`);
});

test('E4 dev bloqueado e gerente que não destrava: a fase para com o pedido de replanejar ao orquestrador', { timeout: 900000 }, () => {
  const t = projetoEnxame({
    fases: [{ id: 'a', arquivos: 'src/a/', devs: 2 }, { id: 'b', arquivos: 'src/b/', devs: 1 }],
    cenario: { dev_arquivo_por_fase: true, bloquear_dev2_vezes: 1, gerente: { cutucar_apos_s: 999, destravar: 'bloqueado' } },
  });
  const r = t.rodar('stage', t.mae);
  assert.equal(r.resultado, 'erro', JSON.stringify(r));
  assert.match(r.motivo, /dev-2 bloqueado/);
  assert.match(r.motivo, /replaneje/);
  // o trabalho do dev-1 da fase não se perdeu: entrou na integração da fase
  const arquivos = git(t.repo, 'ls-tree', '-r', '--name-only', `feat/${t.mae}--a`).split('\n');
  assert.ok(arquivos.includes(`arquivo-${t.mae}--a-dev-1.txt`), arquivos.join(','));
});

test('E4 arquivo que o preparo suja (rastreado) não entra no commit da fase nem no do dev', { timeout: 900000 }, () => {
  const t = projetoEnxame({
    fases: [{ id: 'a', arquivos: 'src/a/', devs: 1 }, { id: 'b', arquivos: 'src/b/', devs: 1 }],
    cenario: { dev_arquivo_por_fase: true, gerente: { cutucar_apos_s: 999 } },
    time: { preparar: { cmd: 'node preparo-fixture.mjs' } },
    iniciar: false,
  });
  git(t.repo, 'checkout', 'dev');
  mkdirSync(join(t.repo, '.reversa'), { recursive: true });
  writeFileSync(join(t.repo, '.reversa', 'reversa-config.json'), '{"original":true}\n');
  writeFileSync(join(t.repo, 'preparo-fixture.mjs'), "import { writeFileSync } from 'node:fs';\nwriteFileSync('.reversa/reversa-config.json', '{\"sujo\":true}\\n');\n");
  git(t.repo, 'add', '.reversa/reversa-config.json', 'preparo-fixture.mjs'); git(t.repo, 'commit', '-q', '-m', 'reversa');
  git(t.repo, 'checkout', 'main');
  assert.equal(t.hub('init', t.mae).ok, true);
  const r = t.rodar('stage', t.mae);
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  for (const b of [`feat/${t.mae}`, `feat/${t.mae}--a`, `feat/${t.mae}--a--dev-1`]) {
    assert.equal(git(t.repo, 'show', `${b}:.reversa/reversa-config.json`), '{"original":true}', `${b} ficou com o arquivo original`);
  }
});
