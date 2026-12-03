import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const rodar = (hook, entrada, env = {}) => execFileSync(process.execPath, [join(HOOKS, hook)], { windowsHide: true, input: JSON.stringify(entrada), encoding: 'utf8', env: { ...process.env, AGY_SDLC_ESTUDIO_AUTO: '0', ...env } });
const negou = (saida) => /"permissionDecision":"deny"/.test(saida);

function projeto(estado) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-hook-'));
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), '{}');
  mkdirSync(join(dir, 'specs', 'x'), { recursive: true });
  if (estado) writeFileSync(join(dir, 'specs', 'x', 'pipeline.json'), JSON.stringify({ estado }));
  return dir;
}

test('guard: com demanda ativa, só specs/ intent/ .agy-sdlc/ são editáveis', () => {
  const dir = projeto('rodando');
  const tenta = (f) => negou(rodar('guard-orquestrador.mjs', { cwd: dir, tool_input: { file_path: f } }));
  assert.equal(tenta('src/app.js'), true);
  assert.equal(tenta(join(dir, 'index.html')), true);
  assert.equal(tenta('specs/x/SPEC.md'), false);
  assert.equal(tenta('specs/x/aprovacao.md'), false);
  assert.equal(tenta('intent/x.md'), false);
  assert.equal(negou(rodar('guard-orquestrador.mjs', { cwd: dir, tool_name: 'Edit', tool_input: { file_path: '.agy-sdlc/team.json', old_string: '{}', new_string: '{"verify":{"cmd":"npm test"}}' } })), false, 'verify continua do orquestrador');
});

test('guard: sempre barra wt/ dos agy e pipeline.json; sem demanda ativa libera código', () => {
  const dir = projeto('concluido');
  const tenta = (f) => negou(rodar('guard-orquestrador.mjs', { cwd: dir, tool_input: { file_path: f } }));
  assert.equal(tenta('src/app.js'), false);
  assert.equal(tenta('.agy-sdlc/wt/x/dev-1/app.js'), true);
  assert.equal(tenta('specs/x/pipeline.json'), true);
});

test('guard: fora de projeto adotado não interfere', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-hook-livre-'));
  assert.equal(negou(rodar('guard-orquestrador.mjs', { cwd: dir, tool_input: { file_path: 'src/a.js' } })), false);
});

test('regras: sobe o Estúdio do projeto, entrega o link e reaproveita na sessão seguinte', { timeout: 60000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-hook-estudio-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: dir });
  mkdirSync(join(dir, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(dir, '.agy-sdlc', 'team.json'), '{}');
  const hub = join(HOOKS, '..', 'hub', 'agy-hub.mjs');
  // Só projeto confirmado nesta máquina sobe sozinho (ver o teste de projeto clonado abaixo).
  execFileSync(process.execPath, [hub, 'confiar'], { windowsHide: true, cwd: dir });
  try {
    const c1 = JSON.parse(rodar('regras.mjs', { cwd: dir }, { AGY_SDLC_ESTUDIO_AUTO: '1' })).hookSpecificOutput.additionalContext;
    const url = (c1.match(/Estúdio do time no ar: (\S+)/) || [])[1];
    assert.ok(url && /^http:\/\/127\.0\.0\.1:\d+\/\?t=[0-9a-f]{48}$/.test(url), c1.slice(-400));
    const c2 = JSON.parse(rodar('regras.mjs', { cwd: dir }, { AGY_SDLC_ESTUDIO_AUTO: '1' })).hookSpecificOutput.additionalContext;
    assert.ok(c2.includes(url), 'segunda sessão reaproveita o mesmo Estúdio');
    const dentro = JSON.parse(rodar('regras.mjs', { cwd: dir }, { AGY_SDLC_ESTUDIO_AUTO: '1', AGY_SDLC_DENTRO_ESTUDIO: '1' })).hookSpecificOutput.additionalContext;
    assert.ok(!dentro.includes(url) && /já está rodando dentro do Estúdio/.test(dentro));
  } finally {
    execFileSync(process.execPath, [hub, 'estudio', '--parar'], { windowsHide: true, cwd: dir });
  }
});

test('regras: injeta contexto só em projeto adotado', () => {
  const s = rodar('regras.mjs', { cwd: projeto(null) });
  assert.match(JSON.parse(s).hookSpecificOutput.additionalContext, /agy-sdlc/);
  assert.equal(rodar('regras.mjs', { cwd: mkdtempSync(join(tmpdir(), 'agy-livre-')) }), '');
});
