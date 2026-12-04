import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { grafoDemanda, grafoVazio, demandas } from '../plugin/estudio/modelo.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const FAKE = join(AQUI, 'fake-agy.mjs');
// O Estúdio roda neste processo em vários testes: os terminais dele abrem o agy falso, nunca o agy real
// (sem login, o real fica esperando e segura o teste).
process.env.AGY_SDLC_AGY_BIN ||= `${process.execPath}|${FAKE}`;
// A revisão cruzada usa o OpenCode quando ele está instalado: fora do rodar.mjs o teste chamaria o de verdade e a
// revisão não passaria do estágio. Aqui ele nunca existe.
const SEM_OPENCODE = join(tmpdir(), 'nao-existe', 'opencode');
process.env.AGY_SDLC_OPENCODE_BIN = SEM_OPENCODE;

function projeto(cenario = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-estudio-'));
  const g = (...a) => execFileSync('git', a, { windowsHide: true, cwd: repo, stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/wt/\nspecs/*/runs/\nspecs/*/.lock\n');
  g('add', '.'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main', verify: { cmd: '' }, run: { cmd: 'node -e "require(\'http\').createServer((q,s)=>s.end(\'ok\')).listen({port})"', health: 'http://127.0.0.1:{port}/', port: 18766, timeout_s: 20 } }));
  mkdirSync(join(repo, 'specs', 'todo', 'tarefas'), { recursive: true });
  writeFileSync(join(repo, 'specs', 'todo', 'SPEC.md'), '# SPEC\n');
  writeFileSync(join(repo, 'specs', 'todo', 'tarefas', 'dev-1.md'), '# dev-1\nArquivos seus (só este): index.html\n');
  writeFileSync(join(repo, 'specs', 'todo', 'tarefas', 'dev-2.md'), '# dev-2\nArquivos seus (só este): app.js\n');
  writeFileSync(join(repo, 'cenario.json'), JSON.stringify(cenario));
  const env = { AGY_SDLC_AGY_BIN: `${process.execPath}|${FAKE}`, AGY_SDLC_OPENCODE_BIN: SEM_OPENCODE, FAKE_AGY_CENARIO: join(repo, 'cenario.json'), FAKE_AGY_ESTADO: join(repo, 'estado.json') };
  const hub = (...a) => JSON.parse(execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: repo, env: { ...process.env, ...env }, encoding: 'utf8' }).trim().split('\n').pop());
  return { repo, hub, env };
}

test('modelo: grafo com orquestrador, devs da tarefa, hub e papéis do adw; fios do pipeline', { timeout: 120000 }, () => {
  const { repo, hub } = projeto({ review: ['reprovado', 'aprovado'], dono_gap: 'dev-2' });
  hub('init', 'todo');
  let g = grafoDemanda(repo, 'todo');
  assert.deepEqual(g.nos.map((n) => n.id), ['orq'], 'antes das sessões só existe o orquestrador');
  hub('stage', 'todo');
  g = grafoDemanda(repo, 'todo');
  assert.deepEqual(g.nos.map((n) => n.id), ['orq', 'dev-1', 'dev-2', 'hub'], 'cards nascem com as sessões');
  assert.equal(g.nos.find((n) => n.id === 'dev-1').sub, 'index.html');
  assert.equal(g.nos.find((n) => n.id === 'orq').tipo, 'terminal');
  hub('stage', 'todo');
  g = grafoDemanda(repo, 'todo');
  assert.equal(g.estagio, 'build'); assert.equal(g.tentativa, 2);
  assert.equal(g.nos.find((n) => n.id === 'reviewer').estado, 'reprovado');
  assert.ok(g.fios.some((f) => f.de === 'hub' && f.para === 'dev-2' && f.retorno), 'fio de correção volta ao dono');
  assert.ok(g.nos.find((n) => n.id === 'dev-1').linhas.some((l) => l.tipo === 'negado'), 'terminal mostra a permissão negada');
  writeFileSync(join(repo, '.agy-sdlc', 'estudio.json'), JSON.stringify({ todo: { 'dev-1': { x: 900, y: 600 } } }));
  assert.deepEqual((({ x, y }) => ({ x, y }))(grafoDemanda(repo, 'todo').nos.find((n) => n.id === 'dev-1')), { x: 900, y: 600 });
  assert.equal(demandas(repo)[0].slug, 'todo');
  assert.deepEqual(grafoVazio(repo).nos.map((n) => n.id), ['orq']);
});


/** Espera a condição (verificada a cada 100 ms) até `ms`; termina assim que ela vale. Estourou: falha com `oque`. */
async function esperar(cond, oque, ms = 60000) {
  const fim = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fim) throw new Error(`esperei ${ms / 1000} s e não aconteceu: ${oque}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('controle: mensagem do Estúdio chega ao agente como orientação', { timeout: 120000 }, async () => {
  const { repo, hub, env } = projeto({ demora_dev_ms: 8000 });
  hub('init', 'todo');
  const { spawn } = await import('node:child_process');
  const proc = spawn(process.execPath, [HUB, 'stage', 'todo'], { windowsHide: true, cwd: repo, env: { ...process.env, ...env } });
  let saida = '';
  proc.stdout.on('data', (d) => { saida += d; });
  const base = join(repo, 'specs', 'todo', 'runs', 'build-1', 'dev-1');
  const { existsSync } = await import('node:fs');
  // O agente já recebeu o prompt (evento de texto): a mensagem cai no meio do turno e vira o turno seguinte.
  await esperar(() => existsSync(join(base, 'sessao.json')) && lerJsonl(join(base, 'eventos.jsonl')).some((e) => e.tipo === 'texto'), 'o dev-1 começar o turno');
  writeFileSync(join(base, 'controle.jsonl'), JSON.stringify({ acao: 'mensagem', texto: 'use textContent no rodapé' }) + '\n');
  await new Promise((r) => proc.on('exit', r));
  const r = JSON.parse(saida.trim().split('\n').pop());
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  const ev = lerJsonl(join(base, 'eventos.jsonl'));
  assert.ok(ev.some((e) => e.tipo === 'controle' && e.texto === 'use textContent no rodapé'), 'controle registrado');
  const prompts = ev.filter((e) => e.tipo === 'texto').length;
  assert.ok(prompts >= 2, 'houve um turno extra com a orientação');
});

test('servidor: token, origem e caminhos são exigidos', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const porta = await (await import('../plugin/estudio/server.mjs')).portaLivre(47000 + Math.floor(Math.random() * 1000), 200);
  const e = await iniciarEstudio(repo, porta);
  try {
    const base = `http://127.0.0.1:${porta}`;
    assert.equal((await fetch(`${base}/`)).status, 200, 'página abre sem token');
    assert.equal((await fetch(`${base}/api/demandas`)).status, 403, 'api sem token');
    assert.equal((await fetch(`${base}/api/demandas`, { headers: { 'x-estudio-token': 'errado' } })).status, 403);
    const ok = await fetch(`${base}/api/demandas`, { headers: { 'x-estudio-token': e.token } });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).demandas[0].slug, 'todo');
    assert.equal((await fetch(`${base}/api/demandas`, { headers: { 'x-estudio-token': e.token, origin: 'https://site-malicioso.com' } })).status, 403, 'origem de fora');
    const trav = await fetch(`${base}/api/controle`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: JSON.stringify({ slug: 'todo', run: '..', agente: '..', acao: 'mensagem', texto: 'x' }) });
    assert.equal(trav.status, 404, 'path traversal recusado');
    // Trocar motor: valida motor e modelo e grava o pedido para o hub.
    const runT = join(repo, 'specs', 'todo', 'runs', 'build-1', 'dev-1');
    mkdirSync(runT, { recursive: true });
    writeFileSync(join(runT, 'sessao.json'), JSON.stringify({ motor: 'agy', fim: null }));
    const troca = (b) => fetch(`${base}/api/controle`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: JSON.stringify({ slug: 'todo', run: 'build-1', agente: 'dev-1', acao: 'trocar', ...b }) });
    assert.equal((await troca({ motor: 'xyz' })).status, 400, 'motor inválido');
    assert.equal((await troca({ motor: 'opencode', modelo: 'a b;rm' })).status, 400, 'modelo inválido');
    assert.equal((await troca({ motor: 'opencode', modelo: 'opencode-go/glm-5.3-flash' })).status, 200);
    assert.match(readFileSync(join(runT, 'controle.jsonl'), 'utf8'), /"acao":"trocar","motor":"opencode","modelo":"opencode-go\/glm-5.3-flash"/);
    // Gatilho (webhook/cron) vira intent em rascunho; métricas respondem.
    const gat = (b) => fetch(`${base}/api/gatilho`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    assert.equal((await fetch(`${base}/api/gatilho`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"titulo":"x"}' })).status, 403, 'gatilho exige token');
    assert.equal((await gat({ titulo: '' })).status, 400);
    const g1 = await gat({ titulo: 'Alerta de erro 500', texto: 'checkout caiu', origem: 'sentry', ref: 'sentry:42' });
    assert.equal(g1.status, 201);
    assert.match(readFileSync(join(repo, 'intent', 'alerta-de-erro-500.md'), 'utf8'), /^Status: draft$/m);
    assert.equal((await gat({ titulo: 'Alerta de erro 500', origem: 'sentry', ref: 'sentry:42' })).status, 200, 'mesmo alerta não duplica');
    const met = await (await fetch(`${base}/api/metricas`, { headers: { 'x-estudio-token': e.token } })).json();
    assert.ok(met.resumo && Array.isArray(met.demandas));
    // Anexo de um agente sem terminal (ACP): pela pasta do run; run inexistente ou fora do projeto, 404.
    const anexoAcp = (q) => fetch(`${base}/api/terminal/anexo?${q}&nome=nota.txt`, { method: 'POST', headers: { 'x-estudio-token': e.token }, body: 'oi' });
    const ax = await anexoAcp('slug=todo&run=build-1&agente=dev-1');
    assert.equal(ax.status, 200);
    assert.match((await ax.json()).arquivo, /anexos[\\/].*nota\.txt$/);
    assert.equal((await anexoAcp('slug=todo&run=build-9&agente=dev-1')).status, 404);
    assert.equal((await anexoAcp('slug=todo&run=..&agente=..')).status, 404);
    // Card: o erro de uma sessão anterior no mesmo run (cota) não marca a sessão nova como erro.
    writeFileSync(join(runT, 'eventos.jsonl'), [{ tipo: 'inicio', motor: 'agy' }, { tipo: 'erro', fase: 'cota', erro: 'quota' }, { tipo: 'inicio', motor: 'opencode' }, { tipo: 'passo', titulo: 'x' }].map((x) => JSON.stringify(x)).join('\n') + '\n');
    const { estadoAgente } = await import('../plugin/estudio/modelo.mjs');
    assert.equal(estadoAgente(runT, 'build', 'build', true).estado, 'ativo', 'sessão nova trabalhando');
    rmSync(join(repo, 'specs', 'todo', 'runs'), { recursive: true, force: true });
    const g = await fetch(`${base}/api/grafo?slug=todo&t=${e.token}`);
    assert.equal((await g.json()).nos.length, 1, 'sem sessões: só o orquestrador');
    const lay = await fetch(`${base}/api/layout`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: JSON.stringify({ slug: 'todo', pos: { 'dev-2': { x: 123, y: 45 }, '../x': { x: 1, y: 1 } } }) });
    assert.equal(lay.status, 200);
    const salvo = JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'estudio.json'), 'utf8'));
    assert.equal(salvo.todo['dev-2'].x, 123);
    assert.equal(salvo.todo['../x'], undefined, 'id malicioso descartado');
    // Sem demanda ('*') também salva, e vira o arranjo padrão das próximas demandas.
    const sem = await fetch(`${base}/api/layout`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'application/json' }, body: JSON.stringify({ slug: '*', pos: { orq: { x: 700, y: 300, w: 800, h: 500 } } }) });
    assert.equal(sem.status, 200);
    assert.equal(grafoVazio(repo).nos[0].x, 700, 'orquestrador fica onde foi deixado sem demanda');
    assert.equal(grafoDemanda(repo, 'todo').nos.find((n) => n.id === 'orq').x, 700, 'demanda herda o arranjo do projeto');

    // Terminais: só o binário do agy, só dentro do projeto, id do orquestrador reservado.
    const H = { 'x-estudio-token': e.token, 'content-type': 'application/json' };
    const post = (p, b) => fetch(`${base}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
    assert.equal((await post('/api/pty', { id: 'orq', cwd: repo, args: [] })).status, 400, 'id orq reservado');
    assert.equal((await post('/api/pty', { id: 'x1', cwd: tmpdir(), args: [] })).status, 400, 'cwd fora do projeto');
    const ab = await post('/api/pty', { id: 'todo.build-1.dev-1', cwd: repo, args: ['--agent', 'sdlc-dev'], rotulo: 'dev-1' });
    assert.equal(ab.status, 200, await ab.text());
    assert.equal((await post('/api/pty', { id: 'todo.build-1.dev-1', cwd: repo, args: [] })).status, 409, 'não abre duas vezes');
    assert.equal((await post('/api/pty/escrever', { id: 'todo.build-1.dev-1', dados: 'oi\r' })).status, 200);
    const lista = await (await fetch(`${base}/api/pty`, { headers: H })).json();
    assert.ok(lista.terminais.some((x) => x.id === 'todo.build-1.dev-1' && x.vivo));
    assert.equal((await post('/api/pty/encerrar', { id: 'todo.build-1.dev-1' })).status, 200);
  } finally {
    e.fechar();
  }
});

test('servidor: origem do túnel declarada em AGY_SDLC_ESTUDIO_ORIGENS é aceita; outras não', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const porta = await portaLivre(48000 + Math.floor(Math.random() * 1000), 200);
  process.env.AGY_SDLC_ESTUDIO_ORIGENS = 'https://estudio.exemplo.com/, http://inseguro.com';
  const e = await iniciarEstudio(repo, porta);
  delete process.env.AGY_SDLC_ESTUDIO_ORIGENS;
  try {
    const base = `http://127.0.0.1:${porta}`;
    const com = (origin) => fetch(`${base}/api/demandas`, { headers: { 'x-estudio-token': e.token, origin } }).then((r) => r.status);
    assert.equal(await com('https://estudio.exemplo.com'), 200, 'origem do túnel');
    assert.equal(await com('http://inseguro.com'), 403, 'só https');
    assert.equal(await com('https://outro.com'), 403, 'origem não declarada');
  } finally { e.fechar(); }
});

