// E4/E1 A1–A4: verify confiável (trava por máquina, timeout reexecutado sozinho, falha em teste alheio é infra).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arqTrava, comTravaDeVerify } from '../plugin/hub/lib/verify-trava.mjs';
import { git, projetoHub } from './projeto-hub.mjs';

const TRAVA = fileURLToPath(new URL('../plugin/hub/lib/verify-trava.mjs', import.meta.url));
const dirTemp = () => mkdtempSync(join(tmpdir(), 'agy-e4-trava-'));

test('A1: duas suítes na mesma máquina não rodam juntas', async () => {
  const dir = dirTemp();
  const log = join(dir, 'ordem.txt');
  const filho = join(dir, 'filho.mjs');
  writeFileSync(filho, `import { appendFileSync } from 'node:fs';\nimport { comTravaDeVerify } from ${JSON.stringify('file:///' + TRAVA.replace(/\\/g, '/'))};\nconst id = process.argv[2];\ncomTravaDeVerify(() => { appendFileSync(${JSON.stringify(log)}, id + ':ini:' + Date.now() + '\\n'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600); appendFileSync(${JSON.stringify(log)}, id + ':fim:' + Date.now() + '\\n'); }, { dir: ${JSON.stringify(dir)}, esperaMaxS: 20 });\n`);
  const rodar = (id) => new Promise((res) => spawn(process.execPath, [filho, id], { stdio: 'ignore', windowsHide: true }).on('close', res));
  await Promise.all([rodar('a'), rodar('b'), rodar('c')]);
  const linhas = readFileSync(log, 'utf8').trim().split('\n').map((l) => l.split(':'));
  assert.equal(linhas.length, 6);
  // cada "ini" vem logo depois do "fim" do anterior: nunca dois ini seguidos
  linhas.forEach((l, i) => assert.equal(l[1], i % 2 === 0 ? 'ini' : 'fim', `sobreposição: ${linhas.map((x) => x.slice(0, 2).join(':')).join(' ')}`));
  assert.equal(existsSync(arqTrava(dir)), false, 'a trava é solta no fim');
});

test('A1: espera estourada roda mesmo assim e registra; trava de pid morto sai; trava: false desliga', () => {
  const dir = dirTemp();
  writeFileSync(arqTrava(dir), JSON.stringify({ pid: process.pid, inicio: Date.now() })); // outro verify vivo (nós mesmos)
  const msgs = [];
  const r = comTravaDeVerify(() => 'rodou', { dir, esperaMaxS: 0.6, log: (m) => msgs.push(m) });
  assert.equal(r.valor, 'rodou');
  assert.equal(r.semTrava, 'espera');
  assert.ok(msgs.some((m) => /esperando a trava/.test(m)) && msgs.some((m) => /rodou sem ela/.test(m)), msgs.join('|'));
  assert.ok(existsSync(arqTrava(dir)), 'a trava do outro não é apagada');

  const dir2 = dirTemp();
  writeFileSync(arqTrava(dir2), JSON.stringify({ pid: 2147483000, inicio: Date.now() })); // pid que não existe
  const r2 = comTravaDeVerify(() => 1, { dir: dir2, esperaMaxS: 5 });
  assert.equal(r2.semTrava, undefined);
  assert.ok(r2.esperouMs < 3000);

  const dir3 = dirTemp();
  writeFileSync(arqTrava(dir3), JSON.stringify({ pid: process.pid, inicio: Date.now() - 3 * 3600000 })); // velha demais
  assert.equal(comTravaDeVerify(() => 1, { dir: dir3, esperaMaxS: 5, tetoS: 60 }).semTrava, undefined);

  const dir4 = dirTemp();
  writeFileSync(arqTrava(dir4), JSON.stringify({ pid: process.pid, inicio: Date.now() }));
  assert.equal(comTravaDeVerify(() => 1, { dir: dir4, desligada: true }).semTrava, 'desligada');
});

