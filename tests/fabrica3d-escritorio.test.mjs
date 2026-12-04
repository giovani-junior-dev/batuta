// Fábrica 3D como escritório: tela dos monitores, freios no SSE, trilha das etapas, mascote voxel, pessoas e momentos.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demandas, freiosDaTela, grafoDemanda, telaDoAgente } from '../plugin/estudio/modelo.mjs';

const AGORA = Date.parse('2026-12-04T12:00:00Z');
const ev = (seg, e) => ({ t: new Date(AGORA - seg * 1000).toISOString(), ...e });
const RAIZ = 'C:\\proj\\wt\\dev-1';

// ---------- tela do monitor ----------
test('tela: últimos passos da sessão, com a ação segura do balão, sem argumento nem token', () => {
  const lista = [
    ev(90, { tipo: 'inicio', cwd: '/velho' }), ev(80, { tipo: 'passo', ferramenta: 'edit_file', titulo: '/velho/x.js', status: 'completed' }),
    ev(60, { tipo: 'inicio', cwd: RAIZ }),
    ev(50, { tipo: 'passo', ferramenta: 'run_command', titulo: 'npm test --token segredo123 ghp_abcdefghijklmnopqrstuvwxyz0123456789', status: 'in_progress' }),
    ev(49, { tipo: 'passo', ferramenta: 'run_command', titulo: 'npm test --token segredo123', status: 'failed' }),
    ev(40, { tipo: 'passo', ferramenta: 'edit_file', titulo: `${RAIZ}\\src\\app.js`, status: 'completed' }),
    ev(39, { tipo: 'passo', ferramenta: 'edit_file', titulo: `${RAIZ}\\src\\app.js`, status: 'completed' }),
    ev(30, { tipo: 'permissao', decisao: 'negar', regra: 'rm -rf /', alvo: 'rm -rf / --senha=x' }),
    ev(20, { tipo: 'texto', trecho: 'vou pensar com a chave sk-ant-123' }),
    ev(10, { tipo: 'cutucada', motivo: 'parado há 5 min' }), ev(9, { tipo: 'relancado', motivo: 'processo caiu' }),
    ev(5, { tipo: 'erro', fase: 'cota', erro: 'quota reached token=abc' }), ev(4, { tipo: 'erro', fase: 'qualquer coisa', erro: 'x' }),
    ev(1, { tipo: 'passo', ferramenta: 'write', titulo: 'write', status: 'pending' }),
  ];
  const tela = telaDoAgente(lista, 20);
  assert.deepEqual(tela.map((l) => [l.tipo, l.texto, !!l.falhou]), [
    ['rodar', 'Rodar npm test', false], ['rodar', 'Rodar npm test', true], ['editar', 'Editar src/app.js', false],
    ['negado', undefined, false], ['cutucada', undefined, false], ['relancado', undefined, false], ['erro', 'cota', false], ['erro', 'infra', false],
  ], 'sessão anterior, fala, pendente e repetição seguida não entram');
  assert.equal(tela[2].h, '11:59:21', 'repetição seguida só atualiza a hora');
  const json = JSON.stringify(tela);
  for (const segredo of ['segredo123', 'ghp_', 'rm -rf', 'senha', 'sk-ant', 'abc', 'velho']) assert.ok(!json.includes(segredo), segredo);
  assert.equal(telaDoAgente(lista).length, 6, 'padrão: 6 linhas, as mais novas');
  assert.deepEqual(telaDoAgente([]), []);
});