test('servidor: vídeo e trace do tester saem por /api/evidencia, com Range; caminho fora da lista é recusado', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const pw = join(repo, 'specs', 'todo', 'runs', 'e2e-1', 'tester', 'playwright-mcp');
  mkdirSync(pw, { recursive: true });
  writeFileSync(join(pw, 'video-1.webm'), '0123456789');
  writeFileSync(join(pw, 'trace.zip'), 'PK');
  writeFileSync(join(repo, 'specs', 'todo', 'SPEC.md'), '# segredo');
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const porta = await portaLivre(47000 + Math.floor(Math.random() * 900), 200);
  const e = await iniciarEstudio(repo, porta);
  try {
    const url = (arquivo, t = e.token) => `http://127.0.0.1:${porta}/api/evidencia?slug=todo&run=e2e-1&agente=tester&arquivo=${encodeURIComponent(arquivo)}&t=${t}`;
    const det = await (await fetch(`http://127.0.0.1:${porta}/api/agente?slug=todo&run=e2e-1&agente=tester&t=${e.token}`)).json();
    assert.deepEqual(det.evidencias.map((x) => x.arquivo), ['playwright-mcp/trace.zip', 'playwright-mcp/video-1.webm']);
    const v = await fetch(url('playwright-mcp/video-1.webm'));
    assert.equal(v.status, 200); assert.equal(v.headers.get('content-type'), 'video/webm'); assert.equal(await v.text(), '0123456789');
    const parte = await fetch(url('playwright-mcp/video-1.webm'), { headers: { range: 'bytes=2-4' } });
    assert.equal(parte.status, 206); assert.equal(await parte.text(), '234');
    const z = await fetch(url('playwright-mcp/trace.zip'));
    assert.match(z.headers.get('content-disposition') || '', /attachment/);
    assert.equal((await fetch(url('../../../SPEC.md'))).status, 404, 'só arquivos listados');
    assert.equal((await fetch(url('playwright-mcp/video-1.webm', 'errado'))).status, 403, 'exige o token');
  } finally { e.fechar(); }
});

