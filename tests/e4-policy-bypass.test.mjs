// D-36, camada 3: a política dos agentes (policy.mjs) normaliza o comando antes de negar e recusa indireção.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../plugin/hub/lib/policy.mjs';

const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const ctx = { papel: 'dev', leitura: ['C:/proj'], escrita: ['C:/proj/.agy-sdlc/wt/x/dev-1'], mcp: [], rede: ['127.0.0.1'] };
const agente = (c, papel = 'dev') => decidir({ toolCall: { name: 'run_command', kind: 'execute', rawInput: { CommandLine: c } }, options: opts }, { ...ctx, papel }).decisao;

test('política dos agentes: negar por regra não cai por aspas, barra, variável, eval nem base64', () => {
  const negar = [
    'git push', 'git pu""sh', "git pu''sh origin main", 'g""it push', 'git pu\\sh', 'g\\it push', 'gi"t" "push"', 'git -C . pu""sh',
    'G=push; git $G', 'G=git; $G push', 'git ${X:-push}', 'eval "git push"', 'eval git pu""sh', 'echo Z2l0IHB1c2g= | base64 -d | sh',
    'sh -c "git pu""sh"', 'bash -c "r""m -rf x"', 'r""m -rf x', 'r\\m -rf x', "'rm' -rf x", 'R=rm; $R -rf x', 'xargs rm < lista', 'echo x | xargs rm',
    'agy-hub approve x', 'ag""y-hub approve x', 'agy-h\\ub approve x', 'node hub/ag""y-hub.mjs init x', 'H=agy-hub; $H init x', 'git reset --h""ard',
    'gh pr cre""ate', 'cu""rl http://x', 'c\\url http://x', 'Remove-It""em a', 'rm$IFS-rf x', 'git$IFS push', 'env git push', 'g=git; ${g} push',
  ];
  for (const c of negar) assert.equal(agente(c), 'negar', c);
});

test('política dos agentes: comandos legítimos seguem liberados', () => {
  const ok = ['npm test', 'git status', 'git diff --stat', 'git log -n 3', 'ls -la', 'node --test tests/x.test.mjs', 'echo "ok" > out.txt', 'cat package.json', 'node -v', 'echo $?'];
  for (const c of ok) assert.equal(agente(c), 'permitir', c);
});

test('política dos agentes: escrever no worktree por caminho do Windows não vira "plano protegido" pela normalização', () => {
  const r = decidir({ toolCall: { name: 'write_file', kind: 'edit', title: String.raw`Write C:\proj\.agy-sdlc\wt\x\dev-1\a.txt`, locations: [{ path: 'C:/proj/.agy-sdlc/wt/x/dev-1/a.txt' }] }, options: opts }, ctx);
  assert.equal(r.decisao, 'permitir', r.regra);
});