test('modelo: cada agente leva tela, cutucadas e relançamentos; a lista de demandas diz quem espera o dono', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fab-esc-'));
  const pasta = join(repo, 'specs', 'todo');
  mkdirSync(join(pasta, 'tarefas'), { recursive: true });
  writeFileSync(join(pasta, 'tarefas', 'dev-1.md'), '# dev-1\n');
  writeFileSync(join(pasta, 'pipeline.json'), JSON.stringify({ slug: 'todo', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 1, historico: [], branch: 'feat/todo', base: 'main', espera_dono: { motivo: 'x' } }));
  writeFileSync(join(pasta, '.lock'), '');
  const base = join(pasta, 'runs', 'build', 'dev-1'); mkdirSync(base, { recursive: true });
  writeFileSync(join(base, 'sessao.json'), '{}');
  writeFileSync(join(base, 'eventos.jsonl'), [ev(60, { tipo: 'inicio', cwd: repo }), ev(50, { tipo: 'cutucada', motivo: 'a' }), ev(40, { tipo: 'relancado', motivo: 'b' }), ev(30, { tipo: 'inicio', cwd: repo }), ev(20, { tipo: 'cutucada', motivo: 'c' }), ev(10, { tipo: 'passo', ferramenta: 'read_file', titulo: join(repo, 'a.md'), status: 'completed' })].map((e) => JSON.stringify(e)).join('\n') + '\n');
  const dev = grafoDemanda(repo, 'todo', AGORA).nos.find((n) => n.id === 'dev-1');
  assert.equal(dev.cutucadas, 2, 'o run inteiro conta, não só a sessão atual'); assert.equal(dev.relancados, 1);
  assert.deepEqual(dev.tela.map((l) => l.tipo), ['cutucada', 'ler']);
  assert.equal(demandas(repo)[0].esperaDono, true);
});

// ---------- freios no SSE ----------
test('freios: nada freado é null; parada, dreno, pausa e área protegida aparecem sem texto livre', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fab-freios-'));
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  assert.equal(freiosDaTela(repo, []), null);
  writeFileSync(join(repo, '.agy-sdlc', 'parada.json'), JSON.stringify({ desde: '2026-12-04T10:00:00Z', modo: 'dreno', motivo: 'fim do dia' }));
  assert.deepEqual(freiosDaTela(repo, []), { parada: { modo: 'dreno' }, pausa: null, protegidas: [] }, 'só o modo: nada de texto ou data do arquivo');
  writeFileSync(join(repo, '.agy-sdlc', 'parada.json'), '{ quebrado');
  assert.equal(freiosDaTela(repo, []).parada.modo, 'parado', 'formato desconhecido: falha fechada');
  writeFileSync(join(repo, '.agy-sdlc', 'parada.json'), JSON.stringify({ modo: 'imediata' }));
  writeFileSync(join(repo, '.agy-sdlc', 'pausa.json'), JSON.stringify({ itens: [{ tipo: 'bloqueios', motivo: '3 bloqueadas', desde: '2026-12-04T09:00:00Z', escopo: 'tudo' }] }));
  const f = freiosDaTela(repo, [{ slug: 'auth', esperaDono: true }, { slug: 'feita', esperaDono: true, entregue: true }, { slug: 'livre' }], AGORA);
  assert.deepEqual(f, { parada: { modo: 'imediata' }, pausa: { tudo: true, tipos: ['bloqueios'] }, protegidas: ['auth'] });
});

test('freios: o SSE do Estúdio manda o campo junto com o grafo', () => {
  const fonte = readFileSync(fileURLToPath(new URL('../plugin/estudio/server.mjs', import.meta.url)), 'utf8');
  assert.match(fonte, /freios: freiosDaTela\(repo, lista\)/);
});

