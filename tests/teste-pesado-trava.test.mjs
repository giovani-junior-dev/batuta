// Comando de teste pesado de agente respeita a trava de verify da máquina (negação explicada), sem travar o verify do hub.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unlinkSync, writeFileSync } from 'node:fs';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { explicarNegacao } from '../plugin/hub/lib/aviso-negacao.mjs';
import { arqTrava, comTravaDeVerify } from '../plugin/hub/lib/verify-trava.mjs';
import { ehTestePesado } from '../plugin/hub/lib/teste-pesado.mjs';
import { decidirHook, saidaDoHook } from '../plugin/hub/lib/ponte-tui.mjs';

const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const ctx = { papel: 'dev', leitura: ['C:/proj'], escrita: ['C:/proj/wt/dev-1'], mcp: [], rede: [] };
const pedir = (c) => decidir({ toolCall: { name: 'run_command', kind: 'execute', rawInput: { CommandLine: c } }, options: opts }, ctx);
const ocupar = (teto_s = 600) => writeFileSync(arqTrava(), JSON.stringify({ pid: process.pid, inicio: Date.now(), teto_s }));
const soltar = () => { try { unlinkSync(arqTrava()); } catch { /* já solta */ } };

const PESADOS = [
  'npx vitest run src/pages/Relacionamento.test.tsx',
  'for i in 1 2; do npx vitest run src/pages/Relacionamento.test.tsx; done',
  'npm test', 'npm run test:coverage', 'pnpm test', 'cd front && npm run test -- --coverage',
  'bash scripts/verify-agent.sh', './scripts/verify.sh', 'npx tsc --noEmit', 'npx tsc -p tsconfig.json --noEmit',
  'node --test tests/a.test.mjs', 'npx playwright test', 'CI=1 npx jest', 'git status && npx vitest run',
];
const LEVES = [
  'git status', 'ls -la', 'cat package.json', 'git log --grep="roda vitest e npm test"', 'grep -rn vitest src',
  'npx vitest run src/a.test.tsx --maxWorkers=1', 'npx vitest run src/a.test.tsx --max-workers=2',
  'npx vitest run src/a.test.tsx --pool=forks --poolOptions.forks.singleFork=true', 'npx jest --runInBand a.test.js',
  'echo npm test', 'npm install',
];

test('critério: pesado só sem flag que limite a 1-2 workers e em posição de comando', () => {
  for (const c of PESADOS) assert.equal(ehTestePesado(c), true, c);
  for (const c of LEVES) assert.equal(ehTestePesado(c), false, c);
});

test('trava livre: nenhum comando é afetado', () => {
  soltar();
  for (const c of PESADOS) assert.equal(pedir(c).decisao, 'permitir', c);
});

test('trava ocupada: pesados negados com regra própria; leves passam', () => {
  ocupar();
  try {
    for (const c of PESADOS) { const d = pedir(c); assert.equal(d.decisao, 'negar', c); assert.equal(d.regra, 'teste-pesado-trava-ocupada'); }
    for (const c of LEVES) assert.equal(pedir(c).decisao, 'permitir', c);
  } finally { soltar(); }
});

test('trava de processo morto não nega', () => {
  writeFileSync(arqTrava(), JSON.stringify({ pid: 2 ** 22 + 12345, inicio: Date.now(), teto_s: 600 }));
  try { assert.equal(pedir('npm test').decisao, 'permitir'); } finally { soltar(); }
});

test('mensagem ao agente: explica, diz o tempo e a saída leve', () => {
  ocupar(600);
  try {
    const m = explicarNegacao(pedir('npx vitest run src/a.test.tsx'), ctx);
    assert.match(m, /teste-pesado-trava-ocupada/);
    assert.match(m, /verify do hub está rodando/);
    assert.match(m, /~\d+ min/);
    assert.match(m, /--maxWorkers=1/);
    assert.doesNotMatch(m, /reporte o bloqueio/);
  } finally { soltar(); }
});

test('hook das TUIs: a negação chega com o texto', () => {
  ocupar();
  try {
    const d = decidirHook({ tool_name: 'Bash', tool_input: { command: 'npm run test:coverage' }, cwd: 'C:/proj/wt/dev-1' }, ctx);
    assert.equal(d.regra, 'teste-pesado-trava-ocupada');
    const s = JSON.parse(saidaDoHook('claude', d, ctx));
    assert.equal(s.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(s.hookSpecificOutput.permissionDecisionReason, /Espere/);
  } finally { soltar(); }
});

test('o verify do hub (dono da trava) não passa pela política e pega a trava normalmente', () => {
  soltar();
  const r = comTravaDeVerify(() => 'ok');
  assert.equal(r.valor, 'ok');
  assert.equal(r.semTrava, undefined);
});

test('AGY_SDLC_VERIFY_COM_TRAVA=1 desliga a regra', () => {
  ocupar(); process.env.AGY_SDLC_VERIFY_COM_TRAVA = '1';
  try { assert.equal(pedir('npm test').decisao, 'permitir'); } finally { delete process.env.AGY_SDLC_VERIFY_COM_TRAVA; soltar(); }
});
