// Achados do dono: D-29 (reprovado com gaps vale fail), D-30 (regra do dev nos textos), D-31 (tmp do tester na
// política), D-32 (dev só escreve nos arquivos da tarefa dele).
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git, projetoHub } from './projeto-hub.mjs';

test('D-29: reviewer com veredito reprovado e gaps vira fail com a checklist, mesmo com status bloqueado', { timeout: 170000 }, () => {
  const gap = { dono: 'dev-1', descricao: 'contador no plural errado', evidencia: 'app.js:10' };
  const t = projetoHub({ cenario: { rodadas_reviewer: [{ status: 'bloqueado', bloqueio: 'não consegui rodar o app', veredito: 'reprovado', itens: [{ id: 'A1', status: 'falha', evidencia: 'app.js:10' }], gaps: [gap] }] } });
  assert.equal(t.hub('stage', 'todo').resultado, 'pass'); // build
  const r = t.hub('stage', 'todo'); // review
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  assert.notEqual(t.p().estado, 'bloqueado');
  assert.match(JSON.stringify(t.p().gaps_pendentes), /contador no plural errado/);
});

test('D-29: bloqueado sem gaps continua sendo agente bloqueado', { timeout: 170000 }, () => {
  const t = projetoHub({ cenario: { rodadas_reviewer: [{ status: 'bloqueado', bloqueio: 'SPEC ambígua', veredito: 'reprovado', gaps: [] }] } });
  t.hub('stage', 'todo');
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'erro', JSON.stringify(r));
  assert.equal(t.p().estado, 'bloqueado');
});

const REGRA_D30 = /rode só os testes da sua tarefa; falha em arquivo de outro dono não é bloqueio: cite no resumo e entregue com status ok/i;

test('D-30: a regra dos testes da tarefa está no promptDev e na persona sdlc-dev', async () => {
  const { promptDev } = await import('../plugin/hub/lib/prompts.mjs');
  const prompt = promptDev({ slug: 's', n: 1, tentativa: 1, wt: '/w', spec: '/s', tarefa: 'faça', gaps: [], resultado: '/r' });
  assert.match(prompt, REGRA_D30);
  assert.doesNotMatch(prompt, /Rode os testes\/verify do projeto/);
  const { readFileSync } = await import('node:fs');
  const persona = readFileSync(new URL('../plugin/agy-plugin/agents/sdlc-dev.md', import.meta.url), 'utf8');
  assert.match(persona, REGRA_D30);
  assert.doesNotMatch(persona, /Rode a suíte completa/);
});

