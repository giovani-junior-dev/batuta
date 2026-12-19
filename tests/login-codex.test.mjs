// Ticket #02: login do Codex compartilhado entre usuário, time e orquestrador (link simbólico do auth.json).
// Nunca lê nem grava um auth.json real: sempre AGY_SDLC_CODEX_AUTH apontando para uma pasta temporária.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync,
  renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ligarAuth, codexHomeDoTime, prepararCodexHome } from '../plugin/hub/lib/adaptadores.mjs';
import { prepararHomeCodexOrq, homeCodexOrq } from '../plugin/estudio/orq-comando.mjs';
import { avisoLoginCompartilhado } from '../plugin/hub/lib/doctor.mjs';
import { loginNaTela } from '../plugin/estudio/orq-estado.mjs';

const temp = (p = 'agy-login-') => mkdtempSync(join(tmpdir(), p));

// Uma vez por arquivo: o sistema deixa criar link simbólico de arquivo? (Windows sem Modo de Desenvolvedor não deixa).
const podeLink = (() => {
  const d = temp('agy-login-link-');
  try {
    const a = join(d, 'a'); const b = join(d, 'b');
    writeFileSync(a, 'x');
    symlinkSync(a, b, 'file');
    return readFileSync(b, 'utf8') === 'x';
  } catch { return false; }
  finally { try { rmSync(d, { recursive: true, force: true }); } catch { /* temp */ } }
})();
const semLink = !podeLink ? 'sistema não permite criar link simbólico' : false;

/** Ambiente isolado: AGY_SDLC_HOME e AGY_SDLC_CODEX_AUTH sempre em pasta temporária. */
function ambiente() {
  const base = temp();
  const auth = join(base, 'auth-do-usuario.json');
  writeFileSync(auth, 'conteudo-do-usuario');
  const antes = { AGY_SDLC_HOME: process.env.AGY_SDLC_HOME, AGY_SDLC_CODEX_AUTH: process.env.AGY_SDLC_CODEX_AUTH };
  process.env.AGY_SDLC_HOME = join(base, 'agy-sdlc');
  process.env.AGY_SDLC_CODEX_AUTH = auth;
  return {
    base, auth,
    fim() {
      for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    },
  };
}

const data = (ms = 0) => new Date(1700000000000 + ms);
const utimes = (arq, d) => utimesSync(arq, d, d);

test('REQ-1: ligarAuth cria link para o caminho real da origem, troca de forma atômica e não mexe na origem', { skip: semLink }, () => {
  const a = ambiente();
  try {
    const dir = join(a.base, 'pasta'); mkdirSync(dir);
    const origem = join(a.base, 'origem.json');
    const atalho = join(a.base, 'atalho.json');
    writeFileSync(origem, 'conteudo-origem');
    symlinkSync(origem, atalho, 'file'); // origem em si é link: o destino aponta para o caminho REAL
    const destino = join(dir, 'auth.json');
    writeFileSync(destino, 'conteudo-antigo');
    utimes(destino, data(-5000));
    utimes(origem, data(5000));

    ligarAuth(atalho, destino);

    assert.equal(lstatSync(destino).isSymbolicLink(), true);
    assert.equal(realpathSync(destino), realpathSync(origem));
    assert.equal(resolve(dirname(destino), readlinkSync(destino)), realpathSync(origem), 'link para o caminho real, não para outro link');
    assert.equal(readFileSync(destino, 'utf8'), 'conteudo-origem');
    assert.equal(readFileSync(origem, 'utf8'), 'conteudo-origem', 'a origem não muda');
    assert.deepEqual(readdirSync(dir), ['auth.json'], 'sem temporário');

    // Já é link para o mesmo arquivo: não faz nada (nem tenta criar/renomear).
    const antes = readlinkSync(destino);
    ligarAuth(atalho, destino, { ligar: () => { throw new Error('não deveria ligar de novo'); } });
    assert.equal(readlinkSync(destino), antes);
    assert.deepEqual(readdirSync(dir), ['auth.json']);
  } finally { a.fim(); }
});

