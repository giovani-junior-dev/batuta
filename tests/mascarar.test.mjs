import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mascarar } from '../plugin/hub/lib/mascarar.mjs';

test('mascarar: nenhum segredo sobra', () => {
  const s = 'Zq9' + 'x7Kp2mLw8vRt4';
  for (const t of [
    `sk-${s}`, `ghp_${s}`, `github_pat_${s}`, `curl -H "Authorization: Bearer ${s}"`, `cmd --token ${s}`, `cmd --api-key=${s}`, `cmd --senha "${s}"`,
    `API_KEY=${s} npm test`, `TOKEN_PROD=${s}`, `{"password": "${s}"}`, `senha: ${s}`, `git clone https://user:${s}@github.com/a/b`, `postgres://u:${s}@db:5432/x`,
    `-----BEGIN RSA PRIVATE KEY-----\n${s}\n-----END RSA PRIVATE KEY-----`, `eyJhbGciOiJI.${s}.${s}`, `https://x.y/?t=1&access_token=${s}&z=1`, `AGY_TOKEN='${s}'`,
  ]) assert.ok(!mascarar(t).includes(s), `${t} → ${mascarar(t)}`);
  assert.ok(!mascarar('t=' + 'ab12'.repeat(12)).includes('ab12ab12'), 'hexadecimal longo');
});

test('mascarar: texto comum fica como está', () => {
  for (const t of ['npm test -- tests/a.test.mjs', 'editei src/token-list.js e app.css', 'git commit 6558eac', 'https://github.com/a/b/pull/93', 'o usuário pediu a senha de novo', '', 'desk-lamp e task-force']) assert.equal(mascarar(t), t);
  assert.equal(mascarar(null), ''); assert.equal(mascarar(undefined), '');
});

test('mascarar: o parêntese ou colchete que fecha o texto em volta fica; o que faz parte do segredo não sobra', () => {
  const s = 'Zq9' + 'x7Kp2mLw8vRt4';
  assert.equal(mascarar(`demanda bloqueada (token=${s})`), 'demanda bloqueada (token=***)');
  assert.equal(mascarar(`falhou (cmd --token ${s})`), 'falhou (cmd --token ***)');
  assert.equal(mascarar(`[senha: ${s}]`), '[senha: ***]');
  assert.equal(mascarar(`((API_KEY=${s}))`), '((API_KEY=***))');
  for (const t of [`token=${s}(x)`, `senha=ab(${s})`, `--token a(${s})`, `token=${s})${s}`]) assert.ok(!mascarar(t).includes(s), `${t} → ${mascarar(t)}`);
});

test('mascarar: texto hostil termina rápido', () => {
  for (const p of ['-token', 'token', 'a-', 'a.', '--token ', 'token   ', 'token"', 'eyJ', '-eyJaaaaaaaa', 'a://', 'a://b:c', '-----BEGIN A ', 'sk-', '"', ' ', 'Bearer  ', 'ab12']) {
    const ini = Date.now();
    mascarar(p.repeat(Math.ceil(20000 / p.length)));
    assert.ok(Date.now() - ini < 3000, `${JSON.stringify(p)}: ${Date.now() - ini} ms`);
  }
});
