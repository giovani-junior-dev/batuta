// Ticket 07: data-arquivos com vírgula e ponto e vírgula; marca e aviso no review.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gerarDoPlano, hashDoPlano, lerPlano, marcasDoReview } from '../plugin/hub/lib/plano.mjs';
import { pendenciasAteAFase } from '../plugin/hub/lib/fases.mjs';
import { lerJsonl } from '../plugin/hub/lib/util.mjs';

const planoDe = (arquivos, extra = '') => `<!doctype html><html><body data-slug="virgula" data-intent="intent/virgula.md"><h1>Virgula</h1><section id="objetivo">o</section><section id="contrato">c</section><section id="comportamento">b</section><section id="nao-fazer">n</section><div class="phase" data-fase="1" data-status="approved"><ul><li data-id="T1.1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="${arquivos}"><code class="status">[]</code> Tarefa <span class="evid" data-run=""></span></li>${extra}</ul></div></body></html>`;

const tarefaLi = (id, dono, arquivos, texto = 'Tarefa') => `<li data-id="${id}" data-tipo="tarefa" data-dono="${dono}" data-arquivos="${arquivos}"><code class="status">[]</code> ${texto} <span class="evid" data-run=""></span></li>`;
const planoComFases = (fases, slug = 'virgula') => `<!doctype html><html><body data-slug="${slug}" data-intent="intent/${slug}.md"><h1>Virgula</h1><section id="objetivo">o</section><section id="contrato">c</section><section id="comportamento">b</section><section id="nao-fazer">n</section>${fases.map((itens, i) => `<div class="phase" data-fase="${i + 1}" data-status="approved"><ul>${itens.join('')}</ul></div>`).join('')}</body></html>`;
const planoArqEDev = (slug = 'virgula') => planoComFases([
  [tarefaLi('T1.1', 'arquiteto', 'docs/adr/0001-decisao.md, docs/arquitetura/arquitetura.json', 'Criar ADR e arquitetura')],
  [tarefaLi('T1.2', 'dev-1', 'src/http/servidor.js, src/http/pagina.js', 'Implementar')],
], slug);
const ARQ_ADR = { 'docs/adr/0001-decisao.md': '# ADR\n', 'docs/arquitetura/arquitetura.json': '{}\n' };
const DEV_ARQ = { 'src/http/servidor.js': 'export const servidor = 1;\n', 'src/http/pagina.js': 'export const pagina = 1;\n' };

const gitOpts = (cwd) => ({ cwd, stdio: 'ignore', windowsHide: true });
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'ignore', windowsHide: true });
const gitOut = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();

function repoComWorktree(html, slug = 'virgula') {
  const repo = mkdtempSync(join(tmpdir(), 'agy-arq-virgula-'));
  git(repo, 'init', '-q', '-b', 'dev');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  mkdirSync(join(repo, 'docs', 'planos', slug), { recursive: true });
  writeFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), html);
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'initial');
  const base = gitOut(repo, 'rev-parse', 'HEAD');
  const branch = `feat/${slug}`;
  git(repo, 'branch', branch);
  const wt = join(repo, '.agy-sdlc', 'wt', slug, 'integracao');
  mkdirSync(dirname(wt), { recursive: true });
  git(repo, 'worktree', 'add', '-q', wt, branch);
  return { repo, wt, base, slug, branch };
}

function commitArquivos(wt, arquivos, mensagem) {
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(wt, caminho)), { recursive: true });
    writeFileSync(join(wt, caminho), conteudo);
  }
  git(wt, 'add', '--', ...Object.keys(arquivos));
  git(wt, 'commit', '-q', '-m', mensagem);
  return gitOut(wt, 'rev-parse', '--short', 'HEAD');
}

const itensDoPlano = (repo, slug = 'virgula') => lerPlano(readFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), 'utf8')).fases.flatMap((f) => f.itens);
const eventos = (repo) => lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl'));