test('REQ-2: falha ao ligar (EPERM) cai na cópia 0600, sem sobra de temporário', () => {
  const a = ambiente();
  try {
    const dir = join(a.base, 'copia'); mkdirSync(dir);
    const origem = join(a.base, 'origem.json');
    writeFileSync(origem, 'conteudo-novo');
    const destino = join(dir, 'auth.json');
    const eperm = () => Object.assign(new Error('negado'), { code: 'EPERM' });

    ligarAuth(origem, destino, {
      ligar: (alvo, caminho) => { writeFileSync(caminho, 'temporario'); throw eperm(); },
    });

    assert.equal(lstatSync(destino).isSymbolicLink(), false);
    assert.equal(readFileSync(destino, 'utf8'), 'conteudo-novo');
    assert.equal(readFileSync(origem, 'utf8'), 'conteudo-novo', 'a origem não muda');
    assert.deepEqual(readdirSync(dir), ['auth.json'], 'nenhum arquivo temporário');
    if (process.platform !== 'win32') assert.equal(statSync(destino).mode & 0o777, 0o600);

    // Destino mais novo que a origem: a cópia de reserva NÃO sobrescreve o conteúdo que pode ser o único válido.
    writeFileSync(destino, 'conteudo-do-time');
    utimes(destino, data(9000));
    utimes(origem, data(1000));
    ligarAuth(origem, destino, { ligar: () => { throw eperm(); } });
    assert.equal(readFileSync(destino, 'utf8'), 'conteudo-do-time');

    // Destino mais velho: copia o login novo, ainda sem temporário.
    const dir2 = join(a.base, 'copia2'); mkdirSync(dir2);
    const destino2 = join(dir2, 'auth.json');
    writeFileSync(destino2, 'conteudo-velho');
    utimes(destino2, data(-9000));
    ligarAuth(origem, destino2, { ligar: () => { throw eperm(); } });
    assert.equal(readFileSync(destino2, 'utf8'), 'conteudo-novo');
    assert.deepEqual(readdirSync(dir2), ['auth.json']);
    if (process.platform !== 'win32') assert.equal(statSync(destino2).mode & 0o777, 0o600);
  } finally { a.fim(); }
});

test('REQ-3 r3: ligarAuth não cria link para si mesmo com arquivo comum', () => {
  const a = ambiente();
  try {
    const pasta = join(a.base, 'mesmo'); mkdirSync(pasta);
    const arq = join(pasta, 'auth.json');
    writeFileSync(arq, 'conteudo-mesmo');
    ligarAuth(arq, arq);
    assert.equal(lstatSync(arq).isSymbolicLink(), false);
    assert.equal(readFileSync(arq, 'utf8'), 'conteudo-mesmo');
    assert.deepEqual(readdirSync(pasta), ['auth.json'], 'sem temporário');
  } finally { a.fim(); }
});

test('REQ-3 r3: origem sendo link para o destino comum não vira link para si mesmo', { skip: semLink }, () => {
  const a = ambiente();
  try {
    const pasta = join(a.base, 'link-para-destino'); mkdirSync(pasta);
    const destino = join(pasta, 'auth.json');
    const atalho = join(pasta, 'atalho.json');
    writeFileSync(destino, 'conteudo-mesmo');
    symlinkSync(destino, atalho, 'file');
    ligarAuth(atalho, destino);
    assert.equal(lstatSync(destino).isSymbolicLink(), false);
    assert.equal(readFileSync(destino, 'utf8'), 'conteudo-mesmo');
    assert.deepEqual(readdirSync(pasta).sort(), ['atalho.json', 'auth.json']);
  } finally { a.fim(); }
});

