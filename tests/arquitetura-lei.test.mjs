// Etapa 5 / T5: arquitetura como lei. O hub confere as dependências entre módulos do diff contra docs/arquitetura/arquitetura.json.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  atribuirDonos, checarArquivos, checarDiff, conferirPlano, contextoDoArquiteto, eventoLeiPulada, extrairImports, lerArquitetura, linguagemCoberta, linhasDoDiff, moduloDe, permitida, resolverImport,
} from '../plugin/hub/lib/arquitetura-lei.mjs';
import { validarArquitetura } from '../plugin/hub/lib/arquitetura-schema.mjs';
import { decidir } from '../plugin/hub/lib/policy.mjs';
import { SEMPRE_PROTEGIDOS, protegidosTocados } from '../plugin/hub/lib/freios.mjs';
import { lerPlano } from '../plugin/hub/lib/plano.mjs';
import { promptConferirPlano, promptLente } from '../plugin/hub/lib/prompts.mjs';
import { ESTAGIOS } from '../plugin/hub/lib/stages.mjs';

const ARQ = {
  schema: 1, projeto: 'x', linguagem: 'js',
  modulos: [
    { id: 'entrada', caminhos: ['bin.mjs'] },
    { id: 'ui', caminhos: ['src/ui/**'] },
    { id: 'lib', caminhos: ['src/lib/**'] },
  ],
  permite: [{ de: 'entrada', para: ['lib', 'ui'] }, { de: 'ui', para: ['lib'] }, { de: 'lib', para: [] }],
  ignorar: ['**/*.test.*'],
};
const JSON_ARQ = (o = ARQ) => `${JSON.stringify(o, null, 2)}\n`;

// ---------------------------------------------------------------- puras
test('extrairImports: import, export from, import() e require() com linha; comentário e texto não contam', () => {
  const src = [
    "import a from './a.js';", // 1
    "import { b,", // 2
    "  c } from '../b.js';", // 3 (a linha do from)
    "export * from './c.js';", // 4
    "const d = await import('./d.js');", // 5
    "const e = require('./e.cjs');", // 6
    "// import x from './comentado.js'", // 7
    '/* import y from "./bloco.js"',
    "   import z from './bloco2.js' */", // 9
    "const t = \"import q from './string.js'\";", // 10
    "import 'node:fs'; import './efeito.js';", // 11
    'const f = await import(`./dinamico-${x}.js`);', // 12 (template: fora)
  ].join('\n');
  const r = extrairImports(src);
  assert.deepEqual(r.map((x) => [x.spec, x.linha]), [['./a.js', 1], ['../b.js', 3], ['./c.js', 4], ['./d.js', 5], ['./e.cjs', 6], ['node:fs', 11], ['./efeito.js', 11]]);
});

test('resolverImport: só relativo; pacote e node: ficam fora; .js vale .ts; index; fora do repo', () => {
  const existe = (c) => ['src/lib/a.ts', 'src/lib/util/index.js'].includes(c);
  assert.equal(resolverImport('src/ui/x.js', 'react'), null);
  assert.equal(resolverImport('src/ui/x.js', 'node:fs'), null);
  assert.equal(resolverImport('src/ui/x.js', '@scope/pkg'), null);
  assert.equal(resolverImport('src/ui/x.js', '../../../fora.js'), null);
  assert.equal(resolverImport('src/ui/x.js', '../lib/a.js', existe), 'src/lib/a.ts');
  assert.equal(resolverImport('src/ui/x.js', '../lib/util', existe), 'src/lib/util/index.js');
  assert.equal(resolverImport('src/ui/x.js', '../lib/nao-existe.js', existe), 'src/lib/nao-existe.js');
  assert.equal(resolverImport('bin.mjs', './src/lib/a', existe), 'src/lib/a.ts');
});

test('módulos: o primeiro vale, ignorar tira o arquivo, mesmo módulo sempre, default-deny', () => {
  const arq = { ...ARQ, modulos: [{ id: 'a', caminhos: ['src/**'] }, { id: 'b', caminhos: ['src/x/**'] }, ...ARQ.modulos] };
  assert.equal(moduloDe(arq, 'src/x/y.js'), 'a', 'arquivo em dois módulos vale o primeiro');
  assert.equal(moduloDe(ARQ, 'src/lib/y.test.js'), null, 'ignorar');
  assert.equal(moduloDe(ARQ, 'docs/leia.md'), null, 'fora de todo módulo');
  assert.ok(permitida(ARQ, 'lib', 'lib'));
  assert.ok(permitida(ARQ, 'ui', 'lib'));
  assert.ok(!permitida(ARQ, 'lib', 'ui'), 'não listado é proibido');
  assert.ok(!permitida(ARQ, 'ui', 'entrada'));
});

