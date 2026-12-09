// E4/E1 A18: a simulação de ponta a ponta. Verify instável, dev sem resultado.json e esgotamento de tentativas terminam com a
// demanda entregue em dev, sem nenhum comando do dono (só o laço do hub e o orquestrador que aprova).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { executar, passo } from '../plugin/hub/lib/laco.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

const tap = (nome, erro) => `console.log(${JSON.stringify(`not ok 1 - ${nome}\n  ---\n  error: ${erro}\n  ...`)}); process.exitCode = 1;`;

test('A18: verify instável + dev sem resultado.json + esgotamento terminam entregues em dev sem o dono', { timeout: 540000 }, async () => {
  const contagem = join(process.env.TEMP || process.env.TMPDIR || '.', `agy-e4-aceite-${process.pid}.txt`);
  writeFileSync(contagem, '');
  const t = projetoHub({
    iniciar: false, adw: 'hotfix', spec: '# SPEC\nStatus: approved\n',
    cenario: { parar_apos_editar: 'mudo' },
    time: { autonomia: 'escura', laco: 'hub', max_tentativas_build: 1, verify: { cmd: 'node verify-fixture.mjs', isolado: 'node -e "process.exit(0)"', timeout_s: 60, trava: false } },
  });
  // verify: 1ª rodada estoura o tempo, a reexecução falha de verdade (esgota o build); 3ª estoura de novo, a reexecução passa
  writeFileSync(join(t.repo, 'verify-fixture.mjs'), `import { appendFileSync, readFileSync } from 'node:fs';\nif (process.cwd().includes('integracao')) {\n  appendFileSync(${JSON.stringify(contagem)}, 'x');\n  const n = readFileSync(${JSON.stringify(contagem)}, 'utf8').length;\n  if (n === 1 || n === 3) { ${tap('teste lento', 'test timed out after 5000ms')} }\n  if (n === 2) { ${tap('teste real', 'esperava 2, veio 3')} }\n}\n`);
  git(t.repo, 'checkout', 'dev'); git(t.repo, 'add', 'verify-fixture.mjs'); git(t.repo, 'commit', '-q', '-m', 'verify fixture'); git(t.repo, 'checkout', 'main');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);

  const comandos = []; // o que o driver rodou no hub, para provar que o dono não entrou
  const hub = (...a) => { comandos.push(a.join(' ')); return t.hub(...a); };
  const acordos = [];
  const saidasEntrega = [];
  const deps = {
    iniciar: (_r, slug) => { hub('stage', slug); return { ok: true }; },
    entregar: (_r, slug) => { saidasEntrega.push(hub('entregar', slug)); return { ok: true }; },
    // o orquestrador: só aprova o que o laço pede
    acordar: async (_texto, a) => {
      acordos.push(a.motivo);
      if (a.motivo === 'aguardando_aprovacao') { hub('approve', a.slug, '--rubrica', join(t.repo, 'rubrica.md')); return true; }
      return false;
    },
  };
  for (let i = 0; i < 40 && !t.p().entrega; i++) {
    const acoes = passo(t.repo, Date.now(), { freios: () => null });
    if (!acoes.some((a) => a.acao !== 'nada')) break;
    await executar(t.repo, acoes, deps);
  }

  const p = t.p();
  assert.ok(p.entrega, `não entregou: ${p.estado}/${p.estagio} ${p.motivo || ''} ${JSON.stringify(acordos.slice(0, 3))} ${JSON.stringify(saidasEntrega.slice(0, 2))}`);
  assert.equal(p.entrega.base, 'dev');
  assert.equal(p.estado, 'concluido');
  assert.equal(p.retomadas_auto, 1, 'o esgotamento foi retomado pelo laço, uma vez');
  assert.deepEqual(acordos.filter((x) => x !== 'aguardando_aprovacao'), [], 'o orquestrador só aprovou');
  assert.equal(comandos.filter((c) => /^retomar|--confirmado/.test(c)).length, 0, `comandos do dono: ${comandos.join(' | ')}`);
  assert.ok(comandos.some((c) => /^entregar/.test(c)), 'o laço entregou');
  const ev = t.eventos();
  assert.ok(ev.some((e) => e.tipo === 'infra' && e.fase === 'sem_resultado'), 'dev sem resultado.json passou pela infra');
  assert.ok(!ev.some((e) => e.tipo === 'estado' && e.estado === 'aguardando_infra'), 'e não bloqueou');
  assert.ok(ev.some((e) => e.tipo === 'estado' && e.estado === 'esgotado'), 'o build esgotou');
  assert.ok(ev.some((e) => e.tipo === 'retomado' && e.auto), 'e foi retomado sozinho');
  assert.ok(ev.some((e) => e.tipo === 'verify_instavel' && e.classe === 'infra'), 'o verify instável foi tratado como infra');
  assert.ok(git(t.repo, 'log', 'dev', '--oneline').length > 0);
  assert.match(readFileSync(contagem, 'utf8'), /^x{4,}/, 'a suíte rodou inteira em cada tentativa');
});