test('REQ-1: data-arquivos separa por espaço, quebra de linha, vírgula e ponto e vírgula, sem vazio nem repetido', () => {
  const casos = [
    ['a.js, b.js', ['a.js', 'b.js']],
    ['a.js,b.js', ['a.js', 'b.js']],
    ['a.js b.js', ['a.js', 'b.js']],
    ['a.js;b.js', ['a.js', 'b.js']],
    ['a.js;\nb.js,\tc.js\n\nd.js', ['a.js', 'b.js', 'c.js', 'd.js']],
    [' a.js , a.js ;; b.js , b.js ', ['a.js', 'b.js']],
  ];
  for (const [arquivos, esperado] of casos) {
    const p = lerPlano(planoDe(arquivos));
    assert.deepEqual(p.erros, [], arquivos);
    assert.deepEqual(p.fases[0].itens[0].arquivos, esperado, arquivos);
  }
  for (const vazio of [',', ' , ; ', '\n,;\t']) {
    const p = lerPlano(planoDe(vazio));
    assert.ok(p.erros.some((e) => /T1\.1 sem data-arquivos/.test(e)), `separadores só: ${JSON.stringify(vazio)}`);
  }
  assert.equal(
    hashDoPlano(planoDe('src/http/servidor.js,src/http/pagina.js,src/http/script.js')),
    '5e256e4f62fb',
    'o hash do plano não muda',
  );
});

test('REQ-2: gerarDoPlano lista uma linha por arquivo e "Arquivos seus" com cada arquivo separado', () => {
  const html = planoDe('src/a.js,src/b.js;tests/a.test.js\nsrc/c.js');
  const { spec, tarefas } = gerarDoPlano(lerPlano(html), hashDoPlano(html));
  for (const arquivo of ['src/a.js', 'src/b.js', 'tests/a.test.js', 'src/c.js']) {
    assert.match(spec, new RegExp(`^\\| ${arquivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\| dev-1 \\|`, 'm'), arquivo);
  }
  assert.doesNotMatch(spec, /^\|[^|]*(?:a\.js,b\.js|a\.js;b\.js|a\.js, src\/b\.js)[^|]*\|/m, 'nenhuma linha junta arquivos');
  assert.match(tarefas['dev-1'], /^Arquivos seus \(só estes\): src\/a\.js, src\/b\.js, tests\/a\.test\.js, src\/c\.js$/m);
});

test('REQ-3: review pass marca a tarefa com vírgula com o hash do commit do dono, mesmo de tentativa anterior sem commit novo', () => {
  const html = planoDe('src/http/servidor.js,src/http/pagina.js,src/http/script.js');
  const { repo, wt, base } = repoComWorktree(html);
  // A tentativa 1 trouxe o código; a tentativa que passa não tem commit novo.
  const hash = commitArquivos(wt, {
    'src/http/servidor.js': 'export const servidor = 1;\n',
    'src/http/pagina.js': 'export const pagina = 1;\n',
    'src/http/script.js': 'export const script = 1;\n',
  }, 'feat(virgula): dev-1 tentativa 1');
  const feito = marcasDoReview(repo, { slug: 'virgula', commit_inicial: base }, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.1']);
  const t = itensDoPlano(repo).find((i) => i.id === 'T1.1');
  assert.equal(t.status, '[x]');
  assert.match(t.evid[0].texto, new RegExp(`^${hash} · .* · verify ok$`));
  const ev = eventos(repo).filter((e) => e.tipo === 'marca' && e.id === 'T1.1');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].commit, hash);
});

