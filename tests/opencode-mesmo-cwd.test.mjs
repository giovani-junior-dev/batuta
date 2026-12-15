// Bug da validação da etapa 5 (VPS): agentes no MESMO cwd (a fundação inteira, as lentes da revisão). O fim de sessão do
// primeiro limpava por pasta os processos que citam o cwd e derrubava os outros agentes (e, na raiz do projeto, o Estúdio).
// Aqui: três agentes OpenCode falsos no mesmo cwd; queda do processo ACP; "database is locked" na abertura; a fundação.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rodarAgente } from '../plugin/hub/lib/worker.mjs';
import { iniciarFundacao, lerFundacao, rodarEstagio } from '../plugin/hub/lib/fundacao.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FAKE = join(AQUI, 'fake-oc-acp.mjs');

/** Ambiente do teste: OpenCode falso (com a marca do time na linha de comando), pasta de estado, esperas curtas. */
function ambiente(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-oc-estado-'));
  const novo = { AGY_SDLC_OPENCODE_BIN: `${process.execPath}|${FAKE}|agy-hub.mjs`, FAKE_OC_DIR: dir, AGY_SDLC_OC_ESPERA_LOCK: '50,50', AGY_SDLC_OC_SERVIDOR: '0', ...extra };
  const antes = Object.fromEntries(Object.keys(novo).map((k) => [k, process.env[k]]));
  Object.assign(process.env, novo);
  return { dir, restaurar: () => { for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } } };
}

const agente = (cwd, nome, modo, extra = {}) => {
  const runDir = mkdtempSync(join(tmpdir(), `agy-oc-run-${nome}-`));
  return rodarAgente({
    papel: 'dev', nome, cwd, runDir, motor: 'opencode', canal: false,
    prompt: `MODO:${modo}\nRES:${join(runDir, 'resultado.json')}\nCWD:${cwd}`,
    permissoes: { leitura: [cwd], escrita: [runDir], mcp: [], rede: [] },
    watchdog: { sem_evento_min: 5, cutucadas: 0, relancamentos: 0, max_min: 2 },
    ...extra, runDir: extra.runDir || runDir,
  }).then((r) => ({ ...r, runDir }));
};

test('três agentes OpenCode no mesmo cwd: o que termina antes não derruba os outros', { timeout: 120000 }, async () => {
  const amb = ambiente();
  try {
    const cwd = mkdtempSync(join(tmpdir(), 'agy-oc-raiz-'));
    const [rapido, lento1, lento2] = await Promise.all([agente(cwd, 'produto', 'rapido'), agente(cwd, 'arquiteto', 'lento'), agente(cwd, 'qualidade', 'lento')]);
    assert.equal(rapido.ok, true, rapido.erro);
    assert.equal(lento1.ok, true, `o arquiteto seguiu até entregar: ${lento1.erro}`);
    assert.equal(lento2.ok, true, `a qualidade seguiu até entregar: ${lento2.erro}`);
  } finally { amb.restaurar(); }
});

test('processo ACP que morre no meio: a promessa resolve com erro claro e o evento fica no run', { timeout: 60000 }, async () => {
  const amb = ambiente();
  try {
    const cwd = mkdtempSync(join(tmpdir(), 'agy-oc-raiz-'));
    const r = await agente(cwd, 'produto', 'morre');
    assert.equal(r.ok, false);
    assert.ok(r.erro && r.erro.length > 5, 'erro claro');
    const eventos = lerJsonl(join(r.runDir, 'eventos.jsonl'));
    assert.ok(eventos.some((e) => e.tipo === 'erro' && e.fase === 'processo'), 'evento erro no run');
  } finally { amb.restaurar(); }
});

test('database is locked na abertura é tentado de novo (e desiste depois de 3 aberturas)', { timeout: 60000 }, async () => {
  let amb = ambiente({ FAKE_OC_LOCK: '2' });
  try {
    const cwd = mkdtempSync(join(tmpdir(), 'agy-oc-raiz-'));
    const r = await agente(cwd, 'produto', 'rapido');
    assert.equal(r.ok, true, r.erro);
    const tentativas = lerJsonl(join(r.runDir, 'eventos.jsonl')).filter((e) => e.tipo === 'nova_tentativa');
    assert.equal(tentativas.length, 2);
  } finally { amb.restaurar(); }
  amb = ambiente({ FAKE_OC_LOCK: '9' });
  try {
    const cwd = mkdtempSync(join(tmpdir(), 'agy-oc-raiz-'));
    const r = await agente(cwd, 'produto', 'rapido');
    assert.equal(r.ok, false);
    assert.match(r.erro, /nao abriu sessao/);
    assert.equal(lerJsonl(join(r.runDir, 'eventos.jsonl')).filter((e) => e.tipo === 'nova_tentativa').length, 2, 'três aberturas no total');
  } finally { amb.restaurar(); }
});

function projetoFundacao() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fund-oc-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main', fundacao: 'exigir', verify: { cmd: '' } }));
  iniciarFundacao(repo, { descricao: 'Um gerenciador de tarefas para equipes pequenas, com visão por pessoa.' });
  return repo;
}

test('fundação: os três papéis rodam no cwd do projeto com pastaDividida (nenhuma limpeza por pasta na raiz)', async () => {
  const repo = projetoFundacao();
  const vistos = [];
  const executar = async (o) => {
    vistos.push({ nome: o.nome, cwd: o.cwd, pastaDividida: o.pastaDividida });
    await new Promise((r) => setTimeout(r, o.papel === 'produto' ? 10 : 300)); // o produto termina antes dos outros
    return { ok: true, resultado: { papel: o.papel, status: 'ok', arquivos: [], posicao: { resumo: 'x', decisoes: [{ tema: `Tema ${o.papel}`, escolha: 'A', motivo: 'm', estrutural: false }] } } };
  };
  const r = await rodarEstagio(repo, {}, { executar });
  assert.ok(r.estagio === 'debate', JSON.stringify(r)); // a rodada 2 falsa não traz objeções: só a rodada 1 importa aqui
  assert.ok(vistos.length >= 3);
  for (const v of vistos.slice(0, 3)) { assert.equal(v.cwd, repo); assert.equal(v.pastaDividida, true); }
  assert.equal(Object.keys(lerFundacao(repo).debate.r1).length, 3, 'os três entregaram a posição');
});

test('fundação: agente pendente com o event loop vazio não sai em silêncio (falha registrada, JSON de saída)', { timeout: 60000 }, () => {
  const repo = projetoFundacao();
  const p = spawnSync(process.execPath, [join(AQUI, 'fake-fundacao-pendente.mjs'), repo], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(p.status, 0, p.stderr);
  const saida = JSON.parse(p.stdout.trim().split('\n').pop());
  assert.equal(saida.ok, false);
  assert.match(saida.motivo, /sem trabalho com agente pendente/);
  const f = lerFundacao(repo);
  assert.equal(f.em_execucao, undefined, 'sem execução órfã');
  assert.equal(f.tentativas.debate, 1);
});
