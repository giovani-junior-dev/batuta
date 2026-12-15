// F12: `agy-hub descartar <slug>` joga fora o run da demanda e volta ao ponto antes do `init`, só para o dono.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comandoDoDono } from '../plugin/hooks/dono.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');

function projeto() {
  const repo = mkdtempSync(join(tmpdir(), 'agy-descartar-'));
  const g = (...a) => execFileSync('git', a, { windowsHide: true, cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  g('init', '-q', '-b', 'main');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main' }));
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\n');
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  g('add', 'a.txt', '.gitignore'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  const hub = (args, env = {}) => {
    const e = { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', ...env };
    if (env.AGY_SDLC_ORQ === undefined) delete e.AGY_SDLC_ORQ;
    try { return JSON.parse(execFileSync(process.execPath, [HUB, ...args], { windowsHide: true, cwd: repo, env: e, encoding: 'utf8' }).trim().split('\n').pop()); } catch (err) { return JSON.parse(String(err.stdout).trim().split('\n').pop()); }
  };
  return { repo, g, hub };
}

/** Demanda x iniciada: pipeline, run, stories, SPEC, tarefa, worktrees, branches (dev e uma fase de enxame), marcas. */
function demanda(p, slug, { entregue = false } = {}) {
  const { repo, g } = p;
  const spec = join(repo, 'specs', slug);
  for (const d of ['runs/build-1', 'stories', 'tarefas']) mkdirSync(join(spec, d), { recursive: true });
  writeFileSync(join(spec, 'SPEC.md'), '# SPEC\n'); writeFileSync(join(spec, 'orientacao.md'), 'oriente\n');
  writeFileSync(join(spec, 'tarefas', 'dev-1.md'), '# dev-1\n'); writeFileSync(join(spec, 'sessoes.json'), '[]');
  writeFileSync(join(spec, 'stories', 'stories.md'), '# s\n'); writeFileSync(join(spec, 'runs', 'build-1', 'x.log'), 'log\n');
  writeFileSync(join(spec, 'pipeline.json'), JSON.stringify({ slug, adw: 'feature', estado: 'bloqueado', estagio: 'build', branch: `feat/${slug}`, ...(entregue ? { entrega: { via: 'merge' } } : {}) }));
  const fase = join(repo, 'specs', `${slug}--f1`);
  mkdirSync(fase, { recursive: true });
  writeFileSync(join(fase, 'pipeline.json'), JSON.stringify({ slug: `${slug}--f1`, adw: 'fase', estado: 'rodando', estagio: 'build', fase_de: slug, fase_id: 'f1' }));
  mkdirSync(join(repo, 'intent'), { recursive: true }); writeFileSync(join(repo, 'intent', `${slug}.md`), '# intent\n');
  mkdirSync(join(repo, 'docs', 'planos', slug), { recursive: true }); writeFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), '<html></html>');
  const wt = join(repo, '.agy-sdlc', 'wt');
  g('worktree', 'add', '-q', '-b', `feat/${slug}`, join(wt, slug, 'integracao'), 'main');
  g('worktree', 'add', '-q', '-b', `feat/${slug}--dev-1`, join(wt, slug, 'dev-1'), 'main');
  g('worktree', 'add', '-q', '-b', `feat/${slug}--f1`, join(wt, `${slug}--f1`, 'integracao'), 'main');
  g('branch', `feat/${slug}--f1--dev-1`, 'main');
  g('branch', 'feat/outra', 'main');
  writeFileSync(join(repo, '.agy-sdlc', 'plano-hash.json'), JSON.stringify({ [slug]: 'abc', outra: 'def' }));
  writeFileSync(join(repo, '.agy-sdlc', 'preparados.json'), JSON.stringify({ [join(wt, slug, 'integracao').toLowerCase()]: { feito: [] }, [join(wt, 'outra', 'integracao').toLowerCase()]: { feito: [] } }));
  return { spec, wt };
}

test('descartar: volta ao ponto antes do init, guarda o estado e mantém intent, plano e orientacao', () => {
  const p = projeto();
  try {
    const { spec, wt } = demanda(p, 'x');
    const r = p.hub(['descartar', 'x', '--motivo', 'recomeçar do plano']);
    assert.equal(r.ok, true, JSON.stringify(r));
    // worktrees e branches da demanda, dos devs e das fases saem; a branch de outra demanda fica
    assert.ok(!existsSync(join(wt, 'x')) && !existsSync(join(wt, 'x--f1')), 'worktrees removidos');
    assert.equal(p.g('branch', '--list', 'feat/x*'), '');
    assert.match(p.g('branch', '--list', 'feat/outra'), /feat\/outra/);
    assert.deepEqual([...r.branches].sort(), ['feat/x', 'feat/x--dev-1', 'feat/x--f1', 'feat/x--f1--dev-1']);
    // estado movido, nada apagado
    for (const n of ['pipeline.json', 'runs', 'stories', 'SPEC.md', 'tarefas', 'sessoes.json']) assert.ok(!existsSync(join(spec, n)), `${n} saiu de specs/x`);
    assert.match(r.destino.replace(/\\/g, '/'), /\.agy-sdlc\/descartados\/x-\d{8}$/);
    for (const n of ['pipeline.json', 'runs/build-1/x.log', 'stories/stories.md', 'SPEC.md', 'tarefas/dev-1.md', 'sessoes.json', 'fases/x--f1/pipeline.json']) assert.ok(existsSync(join(r.destino, n)), `${n} guardado`);
    assert.ok(!existsSync(join(p.repo, 'specs', 'x--f1')), 'pasta da fase saiu de specs');
    // o que fica
    assert.equal(readFileSync(join(spec, 'orientacao.md'), 'utf8'), 'oriente\n');
    assert.ok(existsSync(join(p.repo, 'intent', 'x.md')) && existsSync(join(p.repo, 'docs', 'planos', 'x', 'plano.html')));
    // marcas
    assert.deepEqual(JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'plano-hash.json'), 'utf8')), { outra: 'def' });
    assert.equal(Object.keys(JSON.parse(readFileSync(join(p.repo, '.agy-sdlc', 'preparados.json'), 'utf8'))).length, 1, 'só a marca de outra demanda resta');
    // evento
    const ev = readFileSync(join(p.repo, '.agy-sdlc', 'eventos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.tipo === 'descartado');
    assert.equal(ev.slug, 'x'); assert.equal(ev.motivo, 'recomeçar do plano');
    // segundo descarte da mesma demanda (já sem pipeline) falha sem estragar o que foi guardado
    assert.equal(p.hub(['descartar', 'x']).ok, false);
    assert.equal(readdirSync(join(p.repo, '.agy-sdlc', 'descartados')).length, 1);
  } finally { rmSync(p.repo, { recursive: true, force: true }); }
});

test('descartar: demanda entregue é recusada e nada muda', () => {
  const p = projeto();
  try {
    const { spec, wt } = demanda(p, 'y', { entregue: true });
    const r = p.hub(['descartar', 'y']);
    assert.equal(r.ok, false);
    assert.match(r.erro, /já foi entregue/);
    assert.ok(existsSync(join(spec, 'pipeline.json')) && existsSync(join(wt, 'y', 'integracao')));
    assert.match(p.g('branch', '--list', 'feat/y'), /feat\/y/);
  } finally { rmSync(p.repo, { recursive: true, force: true }); }
});

test('descartar: é do dono (recusa dentro da sessão do orquestrador e o hook nega o comando)', () => {
  const p = projeto();
  try {
    const { spec } = demanda(p, 'z');
    const r = p.hub(['descartar', 'z'], { AGY_SDLC_ORQ: '1' });
    assert.equal(r.ok, false);
    assert.match(r.erro, /é do dono/);
    assert.ok(existsSync(join(spec, 'pipeline.json')), 'nada foi tocado');
    assert.match(comandoDoDono('node plugin/hub/agy-hub.mjs descartar z') || '', /descartar/);
    assert.match(comandoDoDono('agy-hub descartar z --motivo "x"') || '', /do dono/);
    assert.equal(comandoDoDono('agy-hub limpar z'), null);
  } finally { rmSync(p.repo, { recursive: true, force: true }); }
});
