// F21: suíte de teste com saída redirecionada (> arquivo, | tee) conta como execução no e2e.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { eEvidenciaDeExecucao } from '../plugin/hub/lib/evidencia-e2e.mjs';

const ctx = { papel: 'tester', cwd: '/tmp/wt', leitura: ['/tmp/wt'], escrita: ['/tmp/wt/specs', '/tmp/wt/tmp'], mcp: [], rede: [] };
const COMANDOS = [
  'node --test tests/a.test.mjs > tmp/saida.txt 2>&1',
  'node --test tests/a.test.mjs | tee tmp/saida.txt',
  'npm test > tmp/saida.txt',
  'npx playwright test 2>&1 | tee tmp/pw.log',
  'python -m pytest -q > tmp/py.txt',
  'pytest tests | tee tmp/py.txt',
];

for (const cmd of COMANDOS) {
  test(`F21: "${cmd}" conta como execução (permissão registrada)`, () => {
    for (const kind of ['execute', 'other']) {
      const d = decidir({ toolCall: { name: 'run_command', kind, title: kind === 'other' ? cmd : 'run', rawInput: { command: cmd } } }, ctx);
      const ev = { tipo: 'permissao', decisao: d.decisao, regra: d.regra, alvo: d.alvo };
      assert.equal(eEvidenciaDeExecucao(ev), true, JSON.stringify(ev));
    }
  });
  test(`F21: "${cmd}" conta como execução (passo de shell)`, () => {
    assert.equal(eEvidenciaDeExecucao({ tipo: 'passo', ferramenta: 'run_command', titulo: cmd, status: 'completed' }), true);
    assert.equal(eEvidenciaDeExecucao({ tipo: 'passo', ferramenta: 'Bash', titulo: `Bash ${cmd}`, status: 'completed' }), true);
  });
}

test('F21: leitura de log e passo falho não contam', () => {
  assert.equal(eEvidenciaDeExecucao({ tipo: 'passo', ferramenta: 'run_command', titulo: 'cat tmp/saida.txt', status: 'completed' }), false);
  assert.equal(eEvidenciaDeExecucao({ tipo: 'passo', ferramenta: 'run_command', titulo: 'node --test x', status: 'failed' }), false);
  assert.equal(eEvidenciaDeExecucao({ tipo: 'permissao', decisao: 'permitir', regra: 'leitura-no-projeto', alvo: 'tmp/npm test.log' }), false);
});
