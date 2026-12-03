// Avisos fora do Estúdio: chegam no celular e no computador do dono mesmo com tudo fechado.
//   webpush  Web Push padrão (VAPID RFC 8292, aes128gcm RFC 8291), só com node:crypto; aparelho se inscreve no portal
//   webhook  POST JSON, opcional; o endereço vem só do arquivo (nunca da tela)
// Arquivo: ~/.agy-sdlc/avisos.json (600): { vapid, aparelhos: [{ id, tipo, nome, inscricao, criado }], webhook }.
// Mensagem (contrato fixo): { v: 1, id, projeto, titulo, texto, gravidade, url, quando }. Nunca leva token.
import { createCipheriv, createECDH, createPrivateKey, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, randomUUID, sign } from 'node:crypto';
import { join } from 'node:path';
import { mascarar } from './mascarar.mjs';
import { idiomaValido, IDIOMAS, traduzir } from './vigia-textos.mjs';
import { homeAgy, NOME_PROJETO } from './projetos.mjs';
import { gravarJson, lerJson } from './util.mjs';

export const arqAvisos = () => join(homeAgy(), 'avisos.json');
// Contato que o serviço de push pede no VAPID: o site público do projeto, nunca um e-mail.
export const VAPID_SUB = 'https://batuta.vibecodado.com';
export const MAX_APARELHOS = 20;
const b64 = (b) => Buffer.from(b).toString('base64url');
const deB64 = (s) => Buffer.from(String(s || ''), 'base64url');

// ---------- Web Push ----------
const HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

/** Só serviço de push conhecido, https, porta padrão e sem usuário: ninguém usa o portal para chamar endereço interno. */
export function enderecoDePush(endpoint) {
  let u;
  try { u = new URL(String(endpoint)); } catch { return null; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && String(endpoint).length <= 1000 && HOSTS.some((h) => h.test(u.hostname)) ? u : null;
}

/** Inscrição do navegador conferida e reduzida ao que é usado, ou erro. */
export function validarInscricao(i) {
  if (!enderecoDePush(i?.endpoint)) throw new Error('inscrição recusada: serviço de push desconhecido');
  const p256dh = deB64(i.keys?.p256dh); const auth = deB64(i.keys?.auth);
  if (p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) throw new Error('inscrição recusada: chaves inválidas');
  try { const e = createECDH('prime256v1'); e.generateKeys(); e.computeSecret(p256dh); } catch { throw new Error('inscrição recusada: chaves inválidas'); }
  return { endpoint: String(i.endpoint), keys: { p256dh: b64(p256dh), auth: b64(auth) } };
}

/** Cifra aes128gcm (RFC 8291) num registro só. `efemera` e `salt` só são passados nos testes. */
export function cifrar(texto, { p256dh, auth }, { efemera = null, salt = randomBytes(16) } = {}) {
  const ecdh = createECDH('prime256v1');
  if (efemera) ecdh.setPrivateKey(efemera); else ecdh.generateKeys();
  const uaPub = deB64(p256dh); const asPub = ecdh.getPublicKey();
  const hkdf = (chave, sal, info, n) => Buffer.from(hkdfSync('sha256', chave, sal, info, n));
  const ikm = hkdf(ecdh.computeSecret(uaPub), deB64(auth), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const cek = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  const corpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const cab = Buffer.alloc(21);
  salt.copy(cab, 0); cab.writeUInt32BE(4096, 16); cab[20] = asPub.length;
  return Buffer.concat([cab, asPub, corpo]);
}

export function novoVapid() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const j = publicKey.export({ format: 'jwk' });
  return { publica: b64(Buffer.concat([Buffer.from([4]), deB64(j.x), deB64(j.y)])), privada: privateKey.export({ format: 'jwk' }).d };
}

function chavesVapid(vapid) {
  const p = deB64(vapid.publica);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33, 65)) };
  return { privada: createPrivateKey({ key: { ...jwk, d: vapid.privada }, format: 'jwk' }), publica: createPublicKey({ key: jwk, format: 'jwk' }) };
}