test('REQ-4: review pass sem commit do dono nos arquivos da tarefa grava marca_erro e não muda o resto do review', () => {
  const extra = '<li data-id="A1" data-tipo="aceite"><code class="status">[]</code> Aceite <span class="evid" data-run=""></span></li>';
  const html = planoDe('src/a.js,src/b.js', extra);
  const { repo, wt, base } = repoComWorktree(html);
  commitArquivos(wt, { 'outro.txt': 'fora\n' }, 'feat(virgula): dev-1 tentativa 1');
  const feito = marcasDoReview(repo, { slug: 'virgula', commit_inicial: base }, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
    itens: [{ id: 'A1', status: 'ok', evidencia: 'src/a.js:1' }],
  });
  assert.deepEqual(feito, ['A1'], 'o review segue marcando o aceite');
  const itens = itensDoPlano(repo);
  assert.equal(itens.find((i) => i.id === 'T1.1').status, '[]');
  assert.equal(itens.find((i) => i.id === 'A1').status, '[x]');
  const erros = eventos(repo).filter((e) => e.tipo === 'marca_erro');
  assert.equal(erros.length, 1);
  assert.deepEqual(
    { slug: erros[0].slug, tipo: erros[0].tipo, id: erros[0].id, motivo: erros[0].motivo },
    { slug: 'virgula', tipo: 'marca_erro', id: 'T1.1', motivo: 'nenhum commit de dev-1 tocou src/a.js, src/b.js: confira data-arquivos no plano' },
  );
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca' && e.id === 'T1.1').length, 0);
});

test('REQ-5: procedimento, modelos e CONTRATO dizem o formato de data-arquivos e o evento marca_erro', () => {
  const raiz = join(import.meta.dirname, '..');
  const ler = (p) => readFileSync(join(raiz, p), 'utf8');
  const plan = ler('plugin/procedimentos/plan.md');
  assert.match(plan, /data-arquivos[^\n]*espaço ou vírgula/i);
  for (const arquivo of ['plugin/skills/planf3/modelos/curto.html', 'plugin/skills/planf3/modelos/faseado.html']) {
    const modelo = ler(arquivo);
    assert.match(modelo, /<!--[^>]*data-arquivos[^>]*espaço ou vírgula[^>]*-->/, `${arquivo}: comentário curto fora dos itens`);
    for (const [item] of modelo.matchAll(/<li\b[^>]*>[\s\S]*?<\/li\s*>/gi)) {
      assert.doesNotMatch(item, /data-arquivos[^>]*-->/, `${arquivo}: comentário não fica dentro de item`);
    }
  }
  const contrato = ler('plugin/CONTRATO.md');
  assert.match(contrato, /data-arquivos[^\n]*espaço ou vírgula/i);
  assert.match(contrato, /marca_erro/);
  assert.match(contrato, /nenhum commit de <dono> tocou/);
});

