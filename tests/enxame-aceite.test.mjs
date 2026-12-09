// E4 enxame, A12: a simulação de ponta a ponta. Uma mãe com 5 fases (2 dependentes), 5 devs por fase, um conflito entre fases e um
// dev travado termina entregue em dev, sem nenhum comando do dono, e a parede é menor que a soma das fases.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { executar, passo } from '../plugin/hub/lib/laco.mjs';
import { git } from './projeto-hub.mjs';
import { projetoEnxame } from './projeto-enxame.mjs';

const RUN = { cmd: 'node -e "require(\'http\').createServer((q,s)=>s.end(\'ok\')).listen({port})"', health: 'http://127.0.0.1:{port}/', port: 18793, timeout_s: 20 };
const FASES = [
  { id: 'f1', arquivos: 'src/f1/', devs: 5 },
  { id: 'f2', arquivos: 'src/f2/', devs: 5 },
  { id: 'f3', arquivos: 'src/f3/', devs: 5 },
  { id: 'f4', arquivos: 'src/f4/', devs: 5, depende_de: ['f1'] },
  { id: 'f5', arquivos: 'src/f5/', devs: 5, depende_de: ['f2'] },
];

test('A12: mãe com 5 fases (2 dependentes), 5 devs por fase, conflito entre fases e dev travado: entregue em dev sem o dono, mais rápido que em sequência', { timeout: 2400000 }, async () => {
  const t = projetoEnxame({
    fases: FASES,
    time: { run: RUN, enxame: { max_fases: 3, devs_por_fase: 5, vigia_espera_s: 5 } },
    cenario: {
      dev_arquivo_por_fase: true, demora_dev_ms: 1500,
      conflito_entre_fases: { arquivo: 'compartilhado.txt', fases: ['f1', 'f2'] },
      dev_travado: { fase: 'f3', dev: 3 },
      gerente: { cutucar_apos_s: 2 },
    },
  });
  assert.equal(t.init.ok, true, JSON.stringify(t.init));

  const comandos = []; // o que o driver rodou no hub, para provar que o dono não entrou
  const hub = (...a) => { comandos.push(a.join(' ')); return t.rodar(...a); };
  const acordos = [];
  const deps = {
    iniciar: (_r, slug) => { hub('stage', slug); return { ok: true }; },
    entregar: (_r, slug) => { hub('entregar', slug); return { ok: true }; },
    acordar: async (_texto, a) => {
      acordos.push(a.motivo);
      if (a.motivo === 'aguardando_aprovacao') { hub('approve', a.slug, '--rubrica', join(t.repo, 'rubrica.md')); return true; }
      return false;
    },
  };
  const inicio = Date.now();
  for (let i = 0; i < 60 && !t.p().entrega; i++) {
    const acoes = passo(t.repo, Date.now(), { freios: () => null });
    if (!acoes.some((a) => a.acao !== 'nada')) break;
    await executar(t.repo, acoes, deps);
  }
  const parede = Date.now() - inicio;

  const p = t.p();
  assert.ok(p.entrega, `não entregou: ${p.estado}/${p.estagio} ${p.motivo || ''} acordos ${JSON.stringify(acordos)}`);
  assert.equal(p.entrega.base, 'dev');
  assert.equal(p.estado, 'concluido');
  assert.deepEqual(acordos.filter((x) => x !== 'aguardando_aprovacao'), [], 'o orquestrador só aprovou');
  assert.equal(comandos.filter((c) => /^retomar|--confirmado|--dono/.test(c)).length, 0, `comandos do dono: ${comandos.join(' | ')}`);
  assert.ok(comandos.some((c) => /^entregar/.test(c)), 'o laço entregou');

  // as 5 fases entraram na mãe, cada uma com 5 devs, e os 25 arquivos estão em dev
  const noDev = git(t.repo, 'ls-tree', '-r', '--name-only', 'dev').split('\n');
  for (const f of FASES) {
    const pf = t.fase(f.id);
    assert.ok(pf.integrada_em, `fase ${f.id} integrada`);
    assert.equal(Object.keys(pf.tarefas).length, 5, `fase ${f.id} com 5 devs`);
    for (let n = 1; n <= 5; n++) assert.ok(noDev.includes(`arquivo-grande--${f.id}-dev-${n}.txt`), `falta ${f.id} dev-${n} em dev`);
  }
  assert.ok(noDev.includes('compartilhado.txt'));

  // o conflito entre fases foi do gerente e o dev travado foi cutucado pelo gerente
  const ev = t.eventos();
  const fe = ev.filter((e) => e.slug === 'grande' && e.tipo === 'fase_enxame');
  assert.ok(fe.some((e) => e.estado === 'conflito') && fe.some((e) => e.estado === 'conflito_resolvido'), 'conflito entre fases resolvido pelo gerente');
  const f = t.fake();
  assert.ok(f.gerente_cutucou >= 1, `o gerente cutucou o dev travado: ${JSON.stringify(f)}`);
  assert.ok(ev.some((e) => e.tipo === 'gerente_cmd' && e.acao === 'cutucar' && e.slug === 'grande--f3' && e.dev === 'dev-3'), 'o comando do hub foi o do dev-3 da f3');
  assert.ok(f.gerente_conflito >= 1);

  // paralelismo: a parede das fases (primeira aberta até a última integrada) é menor que a soma dos tempos delas
  const em = (id, estado) => Date.parse(fe.find((e) => e.fase_id === id && e.estado === estado)?.t);
  const duracoes = FASES.map((x) => em(x.id, 'pronta') - em(x.id, 'aberta'));
  const soma = duracoes.reduce((s, d) => s + d, 0);
  const parede_fases = Math.max(...FASES.map((x) => em(x.id, 'integrada'))) - Math.min(...FASES.map((x) => em(x.id, 'aberta')));
  assert.ok(duracoes.every((d) => d > 0));
  assert.ok(parede_fases < soma, `parede das fases ${parede_fases} ms contra ${soma} ms em sequência (${duracoes.join(', ')}); total do teste ${parede} ms`);
  // f1, f2 e f3 abriram juntas (max_fases 3); f4 e f5 esperaram a dependência
  assert.ok(Math.max(em('f1', 'aberta'), em('f2', 'aberta'), em('f3', 'aberta')) < Math.min(em('f1', 'pronta'), em('f2', 'pronta'), em('f3', 'pronta')), 'as 3 primeiras fases rodaram ao mesmo tempo');
  assert.ok(em('f4', 'aberta') >= em('f1', 'integrada') && em('f5', 'aberta') >= em('f2', 'integrada'));
});