const projetoComVerify = (verify = {}) => {
  const t =projetoHub({ iniciar: false, time: { verify: { cmd: 'node verify-fixture.mjs', isolado: 'node -e "process.exit(0)"', timeout_s: 60, trava: false, ...verify } } });
  const contagem = join(t.repo, '.agy-sdlc', 'suite-contagem.txt');
  mkdirSync(join(t.repo, 'tests'), { recursive: true });
  writeFileSync(join(t.repo, 'tests', 'alheio.test.mjs'), '');
  return { t, contagem };
};
const rodouVezes = (contagem) => (existsSync(contagem) ? readFileSync(contagem, 'utf8').length : 0);
const fixtureDe = (t, contagem, corpo) => {
  writeFileSync(join(t.repo, 'verify-fixture.mjs'), `import { appendFileSync, readFileSync } from 'node:fs';\nif (process.cwd().includes('integracao')) {\n  appendFileSync(${JSON.stringify(contagem)}, 'x');\n  const n = readFileSync(${JSON.stringify(contagem)}, 'utf8').length;\n  ${corpo}\n}\n`);
  git(t.repo, 'checkout', 'dev');
  git(t.repo, 'add', 'tests/alheio.test.mjs', 'verify-fixture.mjs');
  git(t.repo, 'commit', '-q', '-m', 'verify fixture');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);
};
const tap = (nome, erro, local) => `console.log(${JSON.stringify(`not ok 1 - ${nome}\n  ---\n  error: ${erro}\n${local ? `  location: '${local}:3:4'\n` : ''}  ...`)}); process.exitCode = 1;`;

test('A2: verify que estoura o tempo de um teste roda de novo, inteiro e sozinho, e passa', { timeout: 180000 }, () => {
  const { t, contagem } = projetoComVerify();
  fixtureDe(t, contagem, `if (n === 1) { ${tap('teste lento', 'test timed out after 5000ms', null)} }`);
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(rodouVezes(contagem), 2, 'a suíte inteira rodou duas vezes (a 2ª sozinha)');
  const ev = t.eventos().find((e) => e.tipo === 'verify_instavel' && e.estagio === 'build');
  assert.equal(ev?.classe, 'infra');
});

test('A3: falha só em teste que o dev não tocou e que passa sozinho é infra, não reprovação', { timeout: 180000 }, () => {
  const { t, contagem } = projetoComVerify();
  fixtureDe(t, contagem, tap('teste alheio', 'falha transitória', 'tests/alheio.test.mjs'));
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.ok(t.eventos().some((e) => e.tipo === 'verify_infra' && e.arquivos.includes('tests/alheio.test.mjs')));
  assert.equal(t.eventos().find((e) => e.tipo === 'verify_instavel')?.classe, 'infra');
});

test('A3: o mesmo teste instável, mas num arquivo que o dev mudou, é só instável (não infra)', { timeout: 180000 }, () => {
  const { t, contagem } = projetoComVerify();
  fixtureDe(t, contagem, tap('teste do dev', 'falha transitória', 'arquivo-dev-1.txt'));
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(t.eventos().find((e) => e.tipo === 'verify_instavel')?.classe, 'instavel');
  assert.ok(!t.eventos().some((e) => e.tipo === 'verify_infra'));
});

test('A4: falha que reproduz sozinha continua reprovando e a suíte não é pulada nem repetida à toa', { timeout: 180000 }, () => {
  const { t, contagem } = projetoComVerify({ isolado: 'node -e "process.exit(1)"' });
  fixtureDe(t, contagem, tap('teste real', 'esperava 2, veio 3', 'tests/alheio.test.mjs'));
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.equal(rodouVezes(contagem), 1, 'sem texto de timeout, a suíte roda uma vez só');
});

