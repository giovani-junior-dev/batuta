import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ehLimite, envDoPerfil, listarPerfis, semProvedor } from '../plugin/estudio/perfis.mjs';

// Estúdio neste processo: os terminais abrem o agy falso, nunca o real.
process.env.AGY_SDLC_AGY_BIN ||= `${process.execPath}|${join(dirname(fileURLToPath(import.meta.url)), 'fake-agy.mjs')}`;

function kit() {
  const dir = mkdtempSync(join(tmpdir(), 'claude-kit-'));
  writeFileSync(join(dir, 'profiles.json'), JSON.stringify({
    glm: { alias: 'glm', base_url: 'https://api.z.ai/api/anthropic', slots: { default: 'glm-5.3-flash[1m]', opus: 'glm-5.3[1m]', sonnet: 'glm-5.3-flash[1m]', haiku: 'glm-5.3-flash[1m]', subagent: 'glm-5.3-flash[1m]' }, extra_env: { API_TIMEOUT_MS: '3000000' } },
    'opencode-go': { base_url: 'https://opencode.ai/zen/go', auth_header: 'x-api-key', slots: { default: 'qwen3.7-max' } },
    deepseek: { base_url: 'https://api.deepseek.com/anthropic', slots: { default: 'deepseek-flash[1m]' } },
  }));
  writeFileSync(join(dir, 'secrets.env'), "GLM_API_KEY='chave-glm'\nOPENCODE_GO_API_KEY=chave-oc\n");
  process.env.CLAUDE_KIT_HOME = dir;
  return dir;
}

test('perfis: ambiente igual ao dos atalhos do claude-kit, sem vazar provedor herdado', () => {
  kit();
  const lista = listarPerfis();
  assert.deepEqual(lista.map((p) => [p.id, p.rotulo, p.temChave]), [['glm', 'GLM', true], ['opencode-go', 'OpenCode Go', true], ['deepseek', 'DeepSeek', false]]);
  assert.ok(!JSON.stringify(lista).includes('chave-'), 'lista sem segredos');
  const e = envDoPerfil('glm');
  assert.equal(e.ANTHROPIC_BASE_URL, 'https://api.z.ai/api/anthropic');
  assert.equal(e.ANTHROPIC_AUTH_TOKEN, 'chave-glm');
  assert.equal(e.ANTHROPIC_MODEL, 'glm-5.3-flash[1m]');
  assert.equal(e.ANTHROPIC_DEFAULT_OPUS_MODEL, 'glm-5.3[1m]');
  assert.equal(e.CLAUDE_CODE_SUBAGENT_MODEL, 'glm-5.3-flash[1m]');
  assert.equal(e.API_TIMEOUT_MS, '3000000');
  assert.equal(envDoPerfil('opencode-go').ANTHROPIC_CUSTOM_HEADERS, 'x-api-key: chave-oc');
  assert.throws(() => envDoPerfil('deepseek'), /DEEPSEEK_API_KEY/);
  assert.throws(() => envDoPerfil('nao-existe'), /não existe/);
  assert.deepEqual(envDoPerfil(null), {}, 'Claude original: nenhuma variável');
  const limpo = semProvedor({ PATH: 'x', ANTHROPIC_BASE_URL: 'y', ANTHROPIC_API_KEY: 'z', CLAUDE_CODE_SUBAGENT_MODEL: 'w', API_TIMEOUT_MS: '1' });
  assert.deepEqual(limpo, { PATH: 'x' });
});

test('perfis: mensagem de cota do Claude Code é reconhecida; texto comum não', () => {
  assert.ok(ehLimite("You've hit your limit · resets 3pm (America/Sao_Paulo)"));
  assert.ok(ehLimite('Claude usage limit reached. Your limit will reset at 5pm.'));
  assert.ok(ehLimite('5-hour limit reached ∙ resets 11pm'));
  assert.ok(!ehLimite('Implementei o limite de 5 tentativas no rate limiter.'));
});

test('perfis: rotas do Estúdio listam perfis sem chave e gravam a reserva do orquestrador', { timeout: 60000 }, async () => {
  kit();
  const repo = mkdtempSync(join(tmpdir(), 'agy-perfis-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { windowsHide: true, cwd: repo });
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify({ pr_base: 'main', verify: { cmd: '' } }));
  const { iniciarEstudio, portaLivre } = await import('../plugin/estudio/server.mjs');
  const porta = await portaLivre(48300 + Math.floor(Math.random() * 400), 200);
  const e = await iniciarEstudio(repo, porta);
  const base = `http://127.0.0.1:${porta}`;
  const H = { 'x-estudio-token': e.token, 'content-type': 'application/json' };
  try {
    assert.equal((await fetch(`${base}/api/orq/perfis`)).status, 403, 'sem token recusado');
    const r = await fetch(`${base}/api/orq/perfis`, { headers: H });
    const txt = await r.text();
    assert.ok(!txt.includes('chave-'), 'nenhuma chave vai ao navegador');
    const j = JSON.parse(txt);
    assert.equal(j.atual, null);
    assert.equal(j.perfis.length, 3);
    assert.equal((await fetch(`${base}/api/orq/reserva`, { method: 'POST', headers: H, body: JSON.stringify({ perfil: 'xyz' }) })).status, 400);
    await fetch(`${base}/api/orq/reserva`, { method: 'POST', headers: H, body: JSON.stringify({ perfil: 'glm' }) });
    assert.equal(JSON.parse(readFileSync(join(repo, '.agy-sdlc', 'orquestrador.json'), 'utf8')).reserva, 'glm');
    assert.equal((await (await fetch(`${base}/api/orq/perfis`, { headers: H })).json()).reserva, 'glm');
  } finally { e.fechar(); }
});

test('perfis: limite reconhecido na tela como a TUI do Claude desenha (sem espaços, com escapes)', () => {
  assert.ok(ehLimite("\u001b[<u\u001b[>5u\u001b[>4;2mYou'vehityourlimit·resets3pm"));
  assert.ok(!ehLimite('Oscomentáriosfalamdelimitedetentativas'));
});