test('lerArquitetura: JSON inválido e schema fora do mínimo viram erro claro', () => {
  assert.equal(lerArquitetura('{').ok, false);
  assert.match(lerArquitetura('[]').erro, /objeto/);
  assert.match(lerArquitetura('{"modulos":[]}').erro, /modulos/);
  assert.match(lerArquitetura('{"modulos":[{"id":"a","caminhos":["x"]},{"id":"a","caminhos":["y"]}]}').erro, /repetido/);
  assert.match(lerArquitetura('{"modulos":[{"id":"a","caminhos":["x"]}],"permite":[{"de":"a","para":["z"]}]}').erro, /não existe/);
  assert.equal(lerArquitetura(JSON_ARQ()).ok, true);
});

test('linhasDoDiff: linhas novas da numeração do arquivo novo', () => {
  const d = '@@ -1,0 +2,2 @@\n+a\n+b\n@@ -10 +12 @@\n-x\n+y\n@@ -20,2 +22,0 @@\n-z\n';
  assert.deepEqual([...linhasDoDiff(d)].sort((a, b) => a - b), [2, 3, 12]);
});

test('checarArquivos: só as linhas pedidas; destino fora de módulo não é julgado', () => {
  const t = "import a from '../ui/a.js';\nimport b from '../../docs/x.js';\nimport c from '../ui/c.js';\n";
  const todos = checarArquivos(ARQ, [{ caminho: 'src/lib/z.js', texto: t }]);
  assert.deepEqual(todos.map((v) => [v.linha, v.de, v.para]), [[1, 'lib', 'ui'], [3, 'lib', 'ui']]);
  const so3 = checarArquivos(ARQ, [{ caminho: 'src/lib/z.js', texto: t, linhas: new Set([3]) }]);
  assert.deepEqual(so3.map((v) => v.linha), [3]);
});

// ---------------------------------------------------------------- repositório temporário
function repoTemp() {
  const dir = mkdtempSync(join(tmpdir(), 'arq-lei-'));
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const grava = (rel, txt) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), txt); };
  g('init', '-q', '-b', 'main');
  return { dir, g, grava, limpa: () => rmSync(dir, { recursive: true, force: true }) };
}
const base = (r, arqTexto = JSON_ARQ()) => {
  if (arqTexto !== null) r.grava('docs/arquitetura/arquitetura.json', arqTexto);
  r.grava('src/lib/util.js', 'export const u = 1;\n');
  r.grava('src/ui/tela.js', "import { u } from '../lib/util.js';\nexport const t = u;\n");
  r.grava('bin.mjs', "import { t } from './src/ui/tela.js';\nconsole.log(t);\n");
  r.g('add', '-A'); r.g('commit', '-q', '-m', 'base');
  r.g('checkout', '-q', '-b', 'feat/x');
};
const commit = (r, msg) => { r.g('add', '-A'); r.g('commit', '-q', '-m', msg); };

test('diff com dependência proibida reprova com o gap exato (arquivo:linha, origem, destino)', () => {
  const r = repoTemp();
  try {
    base(r);
    // lib importa ui: proibido. A linha 2 é a do import novo; a linha 1 já existia e é permitida (mesmo módulo).
    r.grava('src/lib/util.js', "import { z } from './z.js';\nimport { t } from '../ui/tela.js';\nexport const u = 1;\nexport { t, z };\n");
    r.grava('src/lib/z.js', 'export const z = 2;\n');
    commit(r, 'dev');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'violacoes');
    assert.equal(lei.violacoes.length, 1);
    assert.deepEqual({ ...lei.violacoes[0] }, { arquivo: 'src/lib/util.js', linha: 2, de: 'lib', para: 'ui', destino: 'src/ui/tela.js', spec: '../ui/tela.js' });
    const [gap] = lei.gaps;
    assert.equal(gap.evidencia, 'src/lib/util.js:2');
    assert.match(gap.descricao, /src\/lib\/util\.js:2/);
    assert.match(gap.descricao, /módulo "lib"/);
    assert.match(gap.descricao, /módulo "ui"/);
    // dono pelo arquivo que o dev commitou
    assert.equal(atribuirDonos(lei.gaps, [{ dev: 'dev-1', arquivos: ['src/lib/util.js'] }, { dev: 'dev-2', arquivos: ['src/ui/a.js'] }])[0].dono, 'dev-1');
    assert.equal(atribuirDonos(lei.gaps, [])[0].dono, '*');
  } finally { r.limpa(); }
});