// ---------- cena: trilha, freios, tela e fila no idioma da tela ----------
import { cenaDe, freiosDe, telaNaLingua, trilhaDe } from '../plugin/estudio/public/fabrica/cena.js';
import { TEXTOS } from '../plugin/estudio/public/fabrica/textos.js';
import { buildCom3Devs } from './estado-fake.mjs';
const em = (lingua) => (k, v = {}) => (TEXTOS[lingua][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');

test('trilha: feito, atual e próximo; tentativa que falhou aparece; parada vira "falhou"; entrega no fim', () => {
  const g = { slug: 'todo', estado: 'rodando', estagio: 'review', estagios: ['build', 'review', 'e2e', 'aprovar'], tentativa: 2, entrega: null,
    historico: [{ estagio: 'build', tentativa: 1, resultado: 'fail', motivo: 'verify' }, { estagio: 'build', tentativa: 2, resultado: 'pass' }] };
  const tr = trilhaDe(g);
  assert.deepEqual(tr.etapas.map((e) => [e.id, e.estado, e.tentativas, e.falhas]), [['build', 'feito', 2, 1], ['review', 'atual', 1, 0], ['e2e', 'proximo', 0, 0], ['aprovar', 'proximo', 0, 0], ['entrega', 'proximo', 0, 0]]);
  assert.equal(tr.etapas[0].detalhe, '1 de 2 falharam'); assert.equal(tr.etapas[1].nome, 'revisão');
  assert.equal(trilhaDe({ ...g, estado: 'bloqueado' }).etapas[1].estado, 'falhou');
  assert.ok(trilhaDe({ ...g, estado: 'concluido', entrega: { sha: 'x' } }).etapas.every((e) => e.estado === 'feito'));
  assert.equal(trilhaDe({ slug: null, estagios: [] }), null);
  assert.equal(trilhaDe(g, em('en')).etapas[0].detalhe, '1 of 2 failed');
  assert.equal(trilhaDe(g, em('es')).etapas[0].detalhe, '1 de 2 fallaron');
});

test('freios na cena: dreno é âmbar, parada é vermelho, área protegida pede o dono; a legenda abre com o freio', () => {
  assert.equal(freiosDe(null), null);
  assert.deepEqual(freiosDe({ parada: { modo: 'dreno' }, pausa: null, protegidas: [] }), { titulo: 'Fechando', sub: 'termina o que está em andamento', grave: false, luz: 'ambar', protegidas: [] });
  assert.equal(freiosDe({ parada: { modo: 'imediata' }, protegidas: [] }).luz, 'vermelho');
  assert.equal(freiosDe({ pausa: { tudo: false, tipos: ['limite'] }, protegidas: [] }, em('en')).titulo, 'Deliveries paused');
  const p = freiosDe({ protegidas: ['a', 'b', 'c', 'd'] });
  assert.equal(p.titulo, 'Área protegida'); assert.equal(p.sub, 'só você entrega: a, b, c…'); assert.equal(p.luz, null);
  const e = buildCom3Devs(); e.freios = { parada: { modo: 'parado' }, pausa: null, protegidas: [] };
  const c = cenaDe(e);
  assert.equal(c.freios.titulo, 'Parado'); assert.match(c.legenda, /^Parado, /);
});

test('tela no idioma: ação traduzida, tipos fixos por chave; o orquestrador diz por que espera', () => {
  const tela = [{ h: '10:00:01', tipo: 'editar', texto: 'Editar src/a.js' }, { h: '10:00:02', tipo: 'negado' }, { h: '10:00:03', tipo: 'erro', texto: 'cota' }, { h: '10:00:04', tipo: 'rodar', texto: 'Rodar npm test', falhou: true }];
  assert.deepEqual(telaNaLingua(tela, em('en')).map((l) => l.texto), ['Edit src/a.js', 'Permission denied', 'Quota reached', 'Run npm test']);
  assert.deepEqual(telaNaLingua(tela, em('es')).map((l) => l.texto), ['Editar src/a.js', 'Permiso denegado', 'Cuota agotada', 'Ejecutar npm test']);
  assert.equal(telaNaLingua(tela, em('pt'))[3].falhou, true);
  const e = buildCom3Devs(); const orq = e.grafo.nos.find((n) => n.id === 'orq'); orq.estado = 'aprovando'; e.vez = { vez: 'voce', slug: 'todo' };
  assert.equal(cenaDe(e).agentes.find((a) => a.chave === 'orq').espera, 'todo: sua vez');
  e.nav = { pedido: { id: 1 } }; assert.equal(cenaDe(e, null, em('en')).agentes.find((a) => a.chave === 'orq').espera, 'Asks for the browser');
});

// ---------- mascote ----------
import { CORES_MASCOTE, moldarMascote, retangulosMascote, VOXEL } from '../plugin/estudio/public/fabrica/mascote.js';
import vm from 'node:vm';

test('mascote: mesmos retângulos e cores do mascote do site (grade 12 x 9), com o braço direito à parte', () => {
  const fonte = readFileSync(fileURLToPath(new URL('../site/palco-pixel.js', import.meta.url)), 'utf8');
  const cores = /const TERRA = [^\n]+/.exec(fonte)[0];
  const corpo = /const mascote = \(pisca\) => tela2\(72, 54, \(\) => \{\n([\s\S]*?)\n  \}\);/.exec(fonte)[1];
  const desenho = (pisca) => { const out = []; vm.runInNewContext(`${cores}; ${corpo}`, { r: (x, y, w, h, cor) => out.push([x, y, w, h, String(cor).toLowerCase()]), pisca }); return out; };
  const nosso = (pisca) => retangulosMascote(pisca).filter((r) => r.parte !== 'bracoD').map((r) => [r.x, r.y, r.w, r.h, r.cor.toLowerCase()]);
  for (const pisca of [false, true]) assert.deepEqual(nosso(pisca).sort(), desenho(pisca).sort(), pisca ? 'piscando' : 'aberto');
  const todos = retangulosMascote();
  assert.ok(todos.every((r) => r.x >= 0 && r.x + r.w <= 72 && r.y >= 0 && r.y + r.h <= 54), 'cabe em 12 x 9 pixels de 6');
  const braco = todos.filter((r) => r.parte === 'bracoD'); const esq = todos.filter((r) => r.parte === 'corpo' && r.x === 0);
  assert.deepEqual(braco.map((r) => [72 - r.x - r.w, r.y, r.w, r.h, r.cor]), esq.map((r) => [r.x, r.y, r.w, r.h, r.cor]), 'braço direito espelha o esquerdo');
  assert.equal(CORES_MASCOTE.terra, '#D97757');
});

test('mascote 3D: um pixel do site vira um voxel, centrado e com as peças nas juntas', async () => {
  const THREE = await import('../plugin/estudio/node_modules/three/build/three.module.js');
  const { criarMontador } = await import('../plugin/estudio/public/fabrica/mundo.js');
  const g = moldarMascote(() => criarMontador(THREE), (c) => new THREE.Color(c));
  g.corpo.computeBoundingBox(); const b = g.corpo.boundingBox;
  assert.ok(Math.abs(b.max.y - 8 * VOXEL) < 0.01, 'topo do corpo (a linha de cima da grade é vazia)'); assert.ok(Math.abs(b.max.z - 2 * VOXEL) < 0.01, '4 voxels de fundo'); assert.ok(Math.abs(b.min.y - 3 * VOXEL) < 0.01, 'corpo começa no quadril');
  assert.ok(Math.abs(b.min.x + 6 * VOXEL) < 0.01 && Math.abs(b.max.x - 4 * VOXEL) < 0.02, 'braço esquerdo no corpo, o direito à parte');
  assert.equal(g.pernasX.length, 4); assert.ok(Math.abs(g.altura - 9 * VOXEL) < 1e-9); assert.ok(Math.abs(g.largura - 12 * VOXEL) < 1e-9);
  g.perna.computeBoundingBox(); assert.ok(Math.abs(g.perna.boundingBox.min.y + 2 * VOXEL) < 0.01, 'perna de 2 pixels a partir do quadril');
});

// ---------- pessoas ----------
import { aparencia, CABELOS, pose, poseMascote, ROUPAS } from '../plugin/estudio/public/fabrica/equipe.js';

test('pessoas: aparência fixa por chave, variada entre agentes; roupa e acessório pelo papel', () => {
  assert.deepEqual(aparencia('dev-1', 'dev'), aparencia('dev-1', 'dev'));
  const devs = Array.from({ length: 16 }, (_, i) => aparencia(`dev-${i + 1}`, 'dev'));
  assert.ok(new Set(devs.map((a) => a.cabelo)).size >= 3, 'cabelos variam'); assert.ok(new Set(devs.map((a) => a.pele)).size >= 3, 'peles variam');
  assert.ok(new Set(devs.map((a) => a.roupa)).size >= 3, 'cores de roupa variam');
  for (const [papel, r] of Object.entries(ROUPAS)) { const a = aparencia('x', papel); assert.equal(a.peca, r.peca); assert.equal(a.acessorio, r.acessorio); assert.ok(r.cores.includes(a.roupa)); }
  assert.ok(devs.every((a) => CABELOS.includes(a.cabelo)));
});

test('animação por estado: digitando, pensando, andando, parado, bloqueado, esperando, concluído, falhou e sentado', () => {
  const f = (status, extra = {}) => pose({ status, papel: 'dev', fase: 0, ...extra }, 1.3);
  const assinatura = (r) => JSON.stringify(Object.values(r).map((x) => x.toFixed(2)));
  const estados = ['trabalhando', 'pensando', 'esperando_voce', 'bloqueado', 'falhou', 'entregou', 'ocioso'].map((s) => assinatura(f(s)));
  assert.equal(new Set(estados).size, 7, 'cada status tem a sua pose');
  assert.notEqual(assinatura(f('ocioso', { andando: true })), assinatura(f('ocioso')));
  const sentado = f('trabalhando', { sentado: true }); assert.ok(sentado.pd < -1.2 && sentado.pe < -1.2 && sentado.y < 0, 'sentado: pernas para a frente e quadril baixo');
  const m = (status, extra = {}) => poseMascote({ status, ...extra }, 1.3);
  assert.ok(m('esperando_voce').braco > 1.4, 'mascote acena para o dono'); assert.ok(m('ocioso', { andando: true }).pernas !== 0);
  assert.equal(m('falhou').olhos, 0.17); assert.ok(poseMascote({ status: 'trabalhando' }, 4.25).olhos < 1, 'pisca');
  assert.equal(poseMascote({ status: 'ocioso' }, 4.25).olhos, 1, 'parado não pisca (não há quadros correndo)');
});

// ---------- palco sem WebGL: monitores, momentos, freios e sinais ----------
async function montar({ reduzido = false } = {}) {
  const THREE = await import('../plugin/estudio/node_modules/three/build/three.module.js');
  const { criarMundo, lerPaleta } = await import('../plugin/estudio/public/fabrica/mundo.js');
  const { criarEquipe } = await import('../plugin/estudio/public/fabrica/equipe.js');
  const { criarMovimento } = await import('../plugin/estudio/public/fabrica/movimento.js');
  const pinturas = { n: 0 };
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? () => { pinturas.n++; } : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const paleta = lerPaleta(THREE, () => ''); const mov = criarMovimento({ reduzido });
  return { THREE, pinturas, mov, mundo: criarMundo(THREE, { paleta, idioma: 'pt', novaTela: (width, height) => ({ width, height, getContext: () => ctx }) }), equipe: criarEquipe(THREE, { paleta, mov, reduzido }) };
}
const ag = (chave, estacao, assento, status, extra = {}) => ({ chave, papel: chave.replace(/-\d+$/, ''), motor: chave === 'orq' ? 'Claude' : 'agy', estacao, assento, status, acao: null, noId: chave, tela: [], ...extra });
const cenaCom = (agentes, extra = {}) => ({ demanda: 'd', parada: false, agentes, caixas: [], fila: { total: 0, mostradas: 0, itens: [] }, conserto: [], placar: {}, legenda: '', trilha: null, freios: null, painel: {}, textos: {}, ...extra });

test('monitor: pinta o log do dev da mesa e só repinta quando a tela muda; cursor só com o agente ativo', async () => {
  const { mundo, mov, pinturas } = await montar();
  mov.definirEstacoes({ build: 2 });
  const tela = [{ h: '10:00:00', tipo: 'editar', texto: 'Editar src/a.js' }];
  const c1 = cenaCom([ag('dev-1', 'build', 0, 'trabalhando', { tela }), ag('dev-2', 'build', 1, 'ocioso')]);
  mundo.atualizar(c1, mov.contagens); const depois1 = pinturas.n; assert.ok(depois1 > 0);
  mundo.atualizar(c1, mov.contagens); mundo.atualizar(cenaCom(c1.agentes.map((a) => ({ ...a }))), mov.contagens);
  assert.equal(pinturas.n, depois1, 'mesma tela: nenhum fillText');
  const c2 = cenaCom([ag('dev-1', 'build', 0, 'trabalhando', { tela: [...tela, { h: '10:00:05', tipo: 'rodar', texto: 'Rodar npm test' }] }), c1.agentes[1]]);
  mundo.atualizar(c2, mov.contagens); assert.ok(pinturas.n > depois1, 'linha nova repinta');
  assert.equal(mundo.emLaco, true, 'cursor piscando');
  mundo.atualizar(cenaCom(c2.agentes.map((a) => ({ ...a, status: 'ocioso' }))), mov.contagens); assert.equal(mundo.emLaco, false);
  mundo.destruir();
});

test('freios no escritório: placa na recepção e luz do rack acendem e apagam', async () => {
  const { mundo, mov, THREE } = await montar();
  const achar = () => { const r = {}; mundo.grupo.traverse((o) => { if (o.geometry?.type === 'SphereGeometry' && o.material?.isMeshBasicMaterial && !o.material.map) r.farol = o; if (o.geometry?.parameters?.width === 2.4 && o.geometry?.parameters?.height === 0.9) r.placa = o; }); return r; };
  mundo.atualizar(cenaCom([]), mov.contagens); const { farol, placa } = achar();
  assert.ok(farol && placa); assert.equal(placa.visible, false);
  const cinza = farol.material.color.getHex();
  mundo.atualizar(cenaCom([], { freios: { titulo: 'Parado', sub: 'x', grave: true, luz: 'vermelho', protegidas: [] } }), mov.contagens);
  assert.equal(placa.visible, true); assert.notEqual(farol.material.color.getHex(), cinza);
  mundo.atualizar(cenaCom([], { freios: { titulo: 'Área protegida', sub: 'y', grave: false, luz: null, protegidas: ['a'] } }), mov.contagens);
  assert.equal(placa.visible, true); assert.equal(farol.material.color.getHex(), cinza, 'área protegida não acende o rack');
  mundo.atualizar(cenaCom([]), mov.contagens); assert.equal(placa.visible, false);
  assert.ok(THREE);
});

test('momentos: confete ao entregar e fumaça ao falhar, só na virada; nada com menos movimento', async () => {
  const rodar = (equipe, ms, t0) => { for (let t = t0; t < t0 + ms; t += 33) equipe.passo(33, t); return t0 + ms; };
  const { equipe } = await montar();
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'entregou'), ag('reviewer', 'revisao', 0, 'trabalhando')]), 0); let t = rodar(equipe, 300, 0);
  assert.equal(equipe.momentos, 0, 'abrir a visão não repete nada');
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'entregou'), ag('reviewer', 'revisao', 0, 'falhou')]), t); t = rodar(equipe, 66, t);
  assert.equal(equipe.momentos, 1, 'fumaça de quem falhou'); assert.equal(equipe.ativo, true);
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'trabalhando'), ag('reviewer', 'revisao', 0, 'falhou')]), t); t = rodar(equipe, 66, t);
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'entregou'), ag('reviewer', 'revisao', 0, 'falhou')]), t); t = rodar(equipe, 66, t);
  assert.equal(equipe.momentos, 2, 'confete de quem entregou');
  rodar(equipe, 2500, t); assert.equal(equipe.momentos, 0, 'somem sozinhos');
  const r = await montar({ reduzido: true });
  r.equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'trabalhando')]), 0); rodar(r.equipe, 100, 0);
  r.equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'entregou')]), 100); rodar(r.equipe, 100, 100);
  r.equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'falhou')]), 200); rodar(r.equipe, 100, 200);
  assert.equal(r.equipe.momentos, 0, 'prefers-reduced-motion: sem confete nem fumaça');
});

