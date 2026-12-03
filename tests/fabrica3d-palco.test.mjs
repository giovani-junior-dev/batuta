// Fábrica 3D, parte do palco: laço de desenho, planta, movimento, caixas, rota /vendor/three/ e liberação do mundo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { criarLaco } from '../plugin/estudio/public/fabrica/laco.js';
import { CELULA, ESTACOES, PASSO_MS, ZONAS, alturaEm, assentosDe, bancadas, criarMovimento, criarPlanta, interpolar, roteiro } from '../plugin/estudio/public/fabrica/movimento.js';

/** Relógio falso: 60 Hz. */
function relogioFalso() {
  let t = 1000; let seq = 0; const fila = new Map();
  return {
    agora: () => t, pedir: (f) => { fila.set(++seq, f); return seq; }, cancelar: (id) => fila.delete(id),
    get pedidos() { return fila.size; },
    rodar(ms) { for (const fim = t + ms; t < fim;) { t += 1000 / 60; const fs = [...fila.values()]; fila.clear(); for (const f of fs) f(); } },
  };
}
/** Laço com renderizador de mentira que só conta quadros. */
function lacoDe(ritmoInicial = null) {
  const relogio = relogioFalso(); const s = { ritmo: ritmoInicial, quadros: 0 };
  return { relogio, s, laco: criarLaco({ relogio, passo() {}, desenhar: () => { s.quadros++; }, ritmo: () => s.ritmo }) };
}

test('A5: cena parada desenha só o quadro pedido e não deixa nada agendado', () => {
  const { relogio, s, laco } = lacoDe();
  relogio.rodar(500); assert.equal(s.quadros, 0);
  laco.acordar(); relogio.rodar(5000);
  assert.equal(s.quadros, 1); assert.equal(relogio.pedidos, 0);
  laco.acordar(); laco.acordar(); relogio.rodar(1000);
  assert.equal(s.quadros, 2, 'dois avisos no mesmo quadro desenham uma vez');
});

test('A5: animação ociosa fica em até 30 quadros por segundo; câmera desenha todo quadro', () => {
  const { relogio, s, laco } = lacoDe('anima');
  laco.acordar(); relogio.rodar(2000);
  assert.ok(s.quadros <= 61 && s.quadros >= 55, `anima: ${s.quadros} em 2 s`);
  s.quadros = 0; s.ritmo = 'camera'; relogio.rodar(1000);
  assert.ok(s.quadros >= 59, `câmera: ${s.quadros} em 1 s`);
  s.ritmo = null; relogio.rodar(100); s.quadros = 0; relogio.rodar(3000);
  assert.equal(s.quadros, 0, 'sem movimento, nenhum quadro'); assert.equal(relogio.pedidos, 0);
});

test('A5: aba oculta, fora da tela ou pausado não desenha, e volta com um quadro', () => {
  const { relogio, s, laco } = lacoDe('anima');
  laco.acordar(); relogio.rodar(500);
  for (const motivo of ['aba', 'fora', 'manual']) {
    laco.travar(motivo, true); s.quadros = 0;
    laco.acordar(); relogio.rodar(3000);
    assert.equal(s.quadros, 0, motivo); assert.equal(relogio.pedidos, 0, motivo);
    laco.travar(motivo, false); relogio.rodar(100);
    assert.ok(s.quadros >= 1, `volta depois de ${motivo}`);
  }
  laco.travar('aba', true); laco.travar('fora', true); laco.travar('aba', false); s.quadros = 0; relogio.rodar(1000);
  assert.equal(s.quadros, 0, 'uma trava restante segura');
  laco.travar('fora', false); laco.destruir(); s.quadros = 0; relogio.rodar(1000);
  assert.equal(s.quadros, 0, 'destruído não desenha');
});

test('bancadas: uma por dev, sem sobrepor e dentro da zona, de 1 a 16', () => {
  for (let n = 1; n <= 16; n++) {
    const b = bancadas(n); assert.equal(b.length, n);
    b.forEach((p, i) => {
      assert.ok(p.x - p.escala >= ZONAS.build.x0 - 0.1 && p.x + p.escala <= ZONAS.build.x1 + 0.1, `n=${n} cabe`);
      for (const q of b.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) >= 1.9 * p.escala || Math.abs(p.z - q.z) >= 1.5 * p.escala, `n=${n} sem sobrepor`);
    });
  }
});