test('REQ-3: destino comum mais novo com conteúdo igual vira link; conteúdo diferente e mais novo fica como está', { skip: semLink }, () => {
  const a = ambiente();
  try {
    const origem = join(a.base, 'origem.json');
    writeFileSync(origem, 'conteudo-igual');
    utimes(origem, data(0));

    // Cópia de versões anteriores é mais nova, mas tem o mesmo conteúdo: vira link.
    const d1 = join(a.base, 'igual-novo'); mkdirSync(d1);
    const destIgual = join(d1, 'auth.json');
    writeFileSync(destIgual, 'conteudo-igual');
    utimes(destIgual, data(9000));
    ligarAuth(origem, destIgual);
    assert.equal(lstatSync(destIgual).isSymbolicLink(), true);
    assert.equal(realpathSync(destIgual), realpathSync(origem));
    assert.equal(readFileSync(destIgual, 'utf8'), 'conteudo-igual');
    assert.equal(readFileSync(origem, 'utf8'), 'conteudo-igual');
    assert.deepEqual(readdirSync(d1), ['auth.json']);

    // Conteúdo diferente e mais novo: fica arquivo comum com o conteúdo que pode ser o único válido.
    const d2 = join(a.base, 'diferente-novo'); mkdirSync(d2);
    const destDiferente = join(d2, 'auth.json');
    writeFileSync(destDiferente, 'conteudo-do-time');
    utimes(destDiferente, data(9000));
    ligarAuth(origem, destDiferente);
    assert.equal(lstatSync(destDiferente).isSymbolicLink(), false);
    assert.equal(readFileSync(destDiferente, 'utf8'), 'conteudo-do-time');
    assert.equal(readFileSync(origem, 'utf8'), 'conteudo-igual');
  } finally { a.fim(); }
});

test('REQ-3: destino comum mais novo fica como está; mais velho ou mesma data vira link', { skip: semLink }, () => {
  const a = ambiente();
  try {
    const origem = join(a.base, 'origem.json');
    writeFileSync(origem, 'conteudo-origem');
    utimes(origem, data(0));

    // Mais novo: fica arquivo comum com o conteúdo que pode ter o único conteúdo válido.
    const d1 = join(a.base, 'novo'); mkdirSync(d1);
    const destNovo = join(d1, 'auth.json');
    writeFileSync(destNovo, 'conteudo-do-time');
    utimes(destNovo, data(5000));
    ligarAuth(origem, destNovo);
    assert.equal(lstatSync(destNovo).isSymbolicLink(), false);
    assert.equal(readFileSync(destNovo, 'utf8'), 'conteudo-do-time');

    // Mais velho: vira link.
    const d2 = join(a.base, 'velho'); mkdirSync(d2);
    const destVelho = join(d2, 'auth.json');
    writeFileSync(destVelho, 'conteudo-do-time');
    utimes(destVelho, data(-5000));
    ligarAuth(origem, destVelho);
    assert.equal(lstatSync(destVelho).isSymbolicLink(), true);
    assert.equal(realpathSync(destVelho), realpathSync(origem));
    assert.deepEqual(readdirSync(d2), ['auth.json']);

    // Mesma data: vira link.
    const d3 = join(a.base, 'igual'); mkdirSync(d3);
    const destIgual = join(d3, 'auth.json');
    writeFileSync(destIgual, 'conteudo-do-time');
    utimes(destIgual, data(0));
    ligarAuth(origem, destIgual);
    assert.equal(lstatSync(destIgual).isSymbolicLink(), true);
    assert.equal(realpathSync(destIgual), realpathSync(origem));
  } finally { a.fim(); }
});

test('REQ-4: time e orquestrador ligam ao auth.json real; renovação por rename é lida pelos três', { skip: semLink }, () => {
  const a = ambiente();
  try {
    const repo = join(a.base, 'repo'); mkdirSync(repo, { recursive: true });
    const r = prepararCodexHome();
    assert.equal(r.ok, true);
    assert.equal(r.pasta, codexHomeDoTime());
    const timeAuth = join(codexHomeDoTime(), 'auth.json');
    assert.equal(lstatSync(timeAuth).isSymbolicLink(), true);
    assert.equal(realpathSync(timeAuth), realpathSync(a.auth));

    const pastaOrq = prepararHomeCodexOrq({ repo, pluginDir: join(a.base, 'plugin-vazio'), mcpArquivos: [], plataforma: 'linux' });
    assert.equal(pastaOrq, homeCodexOrq(repo));
    const orqAuth = join(pastaOrq, 'auth.json');
    assert.equal(lstatSync(orqAuth).isSymbolicLink(), true);
    assert.equal(realpathSync(orqAuth), realpathSync(a.auth));
    assert.equal(resolve(dirname(orqAuth), readlinkSync(orqAuth)), realpathSync(a.auth), 'não é link apontando para link');

    // O Codex renova trocando o arquivo real por rename: os três caminhos leem o novo conteúdo.
    const troca = join(a.base, 'auth-novo.json');
    writeFileSync(troca, 'conteudo-renovado');
    renameSync(troca, a.auth);
    assert.equal(readFileSync(a.auth, 'utf8'), 'conteudo-renovado');
    assert.equal(readFileSync(timeAuth, 'utf8'), 'conteudo-renovado');
    assert.equal(readFileSync(orqAuth, 'utf8'), 'conteudo-renovado');
  } finally { a.fim(); }
});

