// F14: o diagnóstico do build fica no disco e no evento: a pasta de logs da integração existe, o evento `estagio` traz os gaps
// e o motivo não é cortado antes de ~400 caracteres.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TEAM_PADRAO, transicionar } from '../plugin/hub/lib/pipeline.mjs';
import { suiteDeAceite } from '../plugin/hub/lib/tdd-build.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

test('evento estagio de reprovação do build traz os gaps e o motivo inteiro', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-diag-'));
  try {
    const motivo = `aceite: ${'x'.repeat(340)} fim-do-motivo`;
    const p = { slug: 'x', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 1, historico: [] };
    transicionar(repo, p, TEAM_PADRAO, { resultado: 'fail', inicio: 'a', motivo, gaps: [{ dono: 'dev-1', arquivo: 'src/a.mjs', descricao: 'a suíte de aceite falhou em src/a.mjs' }] });
    const ev = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).find((e) => e.tipo === 'estagio');
    assert.match(ev.motivo, /fim-do-motivo$/);
    assert.equal(ev.gaps.length, 1);
    assert.equal(ev.gaps[0].dono, 'dev-1');
    assert.match(ev.gaps[0].descricao, /suíte de aceite/);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('suíte de aceite cria a pasta do log antes de rodar', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-diag-log-'));
  try {
    const log = join(dir, 'specs', 'x', 'runs', 'build-1', 'integracao', 'aceite.log');
    let achou = null;
    const rodar = async () => { achou = existsSync(join(log, '..')); return { status: 'pass', saida: '# pass 1\n# fail 0\n', duracao_s: 0 }; };
    const r = await suiteDeAceite({ wt: dir, base: 'HEAD', tocados: [], team: { qualidade: { cmd: 'x', pasta: 'tests/aceite' } }, log, rodar, evento: () => {} });
    assert.equal(r, null);
    assert.equal(achou, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
