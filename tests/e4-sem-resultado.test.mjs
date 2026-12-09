// E4/E1 A5–A6: agente que termina sem resultado.json não bloqueia: cobrança com o caminho, relançamento com a sessão retomada.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cobrancaEntrega, pedidoDeResultado } from '../plugin/hub/lib/canal.mjs';
import { projetoHub } from './projeto-hub.mjs';

test('A5: a cobrança e o pedido de resultado citam o caminho do arquivo', () => {
  assert.match(cobrancaEntrega('ausente', '/x/resultado.json'), /grave o arquivo abaixo \(resultado\.json\):\n\/x\/resultado\.json/i);
  assert.doesNotMatch(cobrancaEntrega('ausente'), /arquivo abaixo/);
  assert.match(pedidoDeResultado('/y/resultado.json'), /Grave o arquivo abaixo \(resultado\.json\):\n\/y\/resultado\.json/);
});

test('A5: dev sem resultado.json é cobrado e relançado com a sessão retomada; a demanda segue sem infra', { timeout: 180000 }, () => {
  const t = projetoHub({ adw: 'hotfix', cenario: { parar_apos_editar: 'mudo' } });
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  const f = t.fake();
  assert.ok((f.cobranca_entrega || 0) >= 2, 'os dois devs foram cobrados dentro da sessão');
  assert.ok((f.load || 0) >= 2, `os dois devs foram relançados com session/load (${JSON.stringify(f)})`);
  const infra = t.eventos().filter((e) => e.tipo === 'infra' && e.fase === 'sem_resultado');
  assert.equal(infra.length, 2, 'uma queda por dev');
  assert.ok(!t.eventos().some((e) => e.tipo === 'estado' && e.estado === 'aguardando_infra'));
  // o relançamento usou o pedido curto, na sessão reaberta
  const prompts = readdirSync(t.run()).filter((d) => /^build-1[b-z]$/.test(d)).flatMap((d) => [1, 2].map((n) => join(t.run(d, `dev-${n}`), 'prompt.md')).filter(existsSync)).map((f) => readFileSync(f, 'utf8'));
  assert.equal(prompts.length, 2);
  for (const x of prompts) assert.match(x, /Grave o resultado\.json agora/);
});

test('A6: se a relançada também fica sem resultado.json, vira infra (e só então)', { timeout: 180000 }, () => {
  const t = projetoHub({ adw: 'hotfix', cenario: { mudo_dev: true } });
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'erro', JSON.stringify(r));
  assert.match(r.motivo, /infra: dev-\d sem resultado depois de 2 execuções/);
  assert.equal(t.p().estado, 'aguardando_infra');
  assert.equal(t.p().tentativa_build, 1, 'não gastou tentativa de build');
});