/** Cabeçalho Authorization do VAPID (RFC 8292): JWT ES256 para a origem do serviço de push, válido por 12 h. */
export function autorizacaoVapid(endpoint, vapid, agora = Date.now()) {
  const parte = (o) => b64(JSON.stringify(o));
  const dados = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 12 * 3600, sub: VAPID_SUB })}`;
  const assinatura = sign('sha256', Buffer.from(dados), { key: chavesVapid(vapid).privada, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${dados}.${b64(assinatura)}, k=${vapid.publica}`;
}

// ---------- Configuração ----------
/** Arquivo ilegível lança: gravar por cima trocaria a chave e perderia todos os aparelhos. */
function ler() {
  const c = lerJson(arqAvisos(), {}) || {};
  return { ...c, aparelhos: Array.isArray(c.aparelhos) ? c.aparelhos : [] };
}
const gravar = (c) => gravarJson(arqAvisos(), c, { privado: true });

function comVapid() {
  const c = ler();
  if (!c.vapid?.publica || !c.vapid?.privada) { c.vapid = novoVapid(); gravar(c); }
  return c;
}

const urlWebhook = (c) => {
  try { const u = new URL(typeof c.webhook === 'string' ? c.webhook : c.webhook?.url); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
};

/** O que a tela pode saber: tipo do canal, se está configurado e os nomes dos aparelhos. Endereço e chave privada, nunca. */
export function estadoAvisos() {
  const c = comVapid();
  return {
    canais: [{ tipo: 'webpush', configurado: c.aparelhos.length > 0 }, { tipo: 'webhook', configurado: !!urlWebhook(c) }],
    chave: c.vapid.publica,
    aparelhos: c.aparelhos.map(({ id, tipo, nome, idioma, criado }) => ({ id, tipo, nome, idioma: idiomaValido(idioma), criado })),
  };
}

/** Inscreve um aparelho (o mesmo endereço não entra duas vezes) com o idioma de quem o ativou. Devolve o que a tela pode ver dele. */
export function inscrever({ nome, inscricao, idioma }, agora = new Date().toISOString()) {
  const i = validarInscricao(inscricao);
  const c = comVapid();
  const limpo = String(nome || '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 60) || 'aparelho';
  let a = c.aparelhos.find((x) => x.inscricao?.endpoint === i.endpoint);
  const lingua = idiomaValido(idioma);
  if (a) Object.assign(a, { nome: limpo, inscricao: i, idioma: lingua });
  else {
    if (c.aparelhos.length >= MAX_APARELHOS) throw new Error(`no máximo ${MAX_APARELHOS} aparelhos: remova um antes`);
    a = { id: randomBytes(6).toString('hex'), tipo: 'webpush', nome: limpo, idioma: lingua, inscricao: i, criado: agora };
    c.aparelhos.push(a);
  }
  gravar(c);
  return { id: a.id, tipo: a.tipo, nome: a.nome, idioma: a.idioma, criado: a.criado };
}

export function removerAparelho(id) {
  const c = ler();
  const fica = c.aparelhos.filter((a) => a.id !== id);
  if (fica.length === c.aparelhos.length) return false;
  gravar({ ...c, aparelhos: fica });
  return true;
}

// ---------- Envio ----------
/** Endereço público do portal (origem declarada do túnel) ou o local. */
export function origemPortal() {
  const pub = String(process.env.AGY_SDLC_ESTUDIO_ORIGENS || '').split(',').map((o) => o.trim().replace(/\/+$/, '')).find((o) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o));
  if (pub) return pub;
  let porta = null;
  try { porta = Number(lerJson(join(homeAgy(), 'portal.json'), null)?.porta); } catch { /* sem registro */ }
  return `http://127.0.0.1:${porta || Number(process.env.AGY_SDLC_PORTAL_PORTA) || 4700}`;
}

/**
 * Mensagem do contrato v1. Segredos mascarados; a URL abre o projeto pelo portal, sem token. Título e texto podem vir
 * prontos ou como { chave, p } (vigia-textos.mjs), traduzidos para `idioma` (padrão: português).
 */
export function montarMensagem({ projeto = null, titulo, texto = '', gravidade = 'atencao' }, agora = new Date(), { idioma = 'pt', id = randomUUID() } = {}) {
  const limpo = (s, n) => mascarar(traduzir(s, idioma)).replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, n);
  const p = NOME_PROJETO.test(projeto || '') ? projeto : null;
  return {
    v: 1, id, projeto: p, titulo: limpo(titulo, 120), texto: limpo(texto, 500),
    gravidade: ['info', 'atencao', 'erro'].includes(gravidade) ? gravidade : 'atencao',
    url: `${origemPortal()}/${p ? `?abrir=${p}` : ''}`, quando: agora.toISOString(),
  };
}

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Até 3 tentativas; resposta 4xx definitiva não se repete. Devolve { ok, status?, erro?, tentativas }. Nunca lança. */
async function tentar(pedir, esperar) {
  let r = { ok: false, erro: 'sem resposta' };
  for (let n = 1; n <= 3; n++) {
    try {
      const resp = await pedir();
      resp.body?.cancel?.().catch(() => {});
      r = { ok: resp.status >= 200 && resp.status < 300, status: resp.status, tentativas: n };
      if (r.ok || (resp.status < 500 && resp.status !== 429)) return r;
    } catch (e) { r = { ok: false, erro: e?.name === 'TimeoutError' ? 'tempo esgotado' : 'falha de rede', tentativas: n }; }
    if (n < 3) await esperar(n === 1 ? 1000 : 4000);
  }
  return r;
}