// ---- D-31: comando de shell do tester com escrita só na tmp do run
const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const RUN = 'C:/proj/specs/x/runs/e2e-1/tester';
const ctxTester = { papel: 'tester', cwd: 'C:/proj/.agy-sdlc/wt/x/integracao', leitura: ['C:/proj'], escrita: [RUN, `${RUN}/tmp`], mcp: [], rede: ['127.0.0.1', 'localhost'] };
// Como o OpenCode pede: o texto do comando vem no título e o caminho tocado em locations, sem kind execute.
test('D-31: tester escreve só na tmp do run (redirecionamento, mkdir -p, tee); leitura composta passa', async () => {
  const { decidir } = await import('../plugin/hub/lib/policy.mjs');
  const quem = (cmd, caminho = `${RUN}/tmp`, ctx = ctxTester) => decidir({ toolCall: { kind: 'other', title: cmd, locations: [{ path: caminho }] }, options: opts }, ctx);
  const ok = (cmd, caminho) => { const d = quem(cmd, caminho); assert.equal(d.decisao, 'permitir', `${cmd} => ${d.regra}`); return d; };
  const no = (cmd, caminho, ctx) => { const d = quem(cmd, caminho, ctx); assert.equal(d.decisao, 'negar', `${cmd} => ${d.regra}`); return d; };
  ok(`mkdir -p "${RUN}/tmp" && node tests/rodar.mjs tests/plano.test.mjs > "${RUN}/tmp/plano-test.log" 2>&1; echo "EXIT=$?"`);
  ok(`node tests/rodar.mjs tests/a.test.mjs 2>&1 | tee ${RUN}/tmp/a.log`);
  ok(`echo oi >> ${RUN}/tmp/x.txt`);
  ok(`ls -la "C:/proj/specs/x/runs/build-4/integracao" && cat "C:/proj/specs/x/runs/build-4/integracao/verify.log" 2>/dev/null | head -50`, 'C:/proj/specs/x/runs/build-4/integracao');
  ok('echo "=== a ==="; cat C:/proj/specs/x/runs/build-4/integracao/verify.log; tail -30 C:/proj/specs/x/runs/build-4/dev-1/verify.log', 'C:/proj/specs/x/runs/build-4/integracao');
  // fora da tmp, fora da área de escrita, ou sem como provar: nega
  no(`echo x > C:/Users/fulano/saida.txt`, 'C:/Users/fulano');
  no(`node a.js > "${RUN}/../outro/x.log"`, `${RUN}/../outro`);
  no(`mkdir -p "${RUN}/tmp" && node a.js > relativo.log`, `${RUN}/tmp`);
  no(`mkdir -p C:/proj/src/novo`, 'C:/proj/src');
  no(`cat a | tee C:/proj/src/a.txt`, 'C:/proj/src');
  no(`cp a.txt "${RUN}/tmp/a.txt"`, `${RUN}/tmp`);
  no(`echo x > "${RUN}/tmp/$(whoami).txt"`, `${RUN}/tmp`);
  no(`git push origin main`, `${RUN}/tmp`);
  no(`curl http://exemplo.com > "${RUN}/tmp/x"`, `${RUN}/tmp`);
  no(`cat C:/Users/fulano/.ssh/id_rsa`, 'C:/Users/fulano/.ssh');
  // G3: escritas que a lista de permissão não conhece
  for (const c of ['echo x &> C:/proj/src/a', 'echo x >& C:/proj/src/a', 'echo x >| C:/proj/src/a', 'dd if=a of=C:/proj/src/a', 'copy a C:/proj/src/a', 'xcopy a C:/proj/src /s', 'move a C:/proj/src/a', 'ren a b', 'truncate -s 0 C:/proj/src/a', 'install a C:/proj/src/a', 'rsync -a a C:/proj/src/', 'echo x | Tee-Object C:/proj/src/a', `mkdir --parents=C:/proj/src/novo`, 'mkdir -m 777 C:/proj/src/n', `node -e "require('fs').writeFileSync('C:/proj/src/a','x')"`, 'sed -i s/a/b/ C:/proj/src/a', 'find C:/proj -delete', 'echo $HOME > C:/proj/src/a', 'echo x > %TEMP%/a', '(echo x > C:/proj/src/a)']) no(c, `${RUN}/tmp`);
  ok(`echo x > "${RUN}/tmp/a.txt" 2>&1 && echo fim >> ${RUN}/tmp/a.txt`);
  ok(`mkdir ${RUN}/tmp/sub; ls ${RUN}/tmp`);
  // G4: ferramenta que não é shell, mesmo com caminho na área de leitura
  for (const c of ['apply_patch', 'Write C:/proj/src/a.mjs', 'Edit C:/proj/src/a.mjs', 'write_file']) no(c, 'C:/proj/src');
  // só o tester: o reviewer segue sem escrever por shell
  no(`echo oi > ${RUN}/tmp/x.txt`, `${RUN}/tmp`, { ...ctxTester, papel: 'reviewer' });
});

// ---- D-32: o dev só commita arquivo da lista da tarefa dele
test('D-32: permitidosDaTarefa lê "Arquivos seus", ignora o aviso entre parênteses e aceita pasta e glob', async () => {
  const { permitidosDaTarefa } = await import('../plugin/hub/lib/stages.mjs');
  const ok = permitidosDaTarefa('# dev-1\nArquivos seus (só estes): src/a.mjs, `src/b.mjs` (novo), tests/pasta/, docs/**, public/*.css\nResto');
  for (const f of ['src/a.mjs', 'src/b.mjs', 'tests/pasta/x/y.mjs', 'docs/a/b.md', 'public/app.css']) assert.equal(ok(f), true, f);
  for (const f of ['src/c.mjs', 'tests/outra.mjs', 'public/a/app.css', 'src/a.mjs.bak']) assert.equal(ok(f), false, f);
  assert.equal(permitidosDaTarefa('# dev-1\nsem a lista'), null, 'sem lista, sem restrição');
  assert.equal(permitidosDaTarefa('Arquivos seus (só estes): '), null);
});

