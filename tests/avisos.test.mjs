import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arqAvisos, autorizacaoVapid, avisar, cifrar, enderecoDePush, estadoAvisos, inscrever, montarMensagem, novoVapid, removerAparelho, VAPID_SUB } from '../plugin/hub/lib/avisos.mjs';

const b = (s) => Buffer.from(s, 'base64url');
const inscricao = (host = 'fcm.googleapis.com', id = 'abc') => {
  const e = createECDH('prime256v1'); e.generateKeys();
  return { endpoint: `https://${host}/fcm/send/${id}`, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') } };
};
const limpar = () => writeFileSync(arqAvisos(), '{}');
const resposta = (status) => new Response(null, { status });

test('cifra aes128gcm: vetor do apêndice A da RFC 8291', () => {
  const corpo = cifrar('When I grow up, I want to be a watermelon',
    { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    { efemera: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: b('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(corpo.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('VAPID: JWT ES256 válido, para a origem do serviço, no máximo 24 h e sem e-mail', () => {
  const v = novoVapid();
  const agora = Date.parse('2026-12-02T12:00:00Z');
  const [, jwt, k] = /^vapid t=(\S+), k=(\S+)$/.exec(autorizacaoVapid('https://fcm.googleapis.com/fcm/send/x', v, agora));
  assert.equal(k, v.publica);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(b(h)), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(b(c));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.ok(claims.exp > agora / 1000 && claims.exp <= agora / 1000 + 86400);
  assert.equal(claims.sub, VAPID_SUB); assert.match(claims.sub, /^https:/); assert.doesNotMatch(c, /@|mailto/);
  const p = b(v.publica);
  const chave = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: chave, dsaEncoding: 'ieee-p1363' }, b(s)));
});

test('endereço de push: só serviço conhecido, https e porta padrão', () => {
  for (const u of ['https://fcm.googleapis.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) assert.ok(enderecoDePush(u), u);
  for (const u of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://127.0.0.1/x', 'https://u:s' + '@fcm.googleapis.com/x', 'https://fcm.googleapis.com.mau.com/x', 'https://maupush.apple.com/x', 'https://push.apple.com.mau.com/', 'file:///etc/passwd', 'nada']) assert.equal(enderecoDePush(u), null, u);
});

test('aparelhos: inscreve, não repete, confere as chaves, remove; a tela não recebe endereço nem chave privada', () => {
  limpar();
  assert.throws(() => inscrever({ nome: 'x', inscricao: { ...inscricao(), endpoint: 'https://127.0.0.1:4710/api/orq/enviar' } }), /desconhecido/);
  assert.throws(() => inscrever({ nome: 'x', inscricao: { ...inscricao(), keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') } } }), /chaves/);
  const i = inscricao();
  const a = inscrever({ nome: '  Celular\u0000 do dono ', inscricao: i });
  assert.equal(a.nome, 'Celular do dono'); assert.equal(a.tipo, 'webpush');
  assert.equal(inscrever({ nome: 'de novo', inscricao: i }).id, a.id);
  const bruto = JSON.parse(readFileSync(arqAvisos(), 'utf8'));
  writeFileSync(arqAvisos(), JSON.stringify({ ...bruto, webhook: 'https://hook.example.com/segredo' }));
  const tela = JSON.stringify(estadoAvisos());
  assert.ok(!tela.includes('fcm.googleapis') && !tela.includes(bruto.vapid.privada) && !tela.includes('hook.example') && !tela.includes(i.keys.auth), tela);
  assert.deepEqual(estadoAvisos().canais, [{ tipo: 'webpush', configurado: true }, { tipo: 'webhook', configurado: true }]);
  if (process.platform !== 'win32') assert.equal(statSync(arqAvisos()).mode & 0o777, 0o600);
  assert.equal(removerAparelho('nao-existe'), false); assert.equal(removerAparelho(a.id), true);
  assert.equal(estadoAvisos().aparelhos.length, 0);
  assert.equal(JSON.parse(readFileSync(arqAvisos(), 'utf8')).vapid.privada, bruto.vapid.privada, 'a chave não muda');
});

test('mensagem: contrato v1, segredo mascarado e URL sem token', () => {
  process.env.AGY_SDLC_ESTUDIO_ORIGENS = 'https://estudio.example.com';
  try {
    const m = montarMensagem({ projeto: 'loja', titulo: 'a‮b', texto: 'abra http://127.0.0.1:4710/?t=0123456789abcdef0123456789abcdef0123456789abcdef token=abc123', gravidade: 'x' });
    assert.deepEqual(Object.keys(m), ['v', 'id', 'projeto', 'titulo', 'texto', 'gravidade', 'url', 'quando']);
    assert.equal(m.v, 1); assert.equal(m.gravidade, 'atencao');
    assert.equal(m.url, 'https://estudio.example.com/?abrir=loja');
    assert.doesNotMatch(JSON.stringify(m), /0123456789abcdef|abc123|‮/);
    assert.equal(montarMensagem({ projeto: '../x?t=1', titulo: 't' }).url, 'https://estudio.example.com/');
  } finally { delete process.env.AGY_SDLC_ESTUDIO_ORIGENS; }
});

test('envio: 404 e 410 tiram o aparelho; 5xx tenta 3 vezes; redirecionamento não é seguido; nunca lança', async () => {
  limpar();
  const some = inscrever({ nome: 'some', inscricao: inscricao('fcm.googleapis.com', 'some') });
  const fica = inscrever({ nome: 'fica', inscricao: inscricao('web.push.apple.com', 'fica') });
  const desvia = inscrever({ nome: 'desvia', inscricao: inscricao('updates.push.services.mozilla.com', 'desvia') });
  const pedidos = []; const esperas = [];
  const buscar = async (url, o) => {
    pedidos.push({ url, o });
    if (url.endsWith('some')) return resposta(410);
    if (url.endsWith('desvia')) return resposta(302);
    if (pedidos.filter((p) => p.url.endsWith('fica')).length < 3) throw new Error('rede');
    return resposta(201);
  };
  const r = await avisar({ projeto: 'loja', titulo: 'oi', texto: 'x' }, { fetch: buscar, esperar: async (ms) => { esperas.push(ms); } });
  assert.equal(r.ok, true);
  const de = (a) => r.envios.find((e) => e.aparelho === a.id);
  assert.equal(de(some).status, 410); assert.equal(de(fica).tentativas, 3); assert.equal(de(desvia).ok, false); assert.equal(de(desvia).tentativas, 1);
  assert.deepEqual(esperas, [1000, 4000]);
  assert.ok(pedidos.every((p) => p.o.redirect === 'manual' && p.o.headers['content-encoding'] === 'aes128gcm' && p.o.headers.authorization.startsWith('vapid t=')));
  assert.deepEqual(estadoAvisos().aparelhos.map((a) => a.id).sort(), [fica.id, desvia.id].sort());
  assert.ok(!JSON.stringify(r.envios).includes('https://'), 'o registro não leva endereço');
  // Endereço trocado à mão no arquivo não vira pedido a endereço interno.
  const c = JSON.parse(readFileSync(arqAvisos(), 'utf8'));
  for (const a of c.aparelhos) a.inscricao.endpoint = 'http://127.0.0.1:4710/api';
  writeFileSync(arqAvisos(), JSON.stringify(c));
  let chamou = 0;
  assert.equal((await avisar({ titulo: 'x' }, { fetch: async () => { chamou++; return resposta(200); }, esperar: async () => {} })).ok, false);
  assert.equal(chamou, 0);
  // Arquivo ilegível: devolve falha e não grava por cima.
  writeFileSync(arqAvisos(), '{quebrado');
  const q = await avisar({ titulo: 'x' }, { fetch: async () => resposta(200), esperar: async () => {} });
  assert.equal(q.ok, false); assert.ok(q.erro);
  assert.equal(readFileSync(arqAvisos(), 'utf8'), '{quebrado');
  limpar();
  assert.deepEqual((({ ok, configurado }) => ({ ok, configurado }))(await avisar({ titulo: 'x' })), { ok: false, configurado: false });
});

/** Decifra aes128gcm (RFC 8291) como o navegador faria, com a chave privada do aparelho. */
function decifrar(corpo, ecdh, auth) {
  const salt = corpo.subarray(0, 16); const n = corpo[20]; const asPub = corpo.subarray(21, 21 + n); const dados = corpo.subarray(21 + n);
  const h = (k, s, i, t) => Buffer.from(hkdfSync('sha256', k, s, i, t));
  const ikm = h(ecdh.computeSecret(asPub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), asPub]), 32);
  const d = createDecipheriv('aes-128-gcm', h(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), h(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  d.setAuthTag(dados.subarray(-16));
  const claro = Buffer.concat([d.update(dados.subarray(0, -16)), d.final()]);
  return JSON.parse(claro.subarray(0, claro.lastIndexOf(2)).toString());
}

test('A14: cada aparelho recebe o aviso no idioma de quem o ativou, e o webhook no do arquivo; português é o padrão', async () => {
  limpar();
  const aparelho = (host, idioma) => {
    const e = createECDH('prime256v1'); e.generateKeys(); const auth = Buffer.alloc(16, 9);
    const a = inscrever({ nome: idioma || 'sem', idioma, inscricao: { endpoint: `https://${host}/x/${idioma}`, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } });
    return { e, auth, a };
  };
  const ap = { en: aparelho('fcm.googleapis.com', 'en'), es: aparelho('web.push.apple.com', 'es'), pt: aparelho('updates.push.services.mozilla.com', undefined) };
  assert.equal(ap.pt.a.idioma, 'pt'); assert.equal(ap.en.a.idioma, 'en');
  assert.equal(inscrever({ nome: 'x', idioma: '<script>', inscricao: { endpoint: 'https://fcm.googleapis.com/x/en', keys: { p256dh: ap.en.e.getPublicKey().toString('base64url'), auth: ap.en.auth.toString('base64url') } } }).idioma, 'pt', 'idioma estranho vira o padrão');
  inscrever({ nome: 'en', idioma: 'en', inscricao: { endpoint: 'https://fcm.googleapis.com/x/en', keys: { p256dh: ap.en.e.getPublicKey().toString('base64url'), auth: ap.en.auth.toString('base64url') } } });
  const c = JSON.parse(readFileSync(arqAvisos(), 'utf8')); writeFileSync(arqAvisos(), JSON.stringify({ ...c, webhook: { url: 'https://hook.example.com/', idioma: 'es' } }));
  const corpos = {};
  const r = await avisar({ projeto: 'loja', titulo: { chave: 'titulo.V4', p: { projeto: 'loja' } }, texto: { chave: 'v4.bloqueadoMotivo', p: { slug: 'x', motivo: 'token=abc123def falhou' } } },
    { fetch: async (url, o) => { corpos[url] = o.body; return resposta(201); }, esperar: async () => {} });
  assert.equal(r.ok, true);
  const m = Object.fromEntries(['en', 'es', 'pt'].map((i) => [i, decifrar(corpos[`https://${{ en: 'fcm.googleapis.com', es: 'web.push.apple.com', pt: 'updates.push.services.mozilla.com' }[i]}/x/${i === 'pt' ? 'undefined' : i}`], ap[i].e, ap[i].auth)]));
  assert.equal(m.en.titulo, 'loja: waiting for you'); assert.equal(m.en.texto, 'x: demand blocked (token=*** falhou)');
  assert.equal(m.es.titulo, 'loja: esperándote'); assert.equal(m.pt.titulo, 'loja: esperando você');
  assert.ok(m.en.id === m.es.id && m.es.id === m.pt.id && m.pt.v === 1, 'um aviso só, com o mesmo id');
  assert.equal(JSON.parse(corpos['https://hook.example.com/']).titulo, 'loja: esperándote');
  assert.deepEqual(estadoAvisos().aparelhos.map((x) => x.idioma).sort(), ['en', 'es', 'pt']);
  limpar();
});

test('webhook: POST JSON com o contrato, sem seguir redirecionamento', async () => {
  const recebidos = []; let status = 200;
  const srv = createServer((req, res) => { let s = ''; req.on('data', (d) => { s += d; }); req.on('end', () => { recebidos.push({ url: req.url, tipo: req.headers['content-type'], corpo: s }); res.writeHead(status, status === 302 ? { location: '/outro' } : {}); res.end(); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  try {
    writeFileSync(arqAvisos(), JSON.stringify({ webhook: { url: `http://127.0.0.1:${srv.address().port}/gancho` } }));
    const r = await avisar({ projeto: 'loja', titulo: 'Olá', texto: 't', gravidade: 'erro' }, { esperar: async () => {} });
    assert.equal(r.ok, true, JSON.stringify(r));
    const m = JSON.parse(recebidos[0].corpo);
    assert.equal(recebidos[0].tipo, 'application/json'); assert.equal(m.v, 1); assert.equal(m.titulo, 'Olá'); assert.equal(m.projeto, 'loja');
    status = 302;
    assert.equal((await avisar({ titulo: 'x' }, { esperar: async () => {} })).ok, false);
    assert.ok(recebidos.every((x) => x.url === '/gancho'));
  } finally { srv.close(); limpar(); }
});

test('service worker: só abre caminho da própria origem, sem token, e recusa contrato desconhecido', async () => {
  const { runInNewContext } = await import('node:vm');
  const ouvintes = {}; const mostrados = []; const abertos = [];
  const self = { addEventListener: (n, f) => { ouvintes[n] = f; }, location: { origin: 'https://p.example.com' }, skipWaiting() {}, clients: { claim() {}, openWindow: (u) => { abertos.push(u); } }, registration: { showNotification: (t, o) => mostrados.push({ t, o }) } };
  runInNewContext(readFileSync(join(import.meta.dirname, '..', 'plugin', 'estudio', 'public', 'sw.js'), 'utf8'), { self, URL });
  const push = (dados) => ouvintes.push({ data: { json: () => dados }, waitUntil() {} });
  push({ v: 1, id: 'i', titulo: 'T', texto: 'x', projeto: 'loja', url: 'https://mau.example/?t=1' });
  push({ v: 2, titulo: 'outro' });
  assert.equal(mostrados[0].t, 'T'); assert.equal(mostrados[1].t, 'Batuta');
  const tocar = (projeto) => ouvintes.notificationclick({ notification: { close() {}, data: { projeto } }, waitUntil() {} });
  tocar('loja'); tocar('//mau.example'); tocar(null);
  assert.deepEqual(abertos, ['https://p.example.com/?abrir=loja', 'https://p.example.com/', 'https://p.example.com/']);
});