test('N2: falhouPorTimeout reconhece marcas dos corredores e ignora a palavra solta', async () => {
  const { falhouPorTimeout } = await import('../plugin/hub/lib/stages.mjs');
  for (const t of ['test timed out after 5000ms', 'Error: Test timed out in 5000ms.', 'Exceeded timeout of 5000 ms for a test', 'Error: Timeout of 2000ms exceeded.',
    'code: ETIMEDOUT', "failureType: 'cancelledByParent', error: 'test timed out'", 'ERR_TEST_FAILURE: test timed out after 100ms', 'Hook timed out in 10000ms']) assert.equal(falhouPorTimeout(t), true, t);
  for (const t of ['ok 1 - respeita o timeout configurado', 'timeout: 30', 'esperava 2, veio 3', 'set timeout handler', '']) assert.equal(falhouPorTimeout(t), false, t);
});

test('N1: timeout no texto sem nenhuma falha lida também roda a suíte de novo, inteira e sozinha', { timeout: 180000 }, () => {
  const { t, contagem } = projetoComVerify();
  fixtureDe(t, contagem, "if (n === 1) { console.log('Error: test timed out after 5000ms'); process.exitCode = 1; }");
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'pass', JSON.stringify(r));
  assert.equal(rodouVezes(contagem), 2);
  assert.equal(t.eventos().find((e) => e.tipo === 'verify_instavel' && e.estagio === 'build')?.classe, 'infra');
});

test('N4: com uma trava velha, dois ou três que esperam não rodam juntos nem apagam a trava um do outro', async () => {
  const dir = dirTemp();
  writeFileSync(arqTrava(dir), JSON.stringify({ pid: 2147483000, inicio: Date.now() })); // dono morto
  const log = join(dir, 'ordem.txt');
  const filho = join(dir, 'filho.mjs');
  const lib = JSON.stringify('file:///' + TRAVA.split(String.fromCharCode(92)).join('/'));
  writeFileSync(filho, [
    "import { appendFileSync } from 'node:fs';",
    `import { comTravaDeVerify } from ${lib};`,
    'const id = process.argv[2];',
    `const anota = (t) => appendFileSync(${JSON.stringify(log)}, id + t + String.fromCharCode(10));`,
    `const r = comTravaDeVerify(() => { anota(':ini'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); anota(':fim'); }, { dir: ${JSON.stringify(dir)}, esperaMaxS: 30 });`,
    "if (r.semTrava) anota(':SEMTRAVA');",
  ].join(String.fromCharCode(10)));
  const rodar = (id) => new Promise((res) => spawn(process.execPath, [filho, id], { stdio: 'ignore', windowsHide: true }).on('close', res));
  await Promise.all([rodar('a'), rodar('b'), rodar('c')]);
  const linhas = readFileSync(log, 'utf8').trim().split('\n');
  assert.ok(!linhas.some((l) => /SEMTRAVA/.test(l)), linhas.join(' '));
  assert.equal(linhas.length, 6);
  linhas.forEach((l, i) => assert.match(l, i % 2 === 0 ? /:ini$/ : /:fim$/, `sobreposição: ${linhas.join(' ')}`));
  assert.equal(existsSync(arqTrava(dir)), false);
});

test('N5: todo verify isolado (build e entrega) roda dentro da trava', () => {
  const hub = readFileSync(fileURLToPath(new URL('../plugin/hub/agy-hub.mjs', import.meta.url)), 'utf8');
  const stages = readFileSync(fileURLToPath(new URL('../plugin/hub/lib/stages.mjs', import.meta.url)), 'utf8');
  for (const [nome, src] of [['agy-hub', hub], ['stages', stages]]) {
    const usos = [...src.matchAll(/reverificarIsolado\(/g)].filter((m) => !/import|function/.test(src.slice(Math.max(0, m.index - 20), m.index)));
    assert.ok(usos.length > 0, nome);
    for (const m of usos) assert.match(src.slice(Math.max(0, m.index - 40), m.index), /comTravaDeVerify\(\(\) => $/, `${nome}: reverificarIsolado fora da trava`);
  }
});