test('REQ-4: origem ausente mantém { ok, motivo } e link quebrado conta ok: false', () => {
  const a = ambiente();
  try {
    rmSync(a.auth); // sem ~/.codex/auth.json
    const pasta = codexHomeDoTime();
    const r = prepararCodexHome();
    assert.equal(r.ok, false);
    assert.ok(r.motivo);
    assert.match(r.motivo, /codex login/);

    // Cópia existente quando a origem some continua ok (comportamento de hoje).
    mkdirSync(pasta, { recursive: true });
    const timeAuth = join(pasta, 'auth.json');
    writeFileSync(timeAuth, 'conteudo-do-time');
    const r2 = prepararCodexHome();
    assert.equal(r2.ok, true);
    assert.equal(r2.motivo, undefined);

    if (podeLink) {
      rmSync(pasta, { recursive: true, force: true });
      mkdirSync(pasta, { recursive: true });
      symlinkSync(join(a.base, 'nao-existe.json'), timeAuth, 'file');
      const r3 = prepararCodexHome();
      assert.equal(r3.ok, false, 'link quebrado conta como ok: false');
      assert.ok(r3.motivo);
    }
  } finally { a.fim(); }
});

test('REQ-5: auth.json fica 0600 e a pasta 0700 no Linux/macOS, mesmo com o chmod seguindo o link', { skip: process.platform === 'win32' || semLink }, () => {
  const a = ambiente();
  try {
    const pasta = codexHomeDoTime();
    mkdirSync(pasta, { recursive: true, mode: 0o755 });
    const antigo = join(pasta, 'auth.json');
    writeFileSync(antigo, 'conteudo-antigo');
    utimes(antigo, data(-600000));
    const origem = a.auth;
    try { writeFileSync(origem, 'conteudo-do-usuario'); } catch { /* já existe */ }
    const r = prepararCodexHome();
    assert.equal(r.ok, true);
    assert.equal(statSync(join(pasta, 'auth.json')).mode & 0o777, 0o600);
    assert.equal(statSync(origem).mode & 0o777, 0o600, 'o chmod pode seguir o link');
    assert.equal(statSync(pasta).mode & 0o777, 0o700);
  } finally { a.fim(); }
});

test('REQ-6: doctor explica a cópia do auth.json (Linux/macOS e Windows) e passa quando é link', () => {
  const base = temp();
  try {
    const arquivo = join(base, 'auth.json');
    writeFileSync(arquivo, 'conteudo-copiado');

    const linux = avisoLoginCompartilhado({ arquivo, plataforma: 'linux' });
    assert.equal(linux.nome, 'login do Codex compartilhado');
    assert.equal(linux.ok, false);
    assert.equal(linux.obrigatorio, false);
    const txtLinux = `${linux.detalhe} ${linux.acao}`;
    assert.match(txtLinux, /renova|derrub/i);
    assert.match(txtLinux, /codex login/);
    assert.match(txtLinux, /doctor/);
    assert.doesNotMatch(txtLinux, /Modo de Desenvolvedor/i);

    const mac = avisoLoginCompartilhado({ arquivo, plataforma: 'darwin' });
    assert.equal(mac.ok, false);
    assert.equal(mac.obrigatorio, false);
    assert.match(`${mac.detalhe} ${mac.acao}`, /codex login/);
    assert.doesNotMatch(`${mac.detalhe} ${mac.acao}`, /Modo de Desenvolvedor/i);

    const win = avisoLoginCompartilhado({ arquivo, plataforma: 'win32' });
    assert.equal(win.ok, false);
    assert.equal(win.obrigatorio, false);
    const txtWin = `${win.detalhe} ${win.acao}`;
    assert.match(txtWin, /Modo de Desenvolvedor/);
    assert.match(txtWin, /codex login/);
    assert.match(txtWin, /doctor/);

    if (podeLink) {
      const origem = join(base, 'origem.json');
      writeFileSync(origem, 'conteudo-copiado');
      rmSync(arquivo);
      symlinkSync(origem, arquivo, 'file');
      const link = avisoLoginCompartilhado({ arquivo, plataforma: 'win32' });
      assert.equal(link.nome, 'login do Codex compartilhado');
      assert.equal(link.ok, true);
      assert.equal(link.obrigatorio, false);
      assert.equal(link.acao, null);
    }
  } finally { rmSync(base, { recursive: true, force: true }); }
});