test('servidor: reiniciar mantém o mesmo link (token); --novo-token troca', { timeout: 60000 }, async () => {
  const { repo } = projeto();
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const porta = await (await import('../plugin/estudio/server.mjs')).portaLivre(41000 + Math.floor(Math.random() * 500), 200);
  const a = await iniciarEstudio(repo, porta); a.fechar();
  const b = await iniciarEstudio(repo, porta + 1); b.fechar();
  assert.equal(b.token, a.token, 'a aba aberta reconecta sozinha depois de reiniciar');
  const c = await iniciarEstudio(repo, porta + 2, { novoToken: true }); c.fechar();
  assert.notEqual(c.token, a.token);
});

test('servidor: o card do orquestrador mostra o estado real do terminal, e a demanda diz se foi entregue', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const porta = await (await import('../plugin/estudio/server.mjs')).portaLivre(41600 + Math.floor(Math.random() * 300), 200);
  const e = await iniciarEstudio(repo, porta);
  try {
    const g = await (await fetch(`http://127.0.0.1:${porta}/api/grafo?slug=todo&t=${e.token}`)).json();
    const orq = g.nos.find((n) => n.id === 'orq');
    assert.equal(orq.statusChave, 'parado', 'terminal do orquestrador fechado aparece como parado, não como "entregou"');
    const d = await (await fetch(`http://127.0.0.1:${porta}/api/demandas`, { headers: { 'x-estudio-token': e.token } })).json();
    assert.equal(d.demandas[0].entregue, false);
    assert.equal(g.entrega, null);
  } finally { e.fechar(); }
});