test('D-32: commitar deixa de fora o que o filtro recusa e devolve em alheios', async () => {
  const { commitar } = await import('../plugin/hub/lib/git.mjs');
  const r = mkdtempSync(join(tmpdir(), 'agy-alheio-'));
  git(r, 'init', '-q', '-b', 'main');
  writeFileSync(join(r, 'seu.txt'), 'a'); writeFileSync(join(r, 'alheio.txt'), 'b');
  const cm = commitar(r, 'feat: x', { permitidos: (f) => f === 'seu.txt' });
  assert.deepEqual(cm.arquivos, ['seu.txt']);
  assert.deepEqual(cm.alheios, ['alheio.txt']);
  assert.equal(git(r, 'show', '--name-only', '--pretty=', 'HEAD'), 'seu.txt');
  const nada = commitar(r, 'feat: y', { permitidos: () => false });
  assert.deepEqual([nada.hash, nada.alheios], [null, ['alheio.txt']]);
});

test('D-32 pelo hub: arquivo fora da lista da tarefa não entra no commit e volta como gap', { timeout: 170000 }, () => {
  const t = projetoHub({ iniciar: false });
  writeFileSync(join(t.repo, 'specs', 'todo', 'tarefas', 'dev-1.md'), '# dev-1\nArquivos seus (só estes): arquivo-dev-1.txt\n');
  writeFileSync(join(t.repo, 'specs', 'todo', 'tarefas', 'dev-2.md'), '# dev-2\nArquivos seus (só estes): outro.txt\n');
  assert.equal(t.hub('init', 'todo', '--adw', 'hotfix').ok, true);
  const r = t.hub('stage', 'todo');
  assert.equal(r.resultado, 'fail', JSON.stringify(r));
  const gaps = t.p().gaps_pendentes;
  assert.ok(gaps.some((g) => g.dono === 'dev-2' && /arquivo de outro dono: peça ao orquestrador/.test(g.descricao) && /arquivo-dev-2\.txt/.test(g.descricao)), JSON.stringify(gaps));
  assert.ok(!gaps.some((g) => g.dono === 'dev-1'));
  assert.equal(git(t.repo, 'ls-tree', '-r', '--name-only', t.p().branch).includes('arquivo-dev-2.txt'), false);
});

test('G1: commitar com permitidos não leva o que o dev já pôs no índice, nem o git mv de arquivo alheio', async () => {
  const { commitar } = await import('../plugin/hub/lib/git.mjs');
  const r = mkdtempSync(join(tmpdir(), 'agy-alheio-idx-'));
  git(r, 'init', '-q', '-b', 'main');
  writeFileSync(join(r, 'velho.txt'), 'v'); git(r, 'add', 'velho.txt'); git(r, 'commit', '-q', '-m', 'init');
  writeFileSync(join(r, 'seu.txt'), 'a'); writeFileSync(join(r, 'alheio.txt'), 'b');
  git(r, 'add', 'alheio.txt', 'seu.txt'); // o dev deixou os dois no índice
  git(r, 'mv', 'velho.txt', 'renomeado.txt'); // e renomeou arquivo de outro dono
  const cm = commitar(r, 'feat: x', { permitidos: (f) => f === 'seu.txt' });
  assert.deepEqual(cm.arquivos, ['seu.txt']);
  assert.equal(git(r, 'show', '--name-only', '--pretty=', 'HEAD'), 'seu.txt');
  assert.ok(cm.alheios.includes('alheio.txt') && cm.alheios.includes('renomeado.txt') && cm.alheios.includes('velho.txt'), JSON.stringify(cm.alheios));
  assert.equal(git(r, 'ls-tree', '--name-only', 'HEAD').split('\n').includes('velho.txt'), true, 'o nome antigo continua no commit');
});