test('o mesmo diff com ADR aprovada e JSON atualizado passa', () => {
  const r = repoTemp();
  try {
    base(r);
    r.grava('src/lib/util.js', "import { t } from '../ui/tela.js';\nexport const u = t;\n");
    // o arquiteto, no estágio dele: ADR e JSON novo juntos
    const novo = { ...ARQ, permite: [...ARQ.permite.filter((x) => x.de !== 'lib'), { de: 'lib', para: ['ui'] }] };
    r.grava('docs/arquitetura/arquitetura.json', JSON_ARQ(novo));
    r.grava('docs/adr/0002-lib-usa-ui.md', '# 0002 lib passa a usar ui\n\nContexto, decisão, consequência.\n');
    commit(r, 'dev + arquiteto');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'ok', JSON.stringify(lei.gaps));
    assert.deepEqual(lei.gaps, []);
  } finally { r.limpa(); }
});

test('JSON alterado sem ADR no diff vira gap, mesmo que libere a dependência', () => {
  const r = repoTemp();
  try {
    base(r);
    r.grava('src/lib/util.js', "import { t } from '../ui/tela.js';\nexport const u = t;\n");
    r.grava('docs/arquitetura/arquitetura.json', JSON_ARQ({ ...ARQ, permite: [...ARQ.permite.filter((p) => p.de !== 'lib'), { de: 'lib', para: ['ui'] }] }));
    commit(r, 'dev mexeu no json');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'violacoes');
    assert.match(lei.gaps[0].descricao, /sem ADR/);
    assert.equal(lei.gaps[0].evidencia, 'docs/arquitetura/arquitetura.json');
  } finally { r.limpa(); }
});

test('violação que já existia na base não é reportada; só linhas adicionadas ou alteradas', () => {
  const r = repoTemp();
  try {
    r.grava('src/lib/velho.js', "import { t } from '../ui/tela.js';\nexport const v = t;\n");
    base(r);
    r.grava('src/lib/velho.js', "import { t } from '../ui/tela.js';\nexport const v = t;\nexport const w = 1;\n");
    commit(r, 'mexe sem tocar no import');
    assert.equal(checarDiff(r.dir, 'main').estado, 'ok');
  } finally { r.limpa(); }
});

test('sem arquitetura.json a checagem é pulada, sem reprovar', () => {
  const r = repoTemp();
  try {
    base(r, null);
    r.grava('src/lib/util.js', "import { t } from '../ui/tela.js';\nexport const u = t;\n");
    commit(r, 'dev');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'pulado');
    assert.match(lei.motivo, /arquitetura\.json/);
    assert.equal(lei.gaps, undefined);
  } finally { r.limpa(); }
});

test('arquitetura.json inválido vira um gap claro; linguagem fora de JS/TS é pulada', () => {
  const r = repoTemp();
  try {
    base(r, '{ não é json');
    r.grava('src/lib/a.js', 'export const a = 1;\n');
    commit(r, 'dev');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'invalido');
    assert.match(lei.gaps[0].descricao, /arquitetura\.json inválido/);
  } finally { r.limpa(); }
  const r2 = repoTemp();
  try {
    base(r2, JSON_ARQ({ ...ARQ, linguagem: 'python' }));
    r2.grava('src/lib/util.js', "import { t } from '../ui/tela.js';\n");
    commit(r2, 'dev');
    const lei = checarDiff(r2.dir, 'main');
    assert.equal(lei.estado, 'pulado');
    assert.match(lei.motivo, /python/);
  } finally { r2.limpa(); }
});

test('F29: linguagem descritiva é recusada com mensagem clara; código curto e apelidos valem', () => {
  const com = (linguagem) => validarArquitetura({ ...ARQ, linguagem });
  const ruim = com('JavaScript ESM (Node.js >=22); sem build');
  assert.equal(ruim.ok, false);
  assert.match(ruim.erros.join('\n'), /linguagem "JavaScript ESM \(Node\.js >=22\); sem build" não é um código de linguagem: use só um destes valores: js, ts, py, go, rb, java, rust, outra/);
  for (const ok of ['js', 'ts', 'py', 'go', 'rb', 'java', 'rust', 'outra', 'JS', 'javascript', 'TypeScript']) assert.equal(com(ok).ok, true, ok);
  assert.equal(validarArquitetura({ ...ARQ, linguagem: undefined }).ok, true, 'ausente continua valendo');
  assert.equal(com('').ok, false);
});