const TELA_LOGIN = `  Welcome to Codex, OpenAI's command-line coding agent
  Choose how you want to use Codex.
> 1. Sign in with ChatGPT
     Usage included with Plus, Pro, Business, and Enterprise plans
  2. Sign in with Device Code
     Sign in from another device with a one-time code
  3. Sign in another way
     Use an API key or another provider
  Press enter to continue
`;
const ERRO_LOGIN = 'Error: account/read failed: account/read failed: Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again. (code -32603)';
const TELA_PRONTA = `  >_ OpenAI Codex (v0.175.0)
     /tmp/projeto
────────────────────────────────────────
› Ask Codex to do anything
────────────────────────────────────────
  ? for shortcuts
`;
const TELA_ABERTURA = '  >_ OpenAI Codex (v0.175.0) loading\n';
const ERRO_VENCIDO = 'o login do Codex venceu nesta máquina: rode `codex login` nela (sem navegador: `codex login --device-auth`), pare e inicie o orquestrador e envie de novo';

test('REQ-1 r4: tela de login seguida da tela pronta na mesma sessão deixa loginNaTela falsa', () => {
  for (const texto of [`${TELA_LOGIN}${TELA_PRONTA}`, `${TELA_LOGIN}${TELA_PRONTA}`.replace(/\s+/g, '')]) {
    assert.equal(loginNaTela(texto, 'codex'), false);
  }
});

test('REQ-2 r4: abertura antes do login e login depois da tela pronta continuam verdadeiros; login sozinho também', () => {
  assert.equal(loginNaTela(`${TELA_ABERTURA}${TELA_LOGIN}`, 'codex'), true, 'loading antes do login');
  assert.equal(loginNaTela(`${TELA_PRONTA}${TELA_LOGIN}`, 'codex'), true, 'login venceu depois e abriu por cima da tela pronta');
  assert.equal(loginNaTela(TELA_LOGIN, 'codex'), true, 'login sozinho');
});

test('REQ-3 r4: erro de token com a tela pronta redesenhada embaixo continua verdadeiro', () => {
  const tela = `${ERRO_LOGIN}\n${TELA_PRONTA}`;
  assert.equal(loginNaTela(tela, 'codex'), true);
  assert.equal(loginNaTela(tela.replace(/\s+/g, ''), 'codex'), true);
});

test('REQ-2 r3: loginNaTela tira os espaços antes de cortar o fim (preenchimento e conversa longa)', () => {
  const comEspacos = TELA_LOGIN.split('\n').map((l) => `${l}${' '.repeat(200)}`).join('\n');
  assert.equal(loginNaTela(comEspacos, 'codex'), true, 'preenchimento grande não esconde o cabeçalho');
  const antiga = `${TELA_LOGIN}\n${'conversa comum '.repeat(200)}`;
  assert.equal(loginNaTela(antiga, 'codex'), false, 'tela antiga seguida de conversa longa fica fora da janela');
});