test('figuras: orquestrador é o mascote (4 pernas, sem cabeça), hub é o rack, dev senta; o sinal muda com o motivo do bloqueio', async () => {
  const rodar = (equipe, ms, t0) => { for (let t = t0; t < t0 + ms; t += 33) equipe.passo(33, t); return t0 + ms; };
  const { equipe, mov, THREE } = await montar();
  const time = [ag('orq', 'aprovacao', 0, 'ocioso'), ag('hub', 'integracao', 0, 'ocioso'), ag('dev-1', 'build', 0, 'bloqueado', { bloqueadoPor: 'permissao' })];
  equipe.atualizar(cenaCom(time), 0); rodar(equipe, 200, 0);
  const perto = (o, q) => Math.abs(o.position.x - q.x) < 1e-6 && Math.abs(o.position.z - q.z) < 1e-6;
  const raizDe = (chave) => equipe.grupo.children.find((o) => o.isGroup && perto(o, mov.posicao(chave)));
  const pecas = (g) => g.children.filter((o) => o.isMesh);
  const tronco = (chave) => raizDe(chave).children.find((o) => o.isGroup);
  // Mascote: 4 pernas presas à raiz; no tronco, corpo, olhos e braço direito (nenhuma cabeça).
  assert.equal(pecas(raizDe('orq')).length, 4, 'quatro pernas'); assert.equal(pecas(tronco('orq')).length, 3, 'corpo, olhos e braço: sem cabeça');
  // Pessoa: duas pernas; no tronco, corpo, cabeça e dois braços.
  assert.equal(pecas(raizDe('dev-1')).length, 2); assert.equal(pecas(tronco('dev-1')).length, 4);
  // Rack: sem pernas; gabinete e a fileira de LEDs (material sem luz, que pisca).
  assert.equal(pecas(raizDe('hub')).length, 0); const rack = pecas(tronco('hub'));
  assert.equal(rack.length, 2); assert.ok(rack[1].material instanceof THREE.MeshBasicMaterial, 'LEDs');
  const sinal = () => { const q = mov.posicao('dev-1'); return equipe.grupo.children.find((o) => o.isMesh && perto(o, q) && o.position.y > 2); };
  const geoPermissao = sinal().geometry;
  assert.ok(sinal().visible);
  equipe.atualizar(cenaCom(time.map((a) => (a.chave === 'dev-1' ? { ...a, bloqueadoPor: 'cota' } : a))), 300); rodar(equipe, 100, 300);
  assert.notEqual(sinal().geometry, geoPermissao, 'cadeado vira ampulheta');
  assert.equal(mov.posicao('dev-1').lugar, 'build:0');
});

