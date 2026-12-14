// F6: git só-leitura com `cd <worktree da demanda> &&` e range `a...b` não é "plano-protegido".
// Causa: a exceção de `.agy-sdlc/wt/` em MENCIONA_PLANO tratava qualquer `..` depois dela (inclusive `...HEAD`) como travessia.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../plugin/hub/lib/policy.mjs';

const OPCOES = [{ kind: 'allow_once', optionId: 'a' }, { kind: 'reject_once', optionId: 'r' }];
const WT = '/home/agy/projetos/crm-farma/.agy-sdlc/wt/pedido-enviar-confirmar-fixes-6/integracao';
const ctx = (papel) => ({ papel, cwd: '/home/agy/projetos/crm-farma', leitura: ['/home/agy/projetos/crm-farma'], escrita: [WT], mcp: [], rede: [] });
const shell = (cmd, papel) => decidir({ toolCall: { name: 'run_command', kind: 'execute', rawInput: { CommandLine: cmd } }, options: OPCOES }, ctx(papel));
const PAPEIS = ['document', 'reviewer', 'tester', 'dev', 'gerente', 'batedor'];

test('F6: o comando real do document (cd worktree && git diff --stat a...b) passa', () => {
  const real = `cd ${WT} && git diff --stat origin/feat/pedido-enviar-confirmar-cliente...HEAD`;
  for (const papel of PAPEIS) assert.equal(shell(real, papel).decisao, 'permitir', `${papel}: ${shell(real, papel).regra}`);
});

test('F6: git só-leitura com cd, flags, refs e ranges passa', () => {
  const bons = [
    `cd ${WT} && git diff origin/dev...HEAD -- src/a.ts`,
    `cd ${WT} && git diff main..HEAD --name-only`,
    `cd ${WT} && git log --oneline origin/dev..HEAD`,
    `cd ${WT} && git log --oneline -5`,
    `cd ${WT} && git show HEAD~1 --stat`,
    `cd ${WT} && git status --short`,
    `cd ${WT} && git rev-parse HEAD`,
    `cd ${WT} && git ls-files src`,
    `cd ${WT} && git blame -L 1,5 src/a.ts`,
    `cd ${WT} && git branch --show-current`,
    `cd ${WT} && git branch -a`,
    `git -C ${WT} diff --stat a...b`,
  ];
  for (const c of bons) for (const papel of PAPEIS) assert.equal(shell(c, papel).decisao, 'permitir', `${papel}: ${c} -> ${shell(c, papel).regra}`);
});

test('F6: burla depois do git só-leitura segue negada', () => {
  const ruins = [
    `cd ${WT} && git diff a...b && git push origin HEAD`,
    `cd ${WT} && git diff a...b; git reset --hard`,
    `cd ${WT} && git diff a...b | git apply`,
    `cd ${WT} && git diff a...b && rm -rf src`,
    `cd ${WT} && git diff a...b $(git push)`,
    `cd ${WT} && git merge a...b`,
    `cd ${WT} && git rebase origin/dev`,
    `cd ${WT} && git checkout -- src/a.ts`,
    `cd ${WT} && git diff a...b > docs/planos/x/plano.html`,
    `cd ${WT} && git diff a...b > ../../../eventos.jsonl`,
  ];
  for (const c of ruins) for (const papel of ['document', 'reviewer', 'dev']) assert.equal(shell(c, papel).decisao, 'negar', `${papel}: ${c}`);
});

test('F6: o plano e a travessia continuam protegidos mesmo com range a...b', () => {
  const ruins = [
    'git diff a...b > docs/planos/x/plano.html',
    'echo x > .agy-sdlc/wt/x/../../team.json',
    'git diff a...b && echo x > .agy-sdlc/wt/../eventos.jsonl',
    `cd ${WT} && git diff a...b && cd ../../.. && echo x > plano.html`,
  ];
  for (const c of ruins) for (const papel of ['document', 'reviewer', 'dev']) assert.equal(shell(c, papel).decisao, 'negar', `${papel}: ${c}`);
});