test('servidor: imagem colada no terminal é salva no projeto e o caminho vai para o prompt', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const porta = await (await import('../plugin/estudio/server.mjs')).portaLivre(40900 + Math.floor(Math.random() * 80), 200);
  const e = await iniciarEstudio(repo, porta);
  const base = `http://127.0.0.1:${porta}`;
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json' };
  try {
    const ab = await fetch(`${base}/api/pty`, { method: 'POST', headers: H, body: JSON.stringify({ id: 'todo.build-1.dev-1', cwd: repo, args: ['--agent', 'sdlc-dev'] }) });
    assert.equal(ab.status, 200, await ab.text());
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const sem = await fetch(`${base}/api/terminal/imagem?id=todo.build-1.dev-1`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
    assert.equal(sem.status, 403, 'sem token recusado');
    const txt = await fetch(`${base}/api/terminal/imagem?id=todo.build-1.dev-1`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'text/plain' }, body: 'oi' });
    assert.equal(txt.status, 415, 'só imagem');
    const r = await fetch(`${base}/api/terminal/imagem?id=todo.build-1.dev-1`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'image/png' }, body: png });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.ok(j.arquivo.includes(join('.agy-sdlc', 'imagens')));
    assert.deepEqual(readFileSync(j.arquivo), png);
    assert.equal((await fetch(`${base}/api/terminal/imagem?id=nao-existe`, { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'image/png' }, body: png })).status, 404);
    await fetch(`${base}/api/pty/encerrar`, { method: 'POST', headers: H, body: JSON.stringify({ id: 'todo.build-1.dev-1' }) });
  } finally { e.fechar(); }
});