// ---------- textos e tema ----------
test('textos: chaves novas nos três idiomas, sem sobras do tema musical', () => {
  const chaves = (l) => Object.keys(TEXTOS[l]).sort();
  assert.deepEqual(chaves('en'), chaves('pt')); assert.deepEqual(chaves('es'), chaves('pt'));
  for (const k of ['fab.tela.negado', 'fab.trilha.falhas', 'fab.freio.dreno', 'fab.espera.navegador', 'fab.card.ultimas', 'fab.leg.coordenando']) assert.ok(TEXTOS.pt[k] && TEXTOS.en[k] && TEXTOS.es[k], k);
  assert.ok(!('fab.leg.conduzindo' in TEXTOS.pt));
});

test('nenhuma palavra do tema musical no código do escritório (plugin/estudio/public/fabrica)', () => {
  const pasta = fileURLToPath(new URL('../plugin/estudio/public/fabrica/', import.meta.url));
  const proibidas = /maestro|batuta|piano|partitura|cortina|gongo|metr[oô]nomo|pauta|regente|regendo|p[oó]dio|sinfoni|orquestra[lçs]|m[uú]sica|conduzindo|conducting/i;
  for (const nome of readdirSync(pasta)) {
    const texto = readFileSync(join(pasta, nome), 'utf8');
    const linha = texto.split('\n').findIndex((l) => proibidas.test(l));
    assert.equal(linha, -1, `${nome}:${linha + 1} ${texto.split('\n')[linha]?.match(proibidas)?.[0]}`);
  }
});


