// Ticket 05: respostas automáticas do xterm.js não são digitação do dono; status e resumo mostram se há estágio vivo.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarOrqEstado, ehTecla } from '../plugin/estudio/orq-estado.mjs';
import { resumoEstado } from '../plugin/hub/lib/resumo-estado.mjs';
import { AVISO_ESTAGIO_INICIADO } from '../plugin/hub/lib/canal-orquestrador.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const HUB = join(RAIZ, 'plugin', 'hub', 'agy-hub.mjs');
const T0 = Date.parse('2026-12-18T12:00:00Z');
const temp = (p) => mkdtempSync(join(tmpdir(), p));

// Lista de respostas automáticas do xterm.js 5.5.0 (F1 do ticket).
const RESPOSTAS = [
  '\x1b[I', '\x1b[O', '\x1b[?1;2c', '\x1b[?6c', '\x1b[>0;276;0c', '\x1b[>85;95;0c', '\x1b[>83;40003;0c',
  '\x1b[8;0$y', '\x1b[?2026;2$y', '\x1b[0n', '\x1b[12;40R', '\x1b[?12;40R',
  '\x1b[4;10;20t', '\x1b[6;10;20t', '\x1b[8;20;40t',
  '\x1b]11;rgb:0/0/0\x1b\\', '\x1bP1$r\x1b\\', '\x1bP0$r\x1b\\', '\x1b[<0;1;1M', '\x1b[<0;1;2m', '\x1b[Mabc',
];

test('REQ-1: resposta automática do terminal não é tecla, sozinha nem em par; tecla de verdade é', () => {
  for (const r of RESPOSTAS) {
    assert.equal(ehTecla(r), false, JSON.stringify(r));
    for (const outra of RESPOSTAS) assert.equal(ehTecla(r + outra), false, `${JSON.stringify(r)}+${JSON.stringify(outra)}`);
  }
  for (const d of ['a', '\r', '\x1b[200~texto\x1b[201~', '\x1b[A', '\x1b[B', '\x1b', '\x1b[8;0$ya', '[8;0$y']) {
    assert.equal(ehTecla(d), true, JSON.stringify(d));
  }
});

test('REQ-2: resposta ANSI não liga digitando e o /exit do dono em seguida ainda conta', () => {
  let agora = T0;
  let reg = {};
  const orq = { vivo: true, proc: null, ultimaSaida: T0, inicio: new Date(T0).toISOString(), tela: () => '❯ ' };
  const e = criarOrqEstado({ orq, ocupado: () => false, lerReg: () => reg, gravarReg: (x) => { reg = { ...reg, ...x }; }, relogio: () => agora });
  e.amostrar();
  orq.aoDigitar('\x1b[8;0$y');
  assert.equal(e.digitando(), false);
  for (const c of '/exit') orq.aoDigitar(c);
  orq.aoDigitar('\r');
  agora += 20000;
  orq.vivo = false;
  e.amostrar();
  assert.ok(reg.paradoPeloDono, 'a saída digitada pelo dono foi marcada');
});

test('REQ-2 ticket 06: rascunho ignora respostas automáticas no mesmo pedaço de entrada', () => {
  let agora = T0;
  let reg = {};
  const orq = { vivo: true, proc: null, ultimaSaida: T0, inicio: new Date(T0).toISOString(), tela: () => '❯ ' };
  const e = criarOrqEstado({ orq, ocupado: () => false, lerReg: () => reg, gravarReg: (x) => { reg = { ...reg, ...x }; }, relogio: () => agora });
  e.amostrar();
  orq.aoDigitar('texto');
  orq.aoDigitar('\r\x1b[I');
  agora += 3 * 60000;
  assert.equal(e.digitando(), false, 'Enter seguido de resposta automática não mantém rascunho');
  orq.aoDigitar('a\x1b[I');
  agora += 3 * 60000;
  assert.equal(e.digitando(), true, 'texto de verdade ainda marca rascunho');
});

function demanda(repo, slug, { estado = 'rodando', estagio = 'build' } = {}) {
  mkdirSync(join(repo, 'specs', slug), { recursive: true });
  writeFileSync(join(repo, 'specs', slug, 'pipeline.json'), JSON.stringify({
    slug, adw: 'hotfix', estagios: ['build', 'review', 'aprovar'], historico: [], estado, estagio,
    tentativa_build: 1, base: 'dev', atualizado: '2026-12-18T12:00:00.000Z',
  }));
}

function projeto({ laco = null, slug = 'todo', estado = 'rodando', estagio = 'build' } = {}) {
  const repo = temp('agy-desp-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo, windowsHide: true });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', ...(laco ? { laco } : {}) }));
  demanda(repo, slug, { estado, estagio });
  return repo;
}

function travaViva(repo, slug) {
  writeFileSync(join(repo, 'specs', slug, '.lock'), JSON.stringify({ pid: process.pid, inicio: Date.now(), batida: Date.now() }));
}

const status = (repo, ...args) => {
  const r = execFileSync(process.execPath, [HUB, 'status', ...args, '--repo', repo], {
    cwd: repo, encoding: 'utf8', windowsHide: true, env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0' },
  });
  return JSON.parse(r.trim().split('\n').pop());
};