test('servidor: anexo da caixa aceita qualquer arquivo, fica fora do git e não escreve no terminal', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const { iniciarEstudio, portaLivre, nomeAnexo } = await import('../plugin/estudio/server.mjs');
  assert.equal(nomeAnexo('C:\\fotos\\Relatório de Março (final).pdf'), 'Relatorio-de-Marco-final-.pdf');
  assert.equal(nomeAnexo('../../.env'), 'env');
  assert.equal(nomeAnexo(''), 'arquivo');
  assert.ok(nomeAnexo(`${'a'.repeat(200)}.csv`).endsWith('.csv') && nomeAnexo(`${'a'.repeat(200)}.csv`).length <= 80);
  const porta = await portaLivre(40700 + Math.floor(Math.random() * 80), 200);
  const e = await iniciarEstudio(repo, porta);
  const base = `http://127.0.0.1:${porta}`;
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json' };
  try {
    const ab = await fetch(`${base}/api/pty`, { method: 'POST', headers: H, body: JSON.stringify({ id: 'todo.build-1.dev-1', cwd: repo, args: ['--agent', 'sdlc-dev'] }) });
    assert.equal(ab.status, 200, await ab.text());
    const url = (nome, id = 'todo.build-1.dev-1') => `${base}/api/terminal/anexo?id=${id}&nome=${encodeURIComponent(nome)}`;
    assert.equal((await fetch(url('a.csv'), { method: 'POST', headers: { 'content-type': 'text/csv' }, body: 'x' })).status, 403, 'sem token recusado');
    const r = await fetch(url('planilha de vendas.csv'), { method: 'POST', headers: { 'x-estudio-token': e.token, 'content-type': 'text/csv' }, body: 'a;b\n1;2\n' });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.ok(j.arquivo.includes(join('.agy-sdlc', 'anexos')) && j.arquivo.endsWith('planilha-de-vendas.csv'), j.arquivo);
    assert.equal(readFileSync(j.arquivo, 'utf8'), 'a;b\n1;2\n');
    assert.equal(readFileSync(join(repo, '.agy-sdlc', 'anexos', '.gitignore'), 'utf8'), '*\n', 'a pasta se ignora sozinha');
    const st = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { windowsHide: true, cwd: repo, encoding: 'utf8' });
    assert.ok(!st.includes('anexos'), `anexo fora do git: ${st}`);
    assert.equal((await fetch(url('x.bin', 'nao-existe'), { method: 'POST', headers: { 'x-estudio-token': e.token }, body: 'x' })).status, 404);
    assert.equal((await fetch(url('vazio.txt'), { method: 'POST', headers: { 'x-estudio-token': e.token }, body: '' })).status, 400);
    await fetch(`${base}/api/pty/encerrar`, { method: 'POST', headers: H, body: JSON.stringify({ id: 'todo.build-1.dev-1' }) });
  } finally { e.fechar(); }
});