// ---------- correções da revisão ----------
const inst = (g) => { const r = []; g.traverse((o) => { if (o.isInstancedMesh) r.push(o); }); return r; };

test('M1: confete e fumaça terminam mesmo com a fábrica parando, e nada sobra na cena', async () => {
  const rodar = (equipe, ms, t0) => { for (let t = t0; t < t0 + ms; t += 33) equipe.passo(33, t); return t0 + ms; };
  const { equipe } = await montar();
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'trabalhando')]), 0); let t = rodar(equipe, 300, 0);
  equipe.atualizar(cenaCom([ag('dev-1', 'build', 0, 'falhou')], { parada: true }), t); t = rodar(equipe, 66, t);
  assert.equal(equipe.momentos, 1); assert.equal(equipe.ativo, true, 'o laço segue até o momento acabar');
  rodar(equipe, 5000, t);
  assert.equal(equipe.momentos, 0); assert.equal(inst(equipe.grupo).length, 0, 'nenhum InstancedMesh sobrando'); assert.equal(equipe.ativo, false);
});
test('B3: cada fumaça tem o próprio material, descartado quando ela acaba', async () => {
  const rodar = (equipe, ms, t0) => { for (let t = t0; t < t0 + ms; t += 33) equipe.passo(33, t); return t0 + ms; };
  const { equipe } = await montar();
  const dois = (st) => cenaCom([ag('dev-1', 'build', 0, st), ag('dev-2', 'build', 1, st)]);
  equipe.atualizar(dois('trabalhando'), 0); let t = rodar(equipe, 300, 0);
  equipe.atualizar(dois('falhou'), t); t = rodar(equipe, 66, t);
  const mats = inst(equipe.grupo).map((m) => m.material);
  assert.equal(mats.length, 2); assert.notEqual(mats[0], mats[1]);
  const descartados = new Set(); for (const m of mats) m.addEventListener('dispose', () => descartados.add(m));
  rodar(equipe, 3000, t); assert.equal(descartados.size, 2);
});
test('M2: o monitor vazio vem da cena no idioma da tela e repinta ao trocar de idioma', async () => {
  const THREE = await import('../plugin/estudio/node_modules/three/build/three.module.js');
  const { criarMundo, lerPaleta } = await import('../plugin/estudio/public/fabrica/mundo.js');
  const { criarMovimento } = await import('../plugin/estudio/public/fabrica/movimento.js');
  const escritos = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (s) => escritos.push(s) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const mundo = criarMundo(THREE, { paleta: lerPaleta(THREE, () => ''), idioma: 'pt', novaTela: (width, height) => ({ width, height, getContext: () => ctx }) });
  const mov = criarMovimento(); mov.definirEstacoes({ build: 1 });
  const dev = [ag('dev-1', 'build', 0, 'ocioso')];
  mundo.atualizar(cenaCom(dev, { textos: { telaVazia: em('pt')('fab.tela.vazia') } }), mov.contagens);
  assert.ok(escritos.includes('Nenhum passo ainda'));
  escritos.length = 0; mundo.atualizar(cenaCom(dev, { textos: { telaVazia: em('es')('fab.tela.vazia') } }), mov.contagens);
  assert.ok(escritos.includes('Sin pasos todavía'), 'troca de idioma repinta');
  assert.equal(cenaDe(buildCom3Devs(), null, em('en')).textos.telaVazia, 'No steps yet');
});
test('B1: só o orquestrador leva o motivo de "esperando você"; os outros ficam com a ação ou o bloqueio', () => {
  const e = buildCom3Devs(); e.vez = { vez: 'voce', slug: 'todo' };
  e.grafo.nos.find((n) => n.id === 'orq').estado = 'atencao'; e.grafo.nos.find((n) => n.id === 'dev-1').estado = 'atencao';
  const c = cenaDe(e);
  assert.equal(c.agentes.find((a) => a.chave === 'orq').espera, 'todo: sua vez');
  const dev = c.agentes.find((a) => a.chave === 'dev-1'); assert.equal(dev.status, 'esperando_voce'); assert.equal('espera' in dev, false);
});
test('B4: hora fora do formato não vai para a tela', () => {
  const tela = telaDoAgente([{ t: 'lixo<script>', tipo: 'inicio', cwd: RAIZ }, { t: 'lixo<script>', tipo: 'cutucada' }, { t: '2026-12-04T10:11:12.000Z', tipo: 'relancado' }]);
  assert.deepEqual(tela.map((l) => l.h), ['', '10:11:12']);
});