test('F29: javascript e typescript são apelidos cobertos pela lei; checagem pulada por linguagem gera evento visível', () => {
  for (const l of ['javascript', 'TypeScript', 'js', 'ts']) assert.equal(linguagemCoberta({ linguagem: l }), true, l);
  assert.equal(linguagemCoberta({ linguagem: 'py' }), false);
  const r = repoTemp();
  try {
    base(r, JSON_ARQ({ ...ARQ, linguagem: 'py' }));
    r.grava('src/lib/util.js', 'export const a = 1;\n');
    commit(r, 'dev');
    const lei = checarDiff(r.dir, 'main');
    assert.equal(lei.estado, 'pulado'); assert.equal(lei.porLinguagem, true);
    const ev = eventoLeiPulada(lei, { slug: 'x', run: 'r1' });
    assert.equal(ev.tipo, 'arquitetura_pulada'); assert.equal(ev.nivel, 'aviso'); assert.equal(ev.linguagem, 'py');
    assert.match(ev.motivo, /PULADA/);
  } finally { r.limpa(); }
  assert.equal(eventoLeiPulada({ estado: 'pulado', motivo: 'sem arquitetura.json' }, { slug: 'x' }), null, 'sem arquitetura.json não é por linguagem');
  assert.equal(eventoLeiPulada({ estado: 'ok' }, { slug: 'x' }), null);
});

test('contextoDoArquiteto: JSON e ADRs; a lente de arquitetura é do arquiteto e recebe os dois', () => {
  const r = repoTemp();
  try {
    base(r);
    r.grava('docs/adr/0001-x.md', '# 0001 Módulos\n\ncorpo\n');
    commit(r, 'adr');
    const ctx = contextoDoArquiteto(r.dir);
    assert.match(ctx.json, /"modulos"/);
    assert.deepEqual(ctx.adrs.map((a) => [a.caminho, a.titulo]), [['docs/adr/0001-x.md', '0001 Módulos']]);
    const p = promptLente('arquitetura', { slug: 's', wt: r.dir, spec: 'SPEC.md', base: 'main', tarefas: [{ n: 1, resumo: 'r' }], licoes: [], resultado: 'x', lei: ctx, arquitetura: 'Camadas' });
    assert.match(p, /<arquitetura-json>/);
    assert.match(p, /docs\/adr\/0001-x\.md/);
    assert.match(p, /"papel": "arquiteto"/);
    assert.match(p, /padrão obrigatório/);
    const outra = promptLente('testes', { slug: 's', wt: r.dir, spec: 'SPEC.md', base: 'main', tarefas: [{ n: 1, resumo: 'r' }], licoes: [], resultado: 'x', lei: ctx });
    assert.doesNotMatch(outra, /arquitetura-json/);
    assert.match(outra, /"papel": "reviewer"/);
  } finally { r.limpa(); }
});

// ---------------------------------------------------------------- política
const opts = [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }];
const CWD = 'C:/proj/wt/x/integracao';
const ctxDe = (papel) => ({ papel, cwd: CWD, leitura: ['C:/proj'], escrita: [CWD, 'C:/proj/runs/x'], mcp: [], rede: [] });
const edita = (papel, rel) => decidir({ toolCall: { name: 'write_file', kind: 'edit', locations: [{ path: `${CWD}/${rel}` }] }, options: opts }, ctxDe(papel));
const shell = (papel, cmd) => decidir({ toolCall: { name: 'run_command', kind: 'execute', rawInput: { command: cmd } }, options: opts }, ctxDe(papel));

test('o dev nunca altera o JSON nem as ADRs: a política nega; o arquiteto escreve', () => {
  for (const rel of ['docs/arquitetura/arquitetura.json', 'docs/arquitetura/desenho.html', 'docs/adr/0003-x.md']) {
    const d = edita('dev', rel);
    assert.equal(d.decisao, 'negar', rel);
    assert.equal(d.regra, 'limite-do-papel', rel);
  }
  assert.equal(edita('arquiteto', 'docs/arquitetura/arquitetura.json').decisao, 'permitir');
  assert.equal(edita('arquiteto', 'docs/adr/0003-x.md').decisao, 'permitir');
  assert.equal(edita('dev', 'src/lib/a.js').decisao, 'permitir');
});

