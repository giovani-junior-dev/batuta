// Projeto adotado com uma demanda e o agente falso, para testes de ponta a ponta do hub (só o agy/OpenCode falsos).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson, lerJsonl } from '../plugin/hub/lib/util.mjs';
import { lerEstadoFake } from './estado-fake.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const HUB = join(AQUI, '..', 'plugin', 'hub', 'agy-hub.mjs');
const FAKE = join(AQUI, 'fake-agy.mjs');
export const git = (dir, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { windowsHide: true, cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** spec: texto da SPEC; slug: nome da demanda; iniciar: false não roda o init. */
export function projetoHub({ cenario = {}, time = {}, adw = 'hotfix', slug = 'todo', spec = '# SPEC\n', intent = null, iniciar = true } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'agy-rod-'));
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, '.gitignore'), '.agy-sdlc/\nspecs/*/runs/\nspecs/*/.lock\nspecs/*/revisao.json\nspecs/*/sessoes.json\nspecs/*/sugestoes.json\ncenario.json\nfake-estado.json.d/\nrubrica.md\n');
  git(repo, 'add', '.gitignore'); git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'branch', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'dev', execucao: 'acp', verify: { cmd: '' }, watchdog: { relancamentos: 0 }, max_repeticoes_infra: 2, ...time }));
  writeFileSync(join(repo, 'cenario.json'), JSON.stringify(cenario));
  writeFileSync(join(repo, 'rubrica.md'), '# ok\n');
  const env = { ...process.env, AGY_SDLC_AGY_BIN: `${process.execPath}|${FAKE}`, AGY_SDLC_OPENCODE_BIN: join(tmpdir(), 'nao-existe', 'opencode'), AGY_SDLC_OC_SERVIDOR: '0', AGY_SDLC_ESPERA_API: '0', FAKE_AGY_CENARIO: join(repo, 'cenario.json'), FAKE_AGY_ESTADO: join(repo, 'fake-estado.json'), AGY_SDLC_ESTUDIO_AUTO: '0', AGY_SDLC_ESTUDIO_REGISTRAR: '0' };
  const hub = (...a) => {
    let s;
    try { s = execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 170000 }); } catch (e) { s = String(e.stdout); }
    return JSON.parse(s.trim().split('\n').pop());
  };
  const demanda = (nome, { texto = spec, intentTexto = null } = {}) => {
    mkdirSync(join(repo, 'specs', nome, 'tarefas'), { recursive: true });
    writeFileSync(join(repo, 'specs', nome, 'SPEC.md'), texto);
    for (const n of [1, 2]) writeFileSync(join(repo, 'specs', nome, 'tarefas', `dev-${n}.md`), `# dev-${n}\n`);
    if (intentTexto) { mkdirSync(join(repo, 'intent'), { recursive: true }); writeFileSync(join(repo, 'intent', `${nome}.md`), intentTexto); }
  };
  demanda(slug, { intentTexto: intent });
  let integ = null;
  if (iniciar) { const i = hub('init', slug, '--adw', adw); assert.equal(i.ok, true, JSON.stringify(i)); integ = i.integracao; }
  return {
    repo, hub, integ, demanda, env,
    cenario: (c) => writeFileSync(join(repo, 'cenario.json'), JSON.stringify(c)),
    p: (s = slug) => lerJson(join(repo, 'specs', s, 'pipeline.json')),
    gravarP: (p, s = slug) => writeFileSync(join(repo, 'specs', s, 'pipeline.json'), JSON.stringify(p)),
    fake: () => lerEstadoFake(join(repo, 'fake-estado.json')),
    eventos: () => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')),
    run: (...x) => join(repo, 'specs', slug, 'runs', ...x),
  };
}