test('REQ-7: loginNaTela reconhece login e token vencido do Codex, com ou sem espaços, e ignora conversa e outros harnesses', () => {
  for (const tela of [TELA_LOGIN, TELA_LOGIN.replace(/\s+/g, ''), ERRO_LOGIN, ERRO_LOGIN.replace(/\s+/g, '')]) {
    assert.equal(loginNaTela(tela, 'codex'), true, tela.slice(0, 40));
  }
  assert.equal(loginNaTela(`histórico anterior\n${TELA_LOGIN}`, 'codex'), true, 'fim da tela');
  assert.equal(loginNaTela(TELA_LOGIN, 'claude'), false);
  assert.equal(loginNaTela(TELA_LOGIN, 'agy'), false);
  assert.equal(loginNaTela(TELA_LOGIN, null), false);
  assert.equal(loginNaTela('conversa comum: faça o login no Codex depois', 'codex'), false);
  assert.equal(loginNaTela('› escreva aqui\nAlgo sobre login e token', 'codex'), false);
  assert.equal(loginNaTela(ERRO_LOGIN, 'claude'), false);
  // Frases soltas da tela de login ou do erro não bastam: a conversa comum pode citar só uma delas.
  assert.equal(loginNaTela('o botão Sign in with ChatGPT fica no topo da página', 'codex'), false);
  assert.equal(loginNaTela('Welcome to Codex', 'codex'), false);
  assert.equal(loginNaTela('o log diz: your refresh token was already used', 'codex'), false);
  assert.equal(loginNaTela('Sign in with ChatGPT\nSign in with Device Code', 'codex'), false, 'sem o terceiro marcador da tela');
  assert.equal(loginNaTela('access token could not be refreshed', 'codex'), false, 'sem o pedido para logar de novo');
  assert.equal(loginNaTela('Please log out and sign in again', 'codex'), false, 'sem o erro de token');
});

async function criarEstudioFakeCodex(fakeScript) {
  const a = ambiente();
  const casa = join(a.base, 'casa'); mkdirSync(casa);
  const repo = join(a.base, 'repo'); mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ orquestrador: { motor: 'codex' } }));
  const fake = join(a.base, 'codex-falso.mjs');
  writeFileSync(fake, typeof fakeScript === 'function' ? fakeScript(a.base) : fakeScript);
  const salvo = {
    HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE,
    AGY_SDLC_CODEX_BIN: process.env.AGY_SDLC_CODEX_BIN, AGY_SDLC_ESTUDIO_REGISTRAR: process.env.AGY_SDLC_ESTUDIO_REGISTRAR,
    AGY_SDLC_CODEX_SANDBOX: process.env.AGY_SDLC_CODEX_SANDBOX,
  };
  // No Linux o hub sonda a sandbox do Codex antes de abrir; o Codex falso não termina e estouraria o tempo limite.
  Object.assign(process.env, { HOME: casa, USERPROFILE: casa, AGY_SDLC_CODEX_BIN: `${process.execPath}|${fake}`, AGY_SDLC_ESTUDIO_REGISTRAR: '0', AGY_SDLC_CODEX_SANDBOX: 'ok' });
  const { iniciarEstudio } = await import('../plugin/estudio/server.mjs');
  const e = await iniciarEstudio(repo, 0);
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json', connection: 'close' };
  const base = `http://127.0.0.1:${e.porta}`;
  return {
    a, e, H, base,
    async fim() {
      try { await fetch(`${base}/api/orq/parar`, { method: 'POST', headers: H, body: '{}' }); } catch { /* já parou */ }
      await new Promise((ok) => setTimeout(ok, 600));
      try { e.orq?.parar?.(); } catch { /* já parou */ }
      try { e.fechar(); e.srv?.closeAllConnections?.(); } catch { /* fechando */ }
      await new Promise((ok) => setTimeout(ok, 600));
      for (const [k, v] of Object.entries(salvo)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
      a.fim();
    },
  };
}

