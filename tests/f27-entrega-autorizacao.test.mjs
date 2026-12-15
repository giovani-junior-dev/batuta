// F27: a mensagem da recusa diz o que falta, e o plano aprovado com hash do hub vale como autorização.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gates } from '../plugin/hub/lib/entrega.mjs';
import { planoAprovadoComHash, registrarHashDoPlano, arquivoDoPlano } from '../plugin/hub/lib/plano.mjs';

const html = (status) => `<html><body data-slug="x"><h1>x</h1>
<div class="phase" data-fase="1" data-status="${status}"><h2>F1</h2><ul><li data-id="T1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="a"><code class="status">[]</code> t <span class="evid" data-run=""></span></li></ul></div>
</body></html>`;
function repoComPlano(status) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-f27-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'planos', 'x'), { recursive: true });
  writeFileSync(arquivoDoPlano(repo, 'x'), html(status));
  return repo;
}

test('F27: a recusa cita o arquivo, a marca e as duas saídas', () => {
  const p = { slug: 'nucleo', estado: 'concluido', estagios: [], historico: [] };
  const msg = gates(p, { base: 'dev', plano: false }).find((f) => /sem autorização/.test(f));
  assert.match(msg, /specs\/nucleo\/SPEC\.md/);
  assert.match(msg, /Status: approved/);
  assert.match(msg, /docs\/planos\/nucleo\/plano\.html/);
  assert.match(msg, /data-status="approved"/);
  assert.match(msg, /--confirmado/);
});

test('F27: plano com todas as fases approved e hash do hub intacto é autorização', () => {
  const repo = repoComPlano('approved');
  assert.equal(planoAprovadoComHash(repo, 'x'), false, 'sem hash registrado não vale');
  registrarHashDoPlano(repo, 'x');
  assert.equal(planoAprovadoComHash(repo, 'x'), true);
  writeFileSync(arquivoDoPlano(repo, 'x'), html('approved') + '<!-- mexido -->');
  assert.equal(planoAprovadoComHash(repo, 'x'), false, 'plano mexido por fora não vale');
});

test('F27: plano com fase em rascunho não é autorização', () => {
  const repo = repoComPlano('draft');
  registrarHashDoPlano(repo, 'x');
  assert.equal(planoAprovadoComHash(repo, 'x'), false);
});