test('servidor: painel Time lê e grava motor e modelo por papel no team.json, sem perder o resto', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  // Formato antigo (modelos planos = agy) precisa continuar valendo.
  const arq = join(repo, '.agy-sdlc', 'team.json');
  writeFileSync(arq, JSON.stringify({ ...JSON.parse(readFileSync(arq, 'utf8')), modelos: { padrao: 'gemini-x', dev: 'gemini-y' } }));
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const porta = await (await import('../plugin/estudio/server.mjs')).portaLivre(40500 + Math.floor(Math.random() * 15), 200);
  const e = await iniciarEstudio(repo, porta);
  const base = `http://127.0.0.1:${porta}`;
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json' };
  try {
    assert.equal((await fetch(`${base}/api/time`)).status, 403, 'sem token recusado');
    const c = await (await fetch(`${base}/api/time`, { headers: H })).json();
    assert.equal(c.porPapel.dev.motor, 'agy');
    assert.equal(c.porPapel.dev.efetivo, 'gemini-y');
    assert.equal(c.padrao.modelos.opencode, 'opencode-go/glm-5.3-flash');
    const ruim = await fetch(`${base}/api/time`, { method: 'POST', headers: H, body: JSON.stringify({ porPapel: { reviewer: { motor: 'rm -rf', modelo: '' } } }) });
    assert.equal(ruim.status, 400);
    const r = await fetch(`${base}/api/time`, { method: 'POST', headers: H, body: JSON.stringify({ padrao: { motor: 'agy', modelos: {} }, porPapel: { dev: { motor: 'agy', modelo: 'gemini-y' }, reviewer: { motor: 'opencode', modelo: '' }, tester: { motor: 'agy', modelo: '' }, document: { motor: 'agy', modelo: '' } } }) });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    assert.equal(j.porPapel.reviewer.motor, 'opencode');
    assert.equal(j.porPapel.reviewer.efetivo, 'opencode-go/glm-5.3-flash');
    const t = JSON.parse(readFileSync(arq, 'utf8'));
    assert.equal(t.pr_base, 'main', 'resto do team.json preservado');
    assert.deepEqual(t.modelos.agy, { padrao: 'gemini-x', dev: 'gemini-y' }, 'formato antigo migrado para o do agy');
    assert.equal(t.motores.reviewer, 'opencode');
    // Motor reserva: liga, aparece no GET, desliga.
    const rr = await (await fetch(`${base}/api/time`, { method: 'POST', headers: H, body: JSON.stringify({ reserva: 'opencode' }) })).json();
    assert.equal(rr.reserva, 'opencode');
    assert.equal(JSON.parse(readFileSync(arq, 'utf8')).motores.reserva, 'opencode');
    assert.equal((await fetch(`${base}/api/time`, { method: 'POST', headers: H, body: JSON.stringify({ reserva: 'xyz' }) })).status, 400);
    await fetch(`${base}/api/time`, { method: 'POST', headers: H, body: JSON.stringify({ reserva: '' }) });
    assert.equal(JSON.parse(readFileSync(arq, 'utf8')).motores.reserva, undefined);
  } finally { e.fechar(); }
});

