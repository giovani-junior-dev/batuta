import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { arquivoModulo, paginaComModulos } from '../plugin/estudio/modulos.mjs';

process.env.AGY_SDLC_ESTUDIO_REGISTRAR = '0';

function pastaDeRotas() {
  const d = mkdtempSync(join(tmpdir(), 'agy-rotas-'));
  writeFileSync(join(d, 'a-bom.mjs'), "export function rotas(ctx) { return async (req, res, url) => { if (url.pathname !== '/api/exemplo') return false; ctx.json(res, 200, { ok: true }); return true; }; }\n");
  writeFileSync(join(d, 'b-erro.mjs'), "export function rotas() { return async (req, res, url) => { if (url.pathname === '/api/erro') throw new Error('quebrou'); if (url.pathname === '/api/tarde') { res.writeHead(200); res.write('x'); throw new Error('tarde'); } return false; }; }\n");
  writeFileSync(join(d, 'c-sintaxe.mjs'), 'export function rotas( {\n');
  writeFileSync(join(d, 'd-passiva.mjs'), "export const passiva = true;\nexport function rotas(ctx) { return async (req, res, url) => { if (url.pathname !== '/api/passiva') return false; ctx.json(res, 200, { passiva: true }); return true; }; }\n");
  return d;
}

async function conferir(base, cab) {
  assert.equal((await fetch(`${base}/api/exemplo`)).status, 403, 'sem token');
  assert.equal((await fetch(`${base}/api/exemplo`, { headers: { ...cab, origin: 'https://fora.example' } })).status, 403, 'origem de fora');
  const r = await fetch(`${base}/api/exemplo`, { headers: cab });
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true });
  const e = await fetch(`${base}/api/erro`, { headers: cab });
  assert.equal(e.status, 500); assert.equal((await e.json()).erro, 'quebrou');
  await assert.rejects(async () => { await (await fetch(`${base}/api/tarde`, { headers: cab })).text(); }, 'resposta já começada é cortada');
  assert.deepEqual(await (await fetch(`${base}/api/passiva`, { headers: cab })).json(), { passiva: true });
  assert.equal((await fetch(`${base}/api/nao-existe`, { headers: cab })).status, 404);
  assert.equal((await fetch(`${base}/api/exemplo`, { headers: cab })).status, 200, 'segue no ar depois dos erros');
}

test('rotas por módulo no Estúdio e no portal: token, origem, erro, módulo quebrado e rota passiva', { timeout: 60000 }, async () => {
  const repo = join(mkdtempSync(join(tmpdir(), 'agy-fund-')), 'app');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: repo });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main' }));
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const { iniciarPortal } = await import('../plugin/estudio/portal.mjs');
  const inicio = 47000 + Math.floor(Math.random() * 900);
  const e = await iniciarEstudio(repo, await portaLivre(inicio, 200), { pastaRotas: pastaDeRotas() });
  const p = await iniciarPortal(await portaLivre(e.porta + 1, 200), { pastaRotas: pastaDeRotas() });
  try {
    const baseE = `http://127.0.0.1:${e.porta}`;
    await conferir(baseE, { 'x-estudio-token': e.token });
    await conferir(`http://127.0.0.1:${p.porta}`, { 'x-portal-token': p.token });
    // Consulta passiva não conta como uso; a comum conta.
    const ocioso = async () => (await (await fetch(`${baseE}/api/ocioso`, { headers: { 'x-estudio-token': e.token } })).json()).min;
    await new Promise((r) => setTimeout(r, 1300));
    await fetch(`${baseE}/api/passiva`, { headers: { 'x-estudio-token': e.token } });
    assert.ok(await ocioso() >= 0.02, 'a passiva não zera o relógio de uso');
    await fetch(`${baseE}/api/exemplo`, { headers: { 'x-estudio-token': e.token } });
    assert.ok(await ocioso() < 0.02, 'a comum zera');
    for (const b of [baseE, `http://127.0.0.1:${p.porta}`]) {
      const html = await (await fetch(`${b}/`)).text();
      assert.ok(!html.includes('<!-- modulos:'), 'marcadores trocados');
    }
    assert.equal((await fetch(`${baseE}/mod/LEIA.md`)).status, 404, 'só .js e .css');
    assert.equal((await fetch(`${baseE}/mod/%2e%2e/estudio.js`)).status, 200, 'o navegador normaliza para /estudio.js, que é público');
  } finally { e.fechar(); p.fechar(); }
});

test('estáticos de módulo: pastas liberadas, .js e .css, sem sair da pasta; página recebe os módulos em ordem', () => {
  const pub = mkdtempSync(join(tmpdir(), 'agy-pub-'));
  mkdirSync(join(pub, 'mod', 'sub'), { recursive: true });
  writeFileSync(join(pub, 'segredo.js'), '');
  for (const n of ['b.js', 'a.js', 'a.css', 'x.md', 'sub/c.js']) writeFileSync(join(pub, 'mod', n), '');
  const ok = (c) => arquivoModulo(pub, c, ['mod']) !== null;
  assert.ok(ok('/mod/a.js') && ok('/mod/a.css') && ok('/mod/sub/c.js'));
  for (const c of ['/mod/x.md', '/mod/../segredo.js', '/mod/sub/../../segredo.js', '/mod/..\\segredo.js', '/segredo.js', '/outra/a.js', '/mod/nao.js', '/mod/']) assert.ok(!ok(c), c);
  writeFileSync(join(pub, 'p.html'), '<head><!-- modulos:css --></head><!-- modulos:js -->');
  assert.equal(paginaComModulos(join(pub, 'p.html'), pub, 'mod'), '<head><link rel="stylesheet" href="mod/a.css"></head><script src="mod/a.js"></script>\n<script src="mod/b.js"></script>');
});

test('I18N.somar: registra textos por idioma e recusa chave repetida', () => {
  const doc = { documentElement: {}, querySelectorAll: () => [] };
  const win = { dispatchEvent() {} };
  vm.runInNewContext(readFileSync(new URL('../plugin/estudio/public/i18n.js', import.meta.url), 'utf8'), { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, CustomEvent: class {} });
  win.I18N.somar({ en: { 'x.teste': 'Hi {n}' }, pt: { 'x.teste': 'Oi {n}' }, es: { 'x.teste': 'Hola {n}' } });
  assert.equal(win.I18N.t('x.teste', { n: 1 }), 'Hi 1');
  win.I18N.mudar('es'); assert.equal(win.I18N.t('x.teste', { n: 1 }), 'Hola 1');
  assert.throws(() => win.I18N.somar({ en: { 'x.teste': 'outro' } }), /repetido/);
});