test('REQ-8: tela de login no ponto de prontidão do Codex troca a mensagem e mantém o HTTP 500', { timeout: 60000 }, async () => {
  const s = await criarEstudioFakeCodex(`process.stdout.write(${JSON.stringify(TELA_LOGIN)}); setInterval(() => {}, 1000);`);
  try {
    const envio = fetch(`${s.base}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'oi' }) });
    await new Promise((ok) => setTimeout(ok, 1500)); // orq iniciado, tela de login já saiu, enviarAoOrq esperando
    s.e.orq.parar(); // fecha o harness no meio da espera: o ponto de prontidão vê a tela de login e o terminal fora do ar
    const r = await envio;
    assert.equal(r.status, 500);
    assert.equal((await r.json()).erro, ERRO_VENCIDO);
  } finally { await s.fim(); }
});

test('REQ-4 r4: login feito na própria TUI redesenha a tela pronta e o envio não responde login vencido', { timeout: 60000 }, async () => {
  const s = await criarEstudioFakeCodex(`process.stdout.write(${JSON.stringify(TELA_LOGIN)});
setTimeout(() => process.stdout.write(${JSON.stringify(TELA_PRONTA)}), 500);
setInterval(() => {}, 1000);`);
  try {
    s.e.orq.iniciar();
    const ate = Date.now() + 5000;
    while (Date.now() < ate && !(s.e.orq.saidaRecente().includes('Sign in with ChatGPT') && s.e.orq.saidaRecente().includes('Ask Codex to do anything'))) await new Promise((ok) => setTimeout(ok, 150));
    assert.equal(s.e.orq.vivo, true);
    assert.match(s.e.orq.saidaRecente(), /Sign in with ChatGPT/);
    assert.match(s.e.orq.saidaRecente(), /Ask Codex to do anything/);
    const r = await fetch(`${s.base}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'oi' }) });
    const corpo = await r.json();
    assert.notEqual(corpo.erro, ERRO_VENCIDO);
    assert.doesNotMatch(String(corpo.erro || ''), /login do Codex venceu/);
  } finally { await s.fim(); }
});

test('REQ-1 r3: sessão nova do Codex não herda a tela de login da anterior no envio', { timeout: 60000 }, async () => {
  const s = await criarEstudioFakeCodex((base) => {
    const marca = join(base, 'sessao.txt');
    return `import { existsSync, writeFileSync } from 'node:fs';
const marca = ${JSON.stringify(marca)};
const primeira = !existsSync(marca);
if (primeira) writeFileSync(marca, '1');
process.stdout.write(primeira ? ${JSON.stringify(TELA_LOGIN)} : ${JSON.stringify('OpenAI Codex\n› Ask Codex to do anything\n')});
setInterval(() => {}, 1000);`;
  });
  try {
    s.e.orq.iniciar();
    const ate1 = Date.now() + 5000;
    while (Date.now() < ate1 && !s.e.orq.tela(3000).includes('Sign in with ChatGPT')) await new Promise((ok) => setTimeout(ok, 150));
    assert.equal(s.e.orq.vivo, true);
    await fetch(`${s.base}/api/orq/parar`, { method: 'POST', headers: s.H, body: '{}' });
    const ateParou = Date.now() + 5000;
    while (Date.now() < ateParou && s.e.orq.vivo) await new Promise((ok) => setTimeout(ok, 150));
    assert.equal(s.e.orq.vivo, false);

    s.e.orq.iniciar();
    const ate2 = Date.now() + 5000;
    while (Date.now() < ate2 && !s.e.orq.tela(3000).includes('Ask Codex to do anything')) await new Promise((ok) => setTimeout(ok, 150));
    assert.match(s.e.orq.tela(3000), /Sign in with ChatGPT/, 'a tela velha continua no buffer do terminal');
    assert.match(s.e.orq.saidaRecente(), /Ask Codex to do anything/);

    const r = await fetch(`${s.base}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'oi' }) });
    const corpo = await r.json();
    assert.notEqual(corpo.erro, ERRO_VENCIDO);
    assert.doesNotMatch(String(corpo.erro || ''), /login do Codex venceu/);
  } finally { await s.fim(); }
});

test('REQ-8: tela de login com orquestrador vivo responde 409 com a mensagem do login do Codex', { timeout: 60000 }, async () => {
  const s = await criarEstudioFakeCodex(`process.stdout.write(${JSON.stringify(TELA_LOGIN)}); setInterval(() => {}, 1000);`);
  try {
    s.e.orq.iniciar();
    const ate = Date.now() + 5000;
    while (Date.now() < ate && !s.e.orq.tela(3000).includes('Sign in with ChatGPT')) await new Promise((ok) => setTimeout(ok, 150));
    assert.equal(s.e.orq.vivo, true);
    const r = await fetch(`${s.base}/api/orq/enviar`, { method: 'POST', headers: s.H, body: JSON.stringify({ texto: 'oi' }) });
    assert.equal(r.status, 409);
    assert.equal((await r.json()).erro, ERRO_VENCIDO);
  } finally { await s.fim(); }
});