test('REQ-3: status com slug traz estagio_rodando e proximo, sem gravar o pipeline', () => {
  const repo = projeto();
  const arq = join(repo, 'specs', 'todo', 'pipeline.json');
  const bruto = readFileSync(arq, 'utf8');
  const s = status(repo, 'todo');
  assert.equal(s.ok, true);
  assert.equal(s.pipeline.slug, 'todo');
  assert.equal(s.pipeline.estado, 'rodando');
  assert.deepEqual(s.pipeline, JSON.parse(bruto));
  assert.equal(s.estagio_rodando, false);
  assert.match(s.proximo, /nenhum estágio está rodando/i);
  assert.match(s.proximo, /build/);
  assert.match(s.proximo, /hub_stage/);
  assert.match(s.proximo, /HUB stage todo/);
  assert.equal(readFileSync(arq, 'utf8'), bruto, 'status não grava pipeline.json');

  const repoHub = projeto({ laco: 'hub' });
  const sh = status(repoHub, 'todo');
  assert.equal(sh.estagio_rodando, false);
  assert.match(sh.proximo, /nenhum estágio está rodando/i);
  assert.match(sh.proximo, /hub/i);
  assert.match(sh.proximo, /inicia/i);
  assert.doesNotMatch(sh.proximo, /hub_stage/);

  const repoVivo = projeto();
  travaViva(repoVivo, 'todo');
  const sv = status(repoVivo, 'todo');
  assert.equal(sv.estagio_rodando, true);
  assert.equal('proximo' in sv, false);

  const repoParado = projeto({ estado: 'bloqueado' });
  const sp = status(repoParado, 'todo');
  assert.equal(sp.estagio_rodando, false);
  assert.equal('proximo' in sp, false);
});

test('REQ-4: status sem slug traz estagio_rodando e proximo em cada demanda', () => {
  const repo = projeto({ slug: 'a' });
  demanda(repo, 'b');
  travaViva(repo, 'b');
  demanda(repo, 'c', { estado: 'aguardando_aprovacao' });
  const arqs = ['a', 'b', 'c'].map((s) => join(repo, 'specs', s, 'pipeline.json'));
  const antes = arqs.map((a) => readFileSync(a, 'utf8'));
  const s = status(repo);
  assert.equal(s.ok, true);
  const por = Object.fromEntries(s.demandas.map((d) => [d.slug, d]));
  assert.equal(por.a.estagio_rodando, false);
  assert.match(por.a.proximo, /nenhum estágio está rodando/i);
  assert.match(por.a.proximo, /HUB stage a/);
  assert.equal(por.b.estagio_rodando, true);
  assert.equal('proximo' in por.b, false);
  assert.equal(por.c.estagio_rodando, false);
  assert.equal('proximo' in por.c, false);
  assert.equal(por.a.estado, 'rodando');
  assert.deepEqual(arqs.map((a) => readFileSync(a, 'utf8')), antes, 'status não grava pipeline.json');

  const repoHub = projeto({ laco: 'hub', slug: 'a' });
  const sh = status(repoHub);
  assert.match(sh.demandas[0].proximo, /hub/i);
  assert.match(sh.demandas[0].proximo, /inicia/i);
});

test('REQ-5: resumo de estado diz que não há estágio vivo no laço orquestrador', () => {
  const repo = projeto();
  const r = resumoEstado(repo);
  assert.match(r, /todo rodando \(build, tentativa 1, sem estágio vivo: rode HUB stage todo\)/);
  const repoVivo = projeto();
  travaViva(repoVivo, 'todo');
  const rv = resumoEstado(repoVivo);
  assert.match(rv, /build, tentativa 1, estágio vivo/);
  assert.doesNotMatch(rv, /sem estágio vivo/);
  const repoHub = projeto({ laco: 'hub' });
  assert.doesNotMatch(resumoEstado(repoHub), /rode HUB stage/);
});

test('REQ-3 ticket 06: a instrução rode HUB stage leva o slug inteiro e o prefixo da linha corta em 40', () => {
  const slug = `slug-${'z'.repeat(55)}`;
  assert.equal(slug.length, 60);
  const repo = projeto({ slug });
  const r = resumoEstado(repo);
  assert.ok(r.includes(`${slug.slice(0, 40)} rodando (build, tentativa 1, sem estágio vivo: rode HUB stage ${slug})`), r);
});

test('REQ-6: aviso do hub_stage em segundo plano diz que só este estágio foi iniciado', () => {
  assert.match(AVISO_ESTAGIO_INICIADO, /só este estágio foi iniciado/i);
  assert.match(AVISO_ESTAGIO_INICIADO, /outro hub_stage/);
  assert.match(AVISO_ESTAGIO_INICIADO, /hub_despertar/);
  assert.match(AVISO_ESTAGIO_INICIADO, /hub_status/);
});

test('REQ-7: run.md e CONTRATO.md documentam rodando, estagio_rodando, proximo e as respostas do terminal', () => {
  const run = readFileSync(join(RAIZ, 'plugin', 'procedimentos', 'run.md'), 'utf8');
  assert.match(run, /`rodando`[^\n]*estado da demanda/i);
  assert.match(run, /não prova de processo vivo/i);
  assert.match(run, /novo `HUB stage/i);
  assert.match(run, /estagio_rodando/);
  const contrato = readFileSync(join(RAIZ, 'plugin', 'CONTRATO.md'), 'utf8');
  assert.match(contrato, /estagio_rodando/);
  assert.match(contrato, /proximo/);
  assert.match(contrato, /hub_stage/);
  assert.match(contrato, /xterm/);
  assert.match(contrato, /\$y/);
});