test('planta: todo assento tem acesso ao corredor e fica longe dos outros', () => {
  const p = criarPlanta(Object.fromEntries(ESTACOES.map((e) => [e, e === 'build' ? 8 : 4])));
  const l = [...p.lugares];
  for (const [id, a] of l) { assert.ok(a.acesso >= 0, `acesso de ${id}`); assert.ok(p.ligada[a.acesso], id); }
  l.forEach(([ia, a], i) => l.slice(i + 1).forEach(([ib, b]) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.85, `${ia} e ${ib}`)));
  for (const e of ESTACOES) assert.equal(assentosDe(e, 6).length, 6, `${e} não recusa ninguém`);
  assert.ok(alturaEm(14.9, -5) > alturaEm(13, -3) && alturaEm(13, -3) > alturaEm(0, 0));
});

function simular(mov, ms, t0, aoPasso = () => {}) {
  let menor = Infinity; const ev = []; let t = t0;
  for (; t < t0 + ms; t += 33) {
    ev.push(...mov.passo(t)); aoPasso(t);
    const ps = mov.chaves().map((k) => mov.posicao(k)).filter((p) => p.visivel);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) menor = Math.min(menor, Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z));
  }
  return { menor, ev, t };
}

test('movimento: o caminho contorna os móveis e chega ao assento', () => {
  const mov = criarMovimento(); mov.definirEstacoes({ build: 3, revisao: 1, aprovacao: 1 });
  mov.colocar('dev-1', 'build:0'); mov.ir('dev-1', 'aprovacao:0', 1000);
  const r = simular(mov, 30000, 1000, () => {
    const p = mov.posicao('dev-1');
    const movel = mov.planta.obstaculos.some((o) => p.x > o.x0 + 0.1 && p.x < o.x1 - 0.1 && p.z > o.z0 + 0.1 && p.z < o.z1 - 0.1);
    assert.ok(!movel || Math.hypot(p.x - 14.9, p.z + 5) < 1.6, `atravessou em ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
  });
  assert.equal(mov.posicao('dev-1').lugar, 'aprovacao:0'); assert.ok(r.ev.some((e) => e.tipo === 'chegou'));
  assert.equal(mov.ativo(), false, 'parado não pede quadro');
});

test('movimento: 12 agentes trocando de assento nunca ficam no mesmo ponto', () => {
  let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const mov = criarMovimento(); mov.definirEstacoes(Object.fromEntries(ESTACOES.map((e) => [e, e === 'build' ? 8 : 3])));
  const assentos = [...mov.planta.lugares.keys()].filter((l) => ESTACOES.includes(l.split(':')[0]));
  const chaves = Array.from({ length: 12 }, (_, i) => `a${i}`);
  chaves.forEach((k, i) => mov.colocar(k, assentos[i]));
  let t = 1000; let menor = Infinity;
  for (let rodada = 0; rodada < 6; rodada++) {
    const sorteio = assentos.map((a) => [rnd(), a]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    chaves.forEach((k, i) => mov.ir(k, sorteio[i], t));
    const r = simular(mov, 60000, t); t = r.t; menor = Math.min(menor, r.menor);
    chaves.forEach((k, i) => assert.equal(mov.posicao(k).lugar, sorteio[i], `rodada ${rodada}: ${k}`));
  }
  assert.ok(menor > 0.75, `menor distância ${menor.toFixed(2)}`);
});

test('movimento: de 9 a 16 devs, cada bancada tem a sua saída e ninguém se encosta', () => {
  for (let n = 9; n <= 16; n++) {
    const mov = criarMovimento(); mov.definirEstacoes({ build: n, revisao: 1 });
    const lugares = Array.from({ length: n }, (_, i) => mov.planta.lugares.get(`build:${i}`));
    assert.equal(new Set(lugares.map((l) => l.acesso)).size, n, `n=${n}: acessos próprios`);
    lugares.forEach((_, i) => { mov.colocar(`d${i}`, `build:${i}`); mov.missao(`d${i}`, ['carga:0', 'carga:1', 'carga:2'], 0); });
    const r = simular(mov, 200000, 0);
    assert.ok(r.menor > 0.75, `n=${n}: menor distância ${r.menor.toFixed(2)}`);
    lugares.forEach((_, i) => assert.equal(mov.posicao(`d${i}`).lugar, `build:${i}`));
  }
});

test('movimento: troca direta de lugar (ciclo) se resolve', () => {
  const mov = criarMovimento(); mov.definirEstacoes({ build: 2 });
  mov.colocar('a', 'build:0'); mov.colocar('b', 'build:1');
  mov.ir('a', 'build:1', 0); mov.ir('b', 'build:0', 0);
  const r = simular(mov, 40000, 0);
  assert.equal(mov.posicao('a').lugar, 'build:1'); assert.equal(mov.posicao('b').lugar, 'build:0'); assert.ok(r.menor > 0.75);
});

test('movimento: três devs levam a caixa à esteira e voltam à própria bancada, com carrinho passando entre eles', () => {
  const mov = criarMovimento(); mov.definirEstacoes({ build: 3, revisao: 1 });
  const devs = ['dev-1', 'dev-2', 'dev-3'];
  devs.forEach((k, i) => { mov.colocar(k, `build:${i}`); mov.missao(k, ['carga:0', 'carga:1', 'carga:2'], 0); });
  mov.colocar('reviewer', 'revisao:0');
  mov.carrinho('cx', 'revisao:0', 'build:1');
  const r = simular(mov, 40000, 0);
  assert.equal(r.ev.filter((e) => e.tipo === 'chegou' && e.lugar.startsWith('carga:')).length, 3);
  assert.ok(r.ev.some((e) => e.tipo === 'sumiu' && e.chave === 'cx' && e.lugar === 'build:1'));
  devs.forEach((k, i) => assert.equal(mov.posicao(k).lugar, `build:${i}`));
  assert.ok(r.menor > 0.75, `menor distância ${r.menor.toFixed(2)}`); assert.equal(mov.ativo(), false);
});

test('movimento: mudar o destino no meio do caminho não salta', () => {
  const mov = criarMovimento(); mov.definirEstacoes({ build: 1, revisao: 1, docs: 1 });
  mov.colocar('a', 'build:0'); mov.ir('a', 'revisao:0', 0);
  let ant = null; let maior = 0;
  const { t } = simular(mov, 2500, 0); mov.ir('a', 'docs:0', t);
  simular(mov, 30000, t, () => { const p = mov.posicao('a'); if (ant) maior = Math.max(maior, Math.hypot(p.x - ant.x, p.z - ant.z)); ant = p; });
  assert.equal(mov.posicao('a').lugar, 'docs:0'); assert.ok(maior < 0.4, `maior salto ${maior.toFixed(2)}`);
});

test('movimento reduzido: aparece no assento novo, sem caminhar; a planta não encolhe com gente nela', () => {
  const mov = criarMovimento({ reduzido: true }); mov.definirEstacoes({ build: 3, revisao: 1 });
  mov.colocar('a', 'build:2'); mov.colocar('b', 'revisao:0');
  mov.ir('a', 'revisao:0', 0); mov.ir('b', 'build:2', 0);
  assert.equal(mov.posicao('a').lugar, 'revisao:0'); assert.equal(mov.posicao('b').lugar, 'build:2'); assert.equal(mov.ativo(), false);
  assert.equal(mov.carrinho('c', 'revisao:0', 'build:0'), false); assert.equal(mov.missao('a', ['carga:0'], 0), false);
  mov.definirEstacoes({ build: 1, revisao: 1 }); assert.equal(mov.contagens.build, 3);
  mov.remover('b'); mov.definirEstacoes({ build: 0, revisao: 1 }); assert.equal(mov.contagens.build, 0);
});

test('interpolar: começa e termina nos pontos e passa pelo meio', () => {
  const p = [{ t: 0, x: 0, z: 0 }, { t: PASSO_MS, x: CELULA, z: 0 }];
  assert.equal(interpolar(p, -500).x, 0); assert.ok(Math.abs(interpolar(p, 5000).x - CELULA) < 1e-9);
  assert.ok(Math.abs(interpolar(p, PASSO_MS / 2).x - CELULA / 2) < 1e-9);
});

test('roteiro das caixas: entrega pela esteira, gaps só ao dono, aprovada à doca', () => {
  const lugar = { 'dev-1': 'build:0', 'dev-2': 'build:1', reviewer: 'revisao:0', orq: 'aprovacao:0', entrada: 'entrada:0' };
  const de = (r) => lugar[r] || null;
  const tipos = (c) => roteiro(c, de).map((p) => p.tipo).join(' ');
  assert.deepEqual(roteiro({ id: 5, de: 'dev-1', para: 'integracao', tipo: 'entrega' }, de), [{ tipo: 'levar', chave: 'dev-1' }, { tipo: 'esteira', ate: 'portico' }, { tipo: 'some' }]);
  assert.deepEqual(roteiro({ id: 6, de: 'integracao', para: 'reviewer', tipo: 'entrega' }, de)[0], { tipo: 'esteira', desde: 'portico' }, 'a integrada sai do pórtico');
  assert.deepEqual(roteiro({ id: 2, de: 'reviewer', para: 'dev-2', tipo: 'gaps' }, de).slice(0, 2), [{ tipo: 'carrinho', de: 'revisao:0', para: 'build:1' }, { tipo: 'salto', para: 'build:1' }]);
  assert.equal(tipos({ id: 3, de: 'orq', para: 'entrega', tipo: 'aprovada' }), 'carrinho doca some');
  assert.equal(tipos({ id: 4, de: 'x', para: 'y', tipo: 'tarefa' }), 'some', 'ponta desconhecida não quebra');
});

test('a fila e o conserto não mexem na planta (senão quem anda saltaria)', async () => {
  const { equipe, mov } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); const antes = mov.planta;
  const c = cenaCom(TIME, [], { fila: { total: 6, mostradas: 6 }, conserto: [{ slug: 'a', motivo: 'b' }] }); for (const e of c.estacoes) if (e.id === 'entrada' || e.id === 'conserto') e.assentos = 6;
  equipe.atualizar(c, 100); assert.equal(mov.planta, antes);
});

test('/vendor/three/ serve só os dois módulos que a página importa', async () => {
  const { arquivoThree } = await import('../plugin/estudio/server.mjs');
  for (const n of ['three.module.js', 'three.core.js']) assert.ok(existsSync(arquivoThree(`/vendor/three/${n}`)), n);
  for (const n of ['three.webgpu.js', '../package.json', 'three.module.js/../../package.json', '', 'sub/three.module.js', '..%2fpackage.json']) assert.equal(arquivoThree(`/vendor/three/${n}`), null, n);
});

// ---- Mundo e equipe com o three do node (sem WebGL): telas 2D de mentira.
async function montar({ reduzido = false } = {}) {
  const THREE = await import('../plugin/estudio/node_modules/three/build/three.module.js');
  const { criarMundo, lerPaleta } = await import('../plugin/estudio/public/fabrica/mundo.js');
  const { criarEquipe } = await import('../plugin/estudio/public/fabrica/equipe.js');
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const paleta = lerPaleta(THREE, () => ''); const mov = criarMovimento({ reduzido });
  return { THREE, paleta, mov, mundo: criarMundo(THREE, { paleta, idioma: 'pt', novaTela: (width, height) => ({ width, height, getContext: () => ctx }) }), equipe: criarEquipe(THREE, { paleta, mov, reduzido }) };
}
const agente = (chave, estacao, assento, status, motor = 'agy') => ({ chave, papel: chave.replace(/-\d+$/, ''), motor, estacao, assento, status, acao: null, noId: chave });
const cenaCom = (agentes, caixas = [], extra = {}) => ({ parada: false, estacoes: ESTACOES.map((id) => ({ id, assentos: agentes.filter((a) => a.estacao === id).length })), agentes, caixas, fila: { total: 3, mostradas: 3 }, conserto: [], placar: {}, legenda: '', ...extra });
const TIME = [agente('orq', 'aprovacao', 0, 'ocioso', 'Claude'), agente('hub', 'integracao', 0, 'ocioso', 'node'), agente('dev-1', 'build', 0, 'ocioso'), agente('dev-2', 'build', 1, 'ocioso', 'OpenCode'), agente('reviewer', 'revisao', 0, 'ocioso')];
const rodar = (equipe, ms, t0, aoPasso = () => {}) => { for (let t = t0; t < t0 + ms; t += 33) { equipe.passo(33, t); aoPasso(t); } return t0 + ms; };

test('A5: a equipe só pede quadro com movimento, e nunca com a fábrica parada', async () => {
  const { equipe, mundo, mov } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); mundo.atualizar(cenaCom(TIME), mov.contagens); let t = rodar(equipe, 2000, 0);
  assert.equal(equipe.ativo, false, 'todos ociosos'); assert.equal(mundo.emLaco, false);
  const ativa = TIME.map((a) => (a.chave === 'dev-1' ? { ...a, status: 'trabalhando' } : a));
  equipe.atualizar(cenaCom(ativa), t); mundo.atualizar(cenaCom(ativa), mov.contagens); t = rodar(equipe, 2000, t);
  assert.equal(equipe.ativo, true); assert.equal(mundo.emLaco, true);
  const parada = cenaCom(ativa, [], { parada: true });
  equipe.atualizar(parada, t); mundo.atualizar(parada, mov.contagens); rodar(equipe, 100, t);
  assert.equal(equipe.ativo, false); assert.equal(mundo.emLaco, false);
  const r = await montar({ reduzido: true }); r.equipe.atualizar(cenaCom(ativa), 0); rodar(r.equipe, 200, 0);
  assert.equal(r.equipe.ativo, false, 'movimento reduzido: nada em laço');
});

test('caixas: a primeira cena não reencena; entrega, gaps e aprovada chegam ao fim e o dev volta à bancada', async () => {
  const { equipe, mov } = await montar();
  const velhas = [{ id: 'v', de: 'dev-1', para: 'integracao', tipo: 'entrega' }];
  equipe.atualizar(cenaCom(TIME, velhas), 0); assert.equal(equipe.caixas, 0);
  const novas = [...velhas, { id: 'e', de: 'dev-1', para: 'integracao', tipo: 'entrega' }, { id: 'g', de: 'reviewer', para: 'dev-2', tipo: 'gaps' }, { id: 'a', de: 'orq', para: 'entrega', tipo: 'aprovada' }, { id: 't', de: 'entrada', para: 'dev-2', tipo: 'tarefa' }, { id: 'i', de: 'integracao', para: 'revisao', tipo: 'entrega' }, { id: 'f', de: 'e2e', para: 'docs', tipo: 'entrega' }];
  let t = rodar(equipe, 500, 0);
  equipe.atualizar(cenaCom(TIME, novas), t); assert.equal(equipe.caixas, 6);
  equipe.atualizar(cenaCom(TIME, novas), t); assert.equal(equipe.caixas, 6, 'a mesma caixa não entra duas vezes');
  let naEsteira = false; t = rodar(equipe, 60000, t, () => { naEsteira ||= equipe.caixaNaEsteira; });
  assert.ok(naEsteira); assert.equal(equipe.caixas, 0); assert.equal(mov.posicao('dev-1').lugar, 'build:0'); assert.equal(equipe.ativo, false);
  // Quem entrega e muda de estação na mesma cena leva a caixa antes de ir.
  const mudou = TIME.map((a) => (a.chave === 'dev-2' ? { ...a, estacao: 'conserto', assento: 0 } : a));
  equipe.atualizar(cenaCom(mudou, [{ id: 'e2', de: 'dev-2', para: 'integracao', tipo: 'entrega' }]), t); naEsteira = false;
  rodar(equipe, 60000, t, () => { naEsteira ||= equipe.caixaNaEsteira; });
  assert.ok(naEsteira); assert.equal(mov.posicao('dev-2').lugar, 'conserto:0');
});

test('aprovada com a fábrica parando: a caixa sai pela doca e só então todos param', async () => {
  const { equipe, mov } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); let t = rodar(equipe, 300, 0);
  const fim = cenaCom(TIME, [{ id: 'a', de: 'aprovacao', para: 'entrega', tipo: 'aprovada' }], { parada: true });
  equipe.atualizar(fim, t); assert.equal(equipe.caixas, 1); assert.equal(equipe.parada, false); assert.equal(equipe.ativo, true);
  t = rodar(equipe, 1000, t); equipe.atualizar({ ...fim, caixas: [] }, t); assert.equal(equipe.caixas, 1, 'cena repetida não corta a saída');
  t = rodar(equipe, 40000, t); assert.equal(equipe.caixas, 0); assert.equal(equipe.parada, true); assert.equal(equipe.ativo, false); assert.equal(mov.ativo(), false);
  equipe.atualizar(cenaCom(TIME, [{ id: 'g', de: 'revisao', para: 'dev-1', tipo: 'gaps' }]), t); rodar(equipe, 500, t); assert.equal(equipe.caixas, 1);
  equipe.atualizar(cenaCom(TIME, [], { parada: true }), t + 600); assert.equal(equipe.caixas, 0, 'parada geral tira a caixa em trânsito'); assert.equal(equipe.parada, true);
});

test('caixas da mesma cena se encadeiam: a integrada só sai depois que a do dev chega', async () => {
  const { equipe } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); let t = rodar(equipe, 300, 0);
  equipe.atualizar(cenaCom(TIME, [{ id: 'd', de: 'dev-1', para: 'integracao', tipo: 'entrega' }, { id: 'i', de: 'integracao', para: 'revisao', tipo: 'entrega' }]), t);
  const [dev, integrada] = equipe.grupo.children.slice(-2); let juntas = false; let saiu = false;
  t = rodar(equipe, 60000, t, () => { if (integrada.visible && integrada.parent) { saiu = true; if (dev.parent) juntas = true; } });
  assert.ok(saiu); assert.equal(juntas, false); assert.equal(equipe.caixas, 0);
});

test('outra demanda na tela: somem bancadas, gente e caixas da anterior, sem reencenar', async () => {
  const { equipe, mov } = await montar();
  const seis = Array.from({ length: 6 }, (_, i) => agente(`dev-${i + 1}`, 'build', i, 'ocioso'));
  equipe.atualizar(cenaCom(seis, [], { demanda: 'a' }), 0); let t = rodar(equipe, 300, 0);
  equipe.atualizar(cenaCom(seis, [{ id: 'x', de: 'dev-1', para: 'integracao', tipo: 'entrega' }], { demanda: 'a' }), t); t = rodar(equipe, 600, t);
  equipe.atualizar(cenaCom(seis.slice(0, 2), [{ id: 'y', de: 'dev-1', para: 'integracao', tipo: 'entrega' }], { demanda: 'b' }), t);
  assert.equal(mov.contagens.build, 2); assert.equal(equipe.caixas, 0); assert.deepEqual(equipe.chaves(), ['dev-1', 'dev-2']);
  assert.deepEqual(['dev-1', 'dev-2'].map((k) => mov.posicao(k).lugar), ['build:0', 'build:1']); assert.equal(mov.ativo(), false);
});

test('luz do verify: acende com o hub trabalhando ou pensando, menos no E2E', async () => {
  const { mundo, mov } = await montar();
  const cortina = []; mundo.atualizar(cenaCom([]), mov.contagens); mundo.grupo.traverse((o) => { if (o.material?.opacity === 0.16) cortina.push(o.material); });
  assert.equal(new Set(cortina).size, 1);
  for (const [status, estagio, aceso] of [['pensando', 'build', true], ['trabalhando', 'build', true], ['pensando', 'e2e', false], ['ocioso', 'build', false]]) {
    mundo.atualizar(cenaCom([agente('hub', 'integracao', 0, status, 'node')], [], { placar: { estagio } }), mov.contagens);
    assert.equal(cortina[0].opacity === 0.42, aceso, `${status} em ${estagio}`);
  }
});

test('dev que ainda está na esteira não recebe segunda viagem (ficaria preso)', () => {
  const mov = criarMovimento(); mov.definirEstacoes({ build: 1 }); mov.colocar('d', 'build:0');
  assert.equal(mov.missao('d', ['carga:0'], 0, 600), true); let segunda = null;
  simular(mov, 40000, 0, (t) => { if (segunda === null && mov.posicao('d').lugar === 'carga:0') segunda = mov.missao('d', ['carga:0'], t); });
  assert.equal(segunda, false); assert.equal(mov.posicao('d').lugar, 'build:0'); assert.equal(mov.ativo(), false);
});

test('mais de 12 caixas de uma vez: nenhuma se perde', async () => {
  const { equipe } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); const t = rodar(equipe, 300, 0);
  equipe.atualizar(cenaCom(TIME, Array.from({ length: 14 }, (_, i) => ({ id: `g${i}`, de: 'reviewer', para: i % 2 ? 'dev-1' : 'dev-2', tipo: 'gaps' }))), t);
  assert.equal(equipe.caixas, 14); rodar(equipe, 200000, t); assert.equal(equipe.caixas, 0);
});

test('recriar a equipe (troca de tema) no meio de uma saída não deixa corpo órfão', async () => {
  const { equipe, mov, THREE, paleta } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); const t = rodar(equipe, 300, 0);
  const menos = cenaCom(TIME.filter((a) => a.chave !== 'dev-2')); equipe.atualizar(menos, t); equipe.destruir();
  const { criarEquipe } = await import('../plugin/estudio/public/fabrica/equipe.js');
  const nova = criarEquipe(THREE, { paleta, mov }); nova.atualizar(menos, t); rodar(nova, 1000, t);
  assert.deepEqual(mov.chaves().sort(), menos.agentes.map((a) => a.chave).sort());
});

test('A2: a caixa da reprovação chega à bancada do dev dono, e só à dele', async () => {
  const { equipe, mov, THREE } = await montar();
  equipe.atualizar(cenaCom(TIME), 0); let t = rodar(equipe, 300, 0);
  equipe.atualizar(cenaCom(TIME, [{ id: 'g', de: 'reviewer', para: 'dev-2', tipo: 'gaps' }]), t);
  const raiz = equipe.grupo.children[equipe.grupo.children.length - 1]; let fim = null;
  rodar(equipe, 60000, t, () => { if (equipe.caixas) fim = raiz.position.clone(); });
  const p = mov.planta.lugares.get('build:1'); const q = mov.planta.lugares.get('build:0');
  assert.ok(fim.distanceTo(new THREE.Vector3(p.x, 0, p.z)) < 1.3); assert.ok(fim.distanceTo(new THREE.Vector3(q.x, 0, q.z)) > 1.3);
});

test('fechar libera toda geometria, material e textura', async () => {
  const { THREE, equipe, mundo, mov } = await montar();
  const c = cenaCom(TIME.map((a) => ({ ...a, status: 'esperando_voce' })), [], { conserto: [{ slug: 'x', motivo: 'y' }] });
  equipe.atualizar(c, 0); mundo.atualizar(c, mov.contagens); rodar(equipe, 300, 0);
  const vistos = new Map(); const anotar = (x) => { if (x?.addEventListener && !vistos.has(x)) { vistos.set(x, false); x.addEventListener('dispose', () => vistos.set(x, true)); } };
  for (const g of [equipe.grupo, mundo.grupo]) g.traverse((o) => { anotar(o.geometry); anotar(o.material); anotar(o.material?.map); if (o instanceof THREE.InstancedMesh) anotar(o); });
  assert.ok(vistos.size > 30); equipe.destruir(); mundo.destruir();
  assert.deepEqual([...vistos].filter(([, ok]) => !ok).map(([x]) => x.type || x.constructor.name), []);
});

test('three: gzip, sem gzip e revalidação pela versão', { timeout: 60000 }, async () => {
  await import('./home-temp.mjs');
  const { mkdirSync, mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  process.env.AGY_SDLC_ESTUDIO_REGISTRAR = '0';
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const { request } = await import('node:http');
  const repo = join(mkdtempSync(join(tmpdir(), 'agy-three-')), 'app');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{"pr_base":"main"}');
  const e = await iniciarEstudio(repo, await portaLivre(45200 + Math.floor(Math.random() * 600), 100));
  const pedir = (headers) => new Promise((ok, falha) => request({ host: '127.0.0.1', port: e.porta, path: '/vendor/three/three.core.js', headers }, (r) => { const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => ok({ status: r.statusCode, h: r.headers, corpo: Buffer.concat(b) })); }).on('error', falha).end());
  try {
    const gz = await pedir({ 'accept-encoding': 'gzip, br' });
    const cru = await pedir({});
    const { gunzipSync } = await import('node:zlib');
    assert.equal(gz.h['content-encoding'], 'gzip');
    assert.ok(gz.corpo.length < cru.corpo.length / 3 && gunzipSync(gz.corpo).equals(cru.corpo));
    assert.equal(cru.h['content-encoding'], undefined);
    const de = await pedir({ 'if-none-match': `W/${gz.h.etag}` });
    assert.equal(de.status, 304); assert.equal(de.corpo.length, 0);
    assert.equal((await pedir({ 'if-none-match': '"outra"' })).status, 200);
  } finally { e.fechar(); }
});