test('servidor: esforço por papel e do orquestrador no Time (níveis do modelo, sufixo do agy, validação)', { timeout: 60000 }, async () => {
  const { repo, hub } = projeto();
  hub('init', 'todo');
  const arq = join(repo, '.agy-sdlc', 'team.json');
  // Formato antigo: o nível vem no fim do id do agy e aparece como esforço.
  writeFileSync(arq, JSON.stringify({ ...JSON.parse(readFileSync(arq, 'utf8')), modelos: { agy: { padrao: 'gemini-4-hydrogen-medium' } } }));
  const { configTime, salvarTime, lerVariantesOpencode } = await import('../plugin/estudio/server.mjs');
  let c = configTime(repo);
  assert.equal(c.padrao.modelos.agy, 'gemini-4-hydrogen');
  assert.equal(c.padrao.esforco, 'medium');
  assert.equal(c.esforcoOrq, null);
  const catalogo = { niveis: { agy: { 'gemini-4-hydrogen': ['low', 'medium', 'high', 'xhigh'], 'gemini-3.8-flash': ['low', 'medium', 'high'] }, opencode: { 'opencode-go/glm-5.3-flash': ['low', 'high', 'max'] } } };
  salvarTime(repo, {
    padrao: { motor: 'agy', esforco: null, modelos: { agy: 'gemini-4-hydrogen' } },
    porPapel: { dev: { motor: 'opencode', modelo: 'opencode-go/glm-5.3-flash', esforco: 'max' }, reviewer: { motor: 'agy', modelo: 'gemini-4-hydrogen', esforco: 'high' }, tester: { motor: 'agy', modelo: 'gemini-3.8-flash', esforco: 'xhigh' }, document: { motor: 'agy', modelo: '', esforco: null } },
    esforcoOrq: 'max',
  }, catalogo);
  const t = JSON.parse(readFileSync(arq, 'utf8'));
  assert.equal(t.modelos.agy.padrao, 'gemini-4-hydrogen-medium', 'sem esforço: medium');
  assert.equal(t.modelos.agy.reviewer, 'gemini-4-hydrogen-high', 'base + nível no id');
  assert.equal(t.modelos.agy.tester, 'gemini-3.8-flash-high', 'flash não tem xhigh: o id fica no mais próximo');
  assert.deepEqual(t.esforco, { dev: 'max', reviewer: 'high', tester: 'xhigh' });
  assert.equal(t.estudio.esforco_orq, 'max');
  c = configTime(repo);
  assert.equal(c.porPapel.reviewer.modelo, 'gemini-4-hydrogen');
  assert.equal(c.porPapel.reviewer.esforco, 'high');
  assert.equal(c.porPapel.dev.esforco, 'max');
  assert.equal(c.porPapel.document.esforco, null);
  assert.equal(c.esforcoOrq, 'max');
  assert.throws(() => salvarTime(repo, { porPapel: { dev: { motor: 'agy', modelo: '', esforco: 'turbo' } } }), /esforço inválido/);
  assert.throws(() => salvarTime(repo, { esforcoOrq: 'none' }), /orquestrador/);
  salvarTime(repo, { esforcoOrq: null, porPapel: { dev: { motor: 'opencode', modelo: '', esforco: null } } });
  const t2 = JSON.parse(readFileSync(arq, 'utf8'));
  assert.equal(t2.estudio, undefined, 'sem esforço do orquestrador, sem bloco vazio');
  assert.equal(t2.esforco.dev, undefined);
  // Variants do `opencode models --verbose`.
  const saida = ['opencode-go/glm-5.3-flash', '{', '  "id": "glm-5.3-flash",', '  "variants": {', '    "low": {},', '    "high": {},', '    "max": {},', '    "thinking": {}', '  }', '}', 'opencode/mimo', '{', '  "variants": {}', '}'].join('\n');
  assert.deepEqual(lerVariantesOpencode(saida), { 'opencode-go/glm-5.3-flash': ['low', 'high', 'max'], 'opencode/mimo': [] });
});