test('rede de segurança da política: papel sem limite na persona também não escreve em docs/arquitetura, nem pelo shell', () => {
  const d = edita('papel-sem-persona', 'docs/arquitetura/arquitetura.json');
  assert.equal(d.decisao, 'negar');
  assert.equal(d.regra, 'arquitetura-protegida');
  assert.equal(edita('papel-sem-persona', 'src/a.js').decisao, 'permitir');
  assert.equal(shell('dev', 'echo {} > docs/arquitetura/arquitetura.json').decisao, 'negar');
  assert.equal(shell('dev', 'sed -i s/a/b/ docs/arquitetura/arquitetura.json').decisao, 'negar');
  assert.equal(shell('dev', 'cat docs/arquitetura/arquitetura.json').decisao, 'permitir', 'leitura segue livre');
});

test('docs/arquitetura/** entra nos sempre protegidos: entrega que toca espera o dono', () => {
  assert.ok(SEMPRE_PROTEGIDOS.includes('docs/arquitetura/**'));
  assert.deepEqual(protegidosTocados(['docs/arquitetura/arquitetura.json', 'src/a.js'], SEMPRE_PROTEGIDOS), ['docs/arquitetura/arquitetura.json']);
});

// ---------------------------------------------------------------- plano
const planoHtml = (itens) => `<html><body data-slug="s" data-intent="s"><h1>Plano</h1>
<div class="phase" data-fase="1" data-status="draft"><ul>${itens.map((i) => `<li data-id="${i.id}" data-tipo="${i.tipo || 'tarefa'}" data-dono="${i.dono || ''}" data-arquivos="${(i.arquivos || []).join(' ')}"><code class="status">[]</code> ${i.texto || 'x'}</li>`).join('')}</ul></div></body></html>`;

test('plano: dev não pode listar docs/arquitetura nem ADR; ADR declarada pelo arquiteto passa', () => {
  const ruim = conferirPlano(lerPlano(planoHtml([{ id: 'T1', dono: 'dev-1', arquivos: ['src/a.js', 'docs/arquitetura/arquitetura.json'] }])));
  assert.equal(ruim.ok, false);
  assert.equal(ruim.conflitos[0].item, 'T1');
  assert.match(ruim.conflitos[0].regra, /dev nunca altera/);
  const semAdr = conferirPlano(lerPlano(planoHtml([{ id: 'T1', dono: 'arquiteto', arquivos: ['docs/arquitetura/arquitetura.json'] }])));
  assert.equal(semAdr.ok, false);
  assert.match(semAdr.conflitos[0].regra, /ADR/);
  const bom = conferirPlano(lerPlano(planoHtml([
    { id: 'T1', dono: 'arquiteto', arquivos: ['docs/adr/0004-x.md', 'docs/arquitetura/arquitetura.json'] },
    { id: 'T2', dono: 'dev-1', arquivos: ['src/a.js'] },
  ])));
  assert.deepEqual({ ok: bom.ok, declaraAdr: bom.declaraAdr }, { ok: true, declaraAdr: true });
  assert.equal(conferirPlano(lerPlano(planoHtml([{ id: 'T1', dono: 'dev-1', arquivos: ['src/a.js'] }]))).declaraAdr, false);
});

test('o arquiteto confere o plano: o pedido leva o plano, a lei, as ADRs e o que o hub já achou', () => {
  const p = promptConferirPlano({ wt: 'C:/p', slug: 's', plano: 'docs/planos/s/plano.html', lei: { json: '{"modulos":[]}', adrs: [{ caminho: 'docs/adr/1.md', titulo: 'T' }] }, previo: [{ item: 'T1', regra: 'R', descricao: 'D' }] });
  assert.match(p, /docs\/planos\/s\/plano\.html/);
  assert.match(p, /T1: D \(regra: R\)/);
  assert.match(p, /<arquitetura-json>/);
  assert.match(p, /"papel": "arquiteto"/);
  assert.match(p, /um gap por regra descumprida/);
  // F13: o arquiteto também confere que cada story, na ordem, nasce vermelha sobre as anteriores
  assert.match(p, /ordem das stories/);
  assert.match(p, /"regra": "story-sem-vermelho"/);
  assert.match(p, /FALHA com o código das stories anteriores/);
});

test('estágio do arquiteto está registrado no hub', () => {
  assert.equal(typeof ESTAGIOS.arquitetura, 'function');
});