/**
 * Manda o aviso a todos os canais. Nunca lança. Devolve { ok, configurado, mensagem, envios: [{ canal, aparelho?, ok, status?, erro? }] },
 * sem endereço nem chave. `ok` = algum canal entregou. Aparelho que responde 404 ou 410 sai da lista.
 */
export async function avisar(aviso, { fetch: buscar = globalThis.fetch, esperar = pausa, agora = new Date() } = {}) {
  let mensagem = null;
  try {
    mensagem = montarMensagem(aviso, agora);
    // Uma versão por idioma, com o mesmo id: cada aparelho recebe no idioma de quem o ativou; o webhook, no do arquivo.
    const porIdioma = Object.fromEntries(IDIOMAS.map((i) => [i, JSON.stringify(montarMensagem(aviso, agora, { idioma: i, id: mensagem.id }))]));
    const c = ler();
    const comum = () => ({ method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const trabalhos = [];
    for (const a of c.vapid ? c.aparelhos : []) {
      if (a.tipo !== 'webpush') continue;
      trabalhos.push((async () => {
        const r = await tentar(() => {
          if (!enderecoDePush(a.inscricao?.endpoint)) throw new Error('endereço recusado');
          return buscar(a.inscricao.endpoint, {
            ...comum(), body: cifrar(porIdioma[idiomaValido(a.idioma)], a.inscricao.keys),
            headers: { authorization: autorizacaoVapid(a.inscricao.endpoint, c.vapid, agora.getTime()), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: mensagem.gravidade === 'info' ? 'normal' : 'high' },
          });
        }, esperar);
        if (r.status === 404 || r.status === 410) { try { removerAparelho(a.id); } catch { /* arquivo em uso: sai na próxima */ } }
        return { canal: 'webpush', aparelho: a.id, ...r };
      })());
    }
    const hook = urlWebhook(c);
    if (hook) trabalhos.push(tentar(() => buscar(hook, { ...comum(), body: porIdioma[idiomaValido(c.webhook?.idioma)], headers: { 'content-type': 'application/json' } }), esperar).then((r) => ({ canal: 'webhook', ...r })));
    const envios = await Promise.all(trabalhos);
    return { ok: envios.some((e) => e.ok), configurado: trabalhos.length > 0, mensagem, envios };
  } catch (e) {
    return { ok: false, configurado: false, mensagem, envios: [], erro: String(e?.message || e).slice(0, 200) };
  }
}