test('estudio --detach: ao reiniciar, volta à porta da última vez (mesmo link)', { timeout: 150000 }, async () => {
  const { repo, hub } = projeto();
  const { estudioAtivo, portaLivre } = await import('../plugin/estudio/server.mjs');
  const porta = await portaLivre(18950);
  // Registro de um Estúdio que já morreu, na porta P: o novo deve voltar para P, não para a primeira livre.
  writeFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), JSON.stringify({ url: `http://127.0.0.1:${porta}/?t=x`, porta, pid: 999999 }));
  // O --detach espera 20 s; com a máquina carregada o Estúdio pode subir depois. Então espera o registro novo
  // responder (até 90 s, termina assim que responde) em vez de depender do prazo da CLI.
  let r;
  try { r = hub('estudio', '--detach'); } catch { r = null; }
  try {
    if (!r?.ok) {
      const fim = Date.now() + 90000;
      let vivo = null;
      while (!(vivo = await estudioAtivo(repo).catch(() => null)) || vivo.pid === 999999) {
        if (Date.now() > fim) throw new Error('esperei 90 s e o Estúdio não subiu');
        await new Promise((ok) => setTimeout(ok, 200));
      }
      r = { ok: true, url: vivo.url, pid: vivo.pid };
    }
    assert.equal(r.ok, true);
    assert.match(r.url, new RegExp(`:${porta}/`));
  } finally {
    try { process.kill(r?.pid ?? JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'estudio-servidor.json'), 'utf8')).pid); } catch { /* já saiu */ }
  }
});

test('estudio: sem conseguir gravar o registro, o servidor fecha a porta e falha (não fica vivo sem ninguém achar)', { timeout: 60000 }, async () => {
  const { repo } = projeto();
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(join(repo, '.agy-sdlc', 'estudio-servidor.json')); // renomear por cima de uma pasta sempre falha
  const porta = await portaLivre(18990);
  await assert.rejects(iniciarEstudio(repo, porta, {}), /estudio-servidor\.json/);
  assert.equal(await portaLivre(porta, 1), porta, 'a porta foi liberada');
});

test('estudio --detach: Estúdio que não se registra em 20 s é encerrado, e o erro diz o pid', { timeout: 90000 }, () => {
  const { repo, env } = projeto();
  let erro = '';
  try { execFileSync(process.execPath, [HUB, 'estudio', '--detach'], { windowsHide: true, cwd: repo, env: { ...process.env, ...env, AGY_SDLC_ESTUDIO_REGISTRAR: '0' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { erro = String(e.stdout); }
  const pid = Number((erro.match(/pid (\d+) encerrado/) || [])[1]);
  assert.ok(pid > 0, erro);
  let vivo = true;
  for (let i = 0; i < 50 && vivo; i++) { try { process.kill(pid, 0); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } catch { vivo = false; } }
  assert.equal(vivo, false, 'o filho não fica para trás');
});