test('REQ-1: review pass marca o arquiteto pelo commit docs(<slug>) desde o início da demanda, mesmo com fases', () => {
  const html = planoArqEDev();
  const { repo, wt, base } = repoComWorktree(html);
  const archHash = commitArquivos(wt, ARQ_ADR, 'docs(virgula): ADR e arquitetura');
  // commit_fase é posterior ao estágio arquitetura: a busca do arquiteto não parte dele.
  const marco = commitArquivos(wt, { 'docs/nota.md': 'marco\n' }, 'docs: marco da fase');
  const feito = marcasDoReview(repo, { slug: 'virgula', commit_inicial: base, commit_fase: marco }, {
    plano: lerPlano(html), fase: 1, resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.1']);
  const t = itensDoPlano(repo).find((i) => i.id === 'T1.1');
  assert.equal(t.status, '[x]');
  assert.match(t.evid[0].texto, new RegExp(`^${archHash} · .* · verify ok$`));
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca_erro').length, 0);
});

test('REQ-1: arquiteto usa base sem commit_inicial e só aceita o slug inteiro da demanda', () => {
  const html = planoArqEDev();
  const { repo, wt, base } = repoComWorktree(html);
  commitArquivos(wt, ARQ_ADR, 'docs(virgula-2): ADR e arquitetura');
  const p = { slug: 'virgula', base };
  const feito = marcasDoReview(repo, p, { plano: lerPlano(html), fase: 1, resultado: 'pass', verifyPassou: true, run: 'review-1' });
  assert.deepEqual(feito, []);
  assert.equal(itensDoPlano(repo).find((i) => i.id === 'T1.1').status, '[]');
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca_erro' && e.id === 'T1.1').length, 1);
  const archHash = commitArquivos(wt, { 'docs/adr/0001-decisao.md': '# ADR revisada\n' }, 'docs(virgula): ADR e arquitetura');
  const feito2 = marcasDoReview(repo, p, { plano: lerPlano(html), fase: 1, resultado: 'pass', verifyPassou: true, run: 'review-2' });
  assert.deepEqual(feito2, ['T1.1']);
  const t = itensDoPlano(repo).find((i) => i.id === 'T1.1');
  assert.equal(t.status, '[x]');
  assert.match(t.evid[0].texto, new RegExp(`^${archHash} · `));
});

test('REQ-2: sem commit do arquiteto, a tarefa fica sem marca e marca_erro sai com o texto da rodada 1', () => {
  const html = planoComFases([[tarefaLi('T1.1', 'arquiteto', 'docs/adr/0001-decisao.md, docs/arquitetura/arquitetura.json', 'ADR')]]);
  const { repo, base } = repoComWorktree(html);
  const feito = marcasDoReview(repo, { slug: 'virgula', commit_inicial: base }, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, []);
  assert.equal(itensDoPlano(repo).find((i) => i.id === 'T1.1').status, '[]');
  const erros = eventos(repo).filter((e) => e.tipo === 'marca_erro');
  assert.equal(erros.length, 1);
  assert.deepEqual(
    { id: erros[0].id, motivo: erros[0].motivo },
    { id: 'T1.1', motivo: 'nenhum commit de arquiteto tocou docs/adr/0001-decisao.md, docs/arquitetura/arquitetura.json: confira data-arquivos no plano' },
  );
});

test('REQ-3: caminho inteiro com git real marca arquiteto e dev, sem marca_erro e sem pendências', () => {
  const html = planoArqEDev();
  const { repo, wt, base } = repoComWorktree(html);
  const archHash = commitArquivos(wt, ARQ_ADR, 'docs(virgula): ADR e arquitetura');
  const devHash = commitArquivos(wt, DEV_ARQ, 'feat(virgula): dev-1 tentativa 1');
  const feito = marcasDoReview(repo, { slug: 'virgula', commit_inicial: base }, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.1', 'T1.2']);
  const itens = itensDoPlano(repo);
  const arq = itens.find((i) => i.id === 'T1.1');
  const dev = itens.find((i) => i.id === 'T1.2');
  assert.equal(arq.status, '[x]');
  assert.equal(dev.status, '[x]');
  assert.match(arq.evid[0].texto, new RegExp(`^${archHash} · `));
  assert.match(dev.evid[0].texto, new RegExp(`^${devHash} · `));
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca_erro').length, 0);
  const pendencias = pendenciasAteAFase(lerPlano(readFileSync(join(repo, 'docs', 'planos', 'virgula', 'plano.html'), 'utf8')));
  assert.deepEqual(pendencias, []);
  assert.ok(!pendencias.includes('T1.1') && !pendencias.includes('T1.2'));
});

test('REQ-4: CONTRATO diz que a tarefa do arquiteto é marcada pelo commit do estágio arquitetura', () => {
  const contrato = readFileSync(join(import.meta.dirname, '..', 'plugin', 'CONTRATO.md'), 'utf8');
  assert.match(contrato, /data-dono="arquiteto"[^\n]*estágio `arquitetura`/i);
  assert.match(contrato, /docs\(<slug>\): ADR e arquitetura/);
});

test('REQ-1: bug com reprodução marca o arquiteto pela base mesmo com commit_inicial posterior', () => {
  const slug = 'bugadr';
  const html = planoArqEDev(slug);
  const { repo, wt, base } = repoComWorktree(html, slug);
  const archHash = commitArquivos(wt, ARQ_ADR, `docs(${slug}): ADR e arquitetura`);
  // reproduzir integra o teste e regrava commit_inicial depois do commit do arquiteto.
  const reproHash = commitArquivos(wt, { 'tests/bug.test.mjs': '// teste\n' }, `test(${slug}): reprodução`);
  const devHash = commitArquivos(wt, DEV_ARQ, `feat(${slug}): dev-1 tentativa 1`);
  const p = { slug, adw: 'bug', base, commit_inicial: reproHash };
  const feito = marcasDoReview(repo, p, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.1', 'T1.2']);
  const itens = itensDoPlano(repo, slug);
  const arq = itens.find((i) => i.id === 'T1.1');
  const dev = itens.find((i) => i.id === 'T1.2');
  assert.equal(arq.status, '[x]');
  assert.equal(dev.status, '[x]');
  assert.match(arq.evid[0].texto, new RegExp(`^${archHash} · `));
  assert.match(dev.evid[0].texto, new RegExp(`^${devHash} · `));
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca_erro').length, 0);
});

test('REQ-3: commit de arquiteto de outra demanda já na base não marca a tarefa desta', () => {
  const slug = 'bugadr';
  const html = planoArqEDev(slug);
  const repo = mkdtempSync(join(tmpdir(), 'agy-arq-virgula-'));
  git(repo, 'init', '-q', '-b', 'dev');
  commitArquivos(repo, ARQ_ADR, 'docs(outra): ADR e arquitetura');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), '{}');
  mkdirSync(join(repo, 'docs', 'planos', slug), { recursive: true });
  writeFileSync(join(repo, 'docs', 'planos', slug, 'plano.html'), html);
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'initial');
  const base = gitOut(repo, 'rev-parse', 'HEAD');
  const branch = `feat/${slug}`;
  git(repo, 'branch', branch);
  const wt = join(repo, '.agy-sdlc', 'wt', slug, 'integracao');
  mkdirSync(dirname(wt), { recursive: true });
  git(repo, 'worktree', 'add', '-q', wt, branch);
  const reproHash = commitArquivos(wt, { 'tests/bug.test.mjs': '// teste\n' }, `test(${slug}): reprodução`);
  const devHash = commitArquivos(wt, DEV_ARQ, `feat(${slug}): dev-1 tentativa 1`);
  const p = { slug, adw: 'bug', base, commit_inicial: reproHash };
  const feito = marcasDoReview(repo, p, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.2']);
  const itens = itensDoPlano(repo, slug);
  const arq = itens.find((i) => i.id === 'T1.1');
  const dev = itens.find((i) => i.id === 'T1.2');
  assert.equal(arq.status, '[]');
  assert.equal(dev.status, '[x]');
  assert.match(dev.evid[0].texto, new RegExp(`^${devHash} · `));
  const erros = eventos(repo).filter((e) => e.tipo === 'marca_erro');
  assert.equal(erros.length, 1);
  assert.equal(erros[0].id, 'T1.1');
});

test('REQ-4: sem p.base, a busca do arquiteto parte de p.commit_inicial sem erro', () => {
  const slug = 'bugadr';
  const html = planoArqEDev(slug);
  const { repo, wt, base } = repoComWorktree(html, slug);
  const archHash = commitArquivos(wt, ARQ_ADR, `docs(${slug}): ADR e arquitetura`);
  const feito = marcasDoReview(repo, { slug, commit_inicial: base }, {
    plano: lerPlano(html), resultado: 'pass', verifyPassou: true, run: 'review-1',
  });
  assert.deepEqual(feito, ['T1.1']);
  const arq = itensDoPlano(repo, slug).find((i) => i.id === 'T1.1');
  assert.equal(arq.status, '[x]');
  assert.match(arq.evid[0].texto, new RegExp(`^${archHash} · `));
  assert.equal(eventos(repo).filter((e) => e.tipo === 'marca_erro' && e.id === 'T1.1').length, 0);
});