test('G2: permitidosDaTarefa tira o parêntese antes de dividir (D-28) e lê as tarefas reais', async () => {
  const { permitidosDaTarefa } = await import('../plugin/hub/lib/stages.mjs');
  const { readFileSync, readdirSync } = await import('node:fs');
  const real = readFileSync(new URL('./fixtures/specs-reais/etapa3-f2b-ambiente/tarefas/dev-2.md', import.meta.url), 'utf8');
  const ok = permitidosDaTarefa(real);
  assert.equal(ok('.gitattributes'), true);
  assert.equal(ok('plugin/estudio/server.mjs'), true);
  assert.equal(ok('tests/retomar-infra.test.mjs'), true);
  assert.equal(ok('plugin/hub/lib/stages.mjs'), false);
  assert.equal(permitidosDaTarefa('Arquivos seus (só estes): a.mjs (só a linha de f(x), g), b.mjs')('b.mjs'), true);
  // Nenhum item de nenhuma tarefa real fica com parêntese solto.
  for (const slug of readdirSync(new URL('./fixtures/specs-reais/', import.meta.url))) {
    let dir; try { dir = readdirSync(new URL(`./fixtures/specs-reais/${slug}/tarefas/`, import.meta.url)); } catch { continue; }
    for (const arq of dir.filter((a) => /^dev-\d+\.md$/.test(a))) {
      const txt = readFileSync(new URL(`./fixtures/specs-reais/${slug}/tarefas/${arq}`, import.meta.url), 'utf8');
      const m = /Arquivos seus[^:\n]*:[ \t]*([^\n]+)/i.exec(txt);
      if (!m) continue;
      const matcher = permitidosDaTarefa(txt);
      for (const item of m[1].replace(/`/g, '').replace(/\s*\([^()]*\)/g, '').split(',').map((x) => x.trim()).filter((x) => /^[\w.][\w./-]*$/.test(x) && !x.includes('*'))) assert.equal(matcher(item), true, `${slug}/${arq}: ${item}`);
    }
  }
});

test('N1: git mv entre arquivos permitidos leva a remoção do nome antigo no mesmo commit', async () => {
  const { commitar } = await import('../plugin/hub/lib/git.mjs');
  const { mkdirSync } = await import('node:fs');
  const r = mkdtempSync(join(tmpdir(), 'agy-n1-'));
  git(r, 'init', '-q', '-b', 'main');
  mkdirSync(join(r, 'src'));
  writeFileSync(join(r, 'seu.txt'), 'a'); writeFileSync(join(r, 'src', 'mine.txt'), 'b');
  git(r, 'add', '.'); git(r, 'commit', '-q', '-m', 'init');
  git(r, 'mv', 'seu.txt', 'renomeado.txt'); git(r, 'mv', 'src/mine.txt', 'src/m2.txt');
  const cm = commitar(r, 'feat: x', { permitidos: () => true });
  assert.deepEqual(git(r, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n').sort(), ['renomeado.txt', 'src/m2.txt']);
  assert.equal(git(r, 'status', '--porcelain'), '');
  assert.deepEqual(cm.alheios, []);
});

test('N2: só a anotação depois de espaço sai; parêntese colado no nome é parte do caminho', async () => {
  const { permitidosDaTarefa } = await import('../plugin/hub/lib/stages.mjs');
  const ok = permitidosDaTarefa('Arquivos seus (só estes): src/app/(auth)/login/page.tsx, src/app/(auth)/layout.tsx (novo), a.mjs (só f(x), g), b.mjs');
  for (const f of ['src/app/(auth)/login/page.tsx', 'src/app/(auth)/layout.tsx', 'a.mjs', 'b.mjs']) assert.equal(ok(f), true, f);
  assert.equal(ok('src/app/login/page.tsx'), false);
});

test('N3: sort, uniq, rg, sed e git que escreve ficam fora da lista do tester', async () => {
  const { decidir } = await import('../plugin/hub/lib/policy.mjs');
  const quem = (cmd, caminho = `${RUN}/tmp`) => decidir({ toolCall: { kind: 'other', title: cmd, locations: [{ path: caminho }] }, options: opts }, ctxTester);
  for (const c of ['sort -o /fora a', 'sort --output=/fora a', 'uniq a /fora', 'git diff --output=/fora', 'git log --output=/fora', 'git log -o /fora', 'git grep -O"sh -c x" a', 'git diff --ext-diff', `sed -n "w /x" a`, 'sed "s/a/b/w /x" a', 'sed -n e a', 'rg --pre cmd x', 'git -c core.pager=x log', 'git branch -D x']) assert.equal(quem(c).decisao, 'negar', c);
  for (const c of ['git status', 'git diff HEAD', 'git log -3', `grep -n x ${RUN}/tmp/a.log`, `head -5 ${RUN}/tmp/a.log`]) assert.equal(quem(c).decisao, 'permitir', c);
});

test('N4: barra invertida fora de aspas é negada; argumentos de leitura passam pela área', async () => {
  const { decidir } = await import('../plugin/hub/lib/policy.mjs');
  const B = String.fromCharCode(92);
  const quem = (cmd, caminho = `${RUN}/tmp`) => decidir({ toolCall: { kind: 'other', title: cmd, locations: [{ path: caminho }] }, options: opts }, ctxTester);
  assert.equal(quem(`echo x > C:${B}proj${B}src${B}a`, 'C:/proj/src').decisao, 'negar');
  assert.equal(quem(`echo x > C:${B}proj${B}specs${B}x${B}runs${B}e2e-1${B}tester${B}tmp${B}a`).decisao, 'negar', 'sem aspas a barra escapa');
  assert.equal(quem(`echo x > "C:${B}proj${B}src${B}a"`, 'C:/proj/src').decisao, 'negar', 'entre aspas e fora da tmp');
  // Dentro de aspas a barra invertida só vira separador no Windows; no Linux o caminho não é o da tmp e a negação é o certo.
  if (process.platform === 'win32') assert.equal(quem(`echo x > "C:${B}proj${B}specs${B}x${B}runs${B}e2e-1${B}tester${B}tmp${B}a"`).decisao, 'permitir', 'entre aspas e dentro da tmp');
  for (const c of ['cat C:/Users/fulano/.ssh/id_rsa', 'cat ../../../../../outro/segredo', 'head -5 /etc/passwd', 'grep -r x C:/Users/fulano']) assert.equal(quem(c, 'C:/proj').decisao, 'negar', c);
  assert.equal(quem('cat C:/proj/specs/x/SPEC.md', 'C:/proj/specs/x').decisao, 'permitir');
});

test('N5: verify_ok do build só com a árvore da integração limpa', { timeout: 170000 }, () => {
  const time = { verify: { cmd: 'node -e 1', isolado: 'node -e 1', timeout_s: 60 } };
  const a = projetoHub({ iniciar: false, time });
  assert.equal(a.hub('init', 'todo', '--adw', 'hotfix').ok, true);
  assert.equal(a.hub('stage', 'todo').resultado, 'pass');
  assert.ok(a.p().verify_ok, 'árvore limpa: grava');
  const b = projetoHub({ iniciar: false, time });
  const i = b.hub('init', 'todo', '--adw', 'hotfix');
  writeFileSync(join(i.integracao, 'solto.txt'), 'x'); // sujeira que o verify veria e o commit não
  assert.equal(b.hub('stage', 'todo').resultado, 'pass');
  assert.equal(b.p().verify_ok, undefined, 'árvore suja: não grava');
});

test('M1 a M3: git só com opção da lista; ~ e cd negados; file fora da lista', async () => {
  const { decidir } = await import('../plugin/hub/lib/policy.mjs');
  const quem = (cmd, caminho = `${RUN}/tmp`) => decidir({ toolCall: { kind: 'other', title: cmd, locations: [{ path: caminho }] }, options: opts }, ctxTester);
  for (const c of ['git diff --outp=../o.txt', 'git diff --ou=../o.txt', 'git diff --output-directory=x', 'git diff --no-index a b', 'git diff --ext-diff', 'git log --out=x', 'git diff --stat --outp=x']) assert.equal(quem(c).decisao, 'negar', c);
  for (const c of ['git diff --stat HEAD', 'git log --oneline -5', 'git diff --name-only HEAD~1', 'git log --pretty=short -n 3', 'git status --short', 'git diff -- plugin/hub/lib/stages.mjs']) assert.equal(quem(c, 'C:/proj').decisao, 'permitir', c);
  for (const c of ['cat ~/.ssh/id_rsa', 'ls ~/', 'find ~', 'cd ~ && cat .ssh/id_rsa', 'cat "~/x"', 'echo x > ~/a', 'cd C:/proj && ls', 'file -C -m x']) assert.equal(quem(c, 'C:/proj').decisao, 'negar', c);
});
