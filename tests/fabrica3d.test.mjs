import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { acaoDaAtividade, acaoDoEvento, GENERICAS } from '../plugin/hub/lib/acao.mjs';
import { acaoAtual, bloqueioDe, grafoDemanda, grafoVazio } from '../plugin/estudio/modelo.mjs';
import { paginaComModulos } from '../plugin/estudio/modulos.mjs';
import { alvoPerto, criarLegendaViva, criarTrocador, duracao, fraseDaLegenda, textoDaAcao } from '../plugin/estudio/public/fabrica/camada.js';
import { cenaDe, ESTACOES, lugarDoAgente, salaDeJogos, statusDe } from '../plugin/estudio/public/fabrica/cena.js';
import { VAGAS_SALA } from '../plugin/estudio/public/fabrica/movimento.js';
import { TEXTOS } from '../plugin/estudio/public/fabrica/textos.js';
import { aguardandoAprovacao, buildCom3Devs, reprovacaoComGaps } from './estado-fake.mjs';

const RAIZ = 'C:\\proj\\wt\\dev-1';
const passo = (ferramenta, titulo, status = 'in_progress') => ({ tipo: 'passo', ferramenta, titulo, status });
const texto = (...a) => acaoDoEvento(passo(...a), RAIZ)?.texto;

test('ação: comando mostra só programa e subcomando; caminho, só o arquivo relativo; página, só o host', () => {
  for (const [ferramenta, titulo, esperado] of [
    ['run_command', 'npm test -- tests/a.test.mjs', 'Rodar npm test'],
    ['execute', 'cd C:\\proj && npm run build --prefix x', 'Rodar npm run'],
    ['run_command', 'API=1 NODE_ENV=test node --test tests/', 'Rodar node'],
    ['run_command', '"C:\\Program Files\\nodejs\\node.exe" a.mjs', 'Rodar node'],
    ['run_command', 'git -C /x status', 'Rodar git'],
    ['run_command', 'npx playwright test a.spec.ts', 'Rodar npx playwright'],
    ['run_command', 'Get-ChildItem -Recurse specs', 'Rodar Get-ChildItem'],
    ['run_command', 'meuscript minhasenha', GENERICAS.rodar],
    ['execute', 'bash', GENERICAS.rodar],
    ['write_file', 'Write C:\\proj\\wt\\dev-1\\src\\app.js', 'Editar src/app.js'],
    ['edit_file', 'File /C:/proj/wt/dev-1/src/lib/meu arquivo.ts', GENERICAS.editar], // com espaço, pode ser argumento
    ['read_file', 'File ../../../app/specs/x/SPEC.md', 'Ler SPEC.md'],
    ['read_file', 'File /home/u/outro/segredo.env', 'Ler segredo.env'],
    ['read_file', 'File scripts/roteiros/spec14d.mjs', 'Ler scripts/roteiros/spec14d.mjs'],
    ['edit', 'edit', GENERICAS.editar],
    ['VIEW_FILE', 'const senha = "hunter2"', GENERICAS.ler],
    ['search', 'grep', GENERICAS.buscar],
    ['grep_search', 'senha do banco', GENERICAS.buscar],
    ['fetch', 'https://user:x9@example.com/a?token=abc', 'Abrir example.com'],
    ['call_mcp_tool', 'MCP Tool browser_navigate', GENERICAS.web],
    ['other', 'playwright_browser_click', GENERICAS.web],
    ['other', 'todowrite', GENERICAS.pensar],
    ['GENERIC', 'Command exited with code 0.', GENERICAS.rodar],
    ['GENERIC', 'Showing lines 1-32 of 32', GENERICAS.ler],
    ['', 'ls; cat package.json | head -60', 'Rodar ls'],
    ['', 'src\\lib\\servicos\\usuarios.ts', GENERICAS.ferramenta], // sem a ferramenta, não dá para saber se é caminho
    ['', '', GENERICAS.ferramenta],
  ]) assert.equal(texto(ferramenta, titulo), esperado, `${ferramenta}: ${titulo}`);
  for (const f of ['prompt', 'SYSTEM_MESSAGE', 'ERROR_MESSAGE']) assert.equal(acaoDoEvento(passo(f, 'x')), null);
  for (const t of ['inicio', 'fim', 'permissao', 'cutucada']) assert.equal(acaoDoEvento({ tipo: t }), null);
  assert.equal(acaoDoEvento(null), null);
  assert.deepEqual(acaoDoEvento({ tipo: 'texto', trecho: 'vou rodar --token x' }), { tipo: 'pensar', texto: 'Pensando' });
});

test('A4: na dúvida, texto genérico (ferramenta vazia, título com espaço, heredoc, aspas, subcomando em outra posição)', () => {
  const raizes = ['C:\\proj\\wt\\dev-1', '/home/u/proj', 'C:\\proj com espaço\\wt'];
  const s = 'hunter2'; // senha sem forma de segredo: a máscara não pega
  const comandos = [`meuprog ${s}`, `./deploy.sh ${s}`, `bin/entrar ${s}/x`, `entrar/${s}`, `${s}/entrar.sh ${s}`, `meuprog "${s}; npm test"`, `meuprog <<EOF\n${s}\nEOF`, `cat > a.txt <<'EOF'\ngit push ${s}\nEOF`, `npm --userconfig ${s} test`, `git -c user.password=${s} push`, `curl https://${s}/x`, `npx ${s}`, `docker --config ${s} run`, `echo '${s}`, `$env:X = "${s}"; npm test`, `X="a ${s}" npm test`, `type ${s}.env extra`, `login -u a -p ${s}`];
  for (const raiz of raizes) {
    const j = raiz.includes('\\') ? '\\' : '/';
    const casos = [...comandos, `${raiz}${j}bin${j}entrar ${s}`, `${raiz}${j}run.sh ${s}${j}a.ts`, `"${raiz}${j}x.exe" ${s}`, `${j}opt${j}x ${s}.ts`, `C:\\tools\\x ${s}\\a.ts`, `/usr/bin/x ${s}/a.ts`];
    for (const f of ['', 'execute', 'run_command', 'bash', 'edit', 'write_file', 'read_file', 'read', 'search', 'fetch', 'other', 'GENERIC']) for (const c of casos) {
      const a = acaoDoEvento(passo(f, c), raiz);
      assert.ok(!a.texto.includes(s), `${f}: ${c} → ${a.texto}`);
    }
  }
  assert.equal(texto('execute', "meuprog <<EOF\nnpm test\nEOF"), GENERICAS.rodar, 'linha do heredoc não é comando');
  assert.equal(texto('execute', "cat <<EOF\nnpm test\nEOF"), 'Rodar cat');
  assert.equal(texto('execute', 'meuprog; npm test'), GENERICAS.rodar, 'programa desconhecido encerra');
  assert.equal(texto('execute', 'npm --prefix test run'), 'Rodar npm', 'valor de opção não vira subcomando');
  assert.equal(texto('execute', 'echo "a && git push"'), 'Rodar echo');
});

test('ação: nunca passa de 48 caracteres e o fim do caminho sobrevive', () => {
  const longo = texto('edit_file', `File src/${'pasta/'.repeat(20)}componente.tsx`);
  assert.ok(longo.length <= 48 && longo.startsWith('Editar …') && longo.endsWith('/componente.tsx'), longo);
  assert.ok(texto('read_file', `File ${'a'.repeat(200)}.js`).length <= 48);
});

test('A4: nenhum argumento, token, chave ou senha aparece na ação', () => {
  const s = 'Zq9' + 'x7Kp2mLw8vRt4';
  const ruins = [`sk-${s}`, `ghp_${s}`, `--token ${s}`, `--token=${s}`, `https://u:${s}@host/x`, `TOKEN=${s}`, `Bearer ${s}`, `--senha "${s}"`, s];
  for (const r of ruins) for (const f of ['run_command', 'execute', 'edit', 'read_file', 'VIEW_FILE', 'fetch', 'search', 'call_mcp_tool', 'other', 'GENERIC', '', 'coisa']) {
    for (const t of [r, `npm test ${r}`, `npm ${r}`, `curl -H ${r} https://x.y/`, `${r} npm test`, `src/app.js ${r}`, `${RAIZ}\\src\\a.js ${r}`, `/outro/a.js ${r}`, `echo "a; ${r}"`]) {
      const a = acaoDoEvento(passo(f, t), RAIZ);
      assert.ok(!a.texto.includes(s) && !/--\w/.test(a.texto) && a.texto.length <= 48, `${f}: ${t} → ${a.texto}`);
    }
    const atv = acaoDaAtividade(`${f || 'Bash'}: ${r}`);
    assert.ok(!atv.texto.includes(s), atv.texto);
  }
});

test('ação do orquestrador: sai da atividade do SSE', () => {
  assert.deepEqual(acaoDaAtividade('Bash: npm test -- x'), { tipo: 'rodar', texto: 'Rodar npm test' });
  assert.deepEqual(acaoDaAtividade('Edit: C:\\proj\\specs\\todo\\SPEC.md', 'C:\\proj'), { tipo: 'editar', texto: 'Editar specs/todo/SPEC.md' });
  for (const fala of ['Resumo: terminei tudo', 'Nota: npm test hunter2', 'Próximo: x']) assert.deepEqual(acaoDaAtividade(fala), { tipo: 'pensar', texto: 'Pensando' }, fala);
  assert.deepEqual(acaoDaAtividade('Pronto. Tudo ok'), { tipo: 'pensar', texto: 'Pensando' });
  assert.equal(acaoDaAtividade(null), null);
});

// ---------- modelo ----------
const AGORA = Date.parse('2026-12-02T12:00:30.000Z');
const ev = (seg, e) => ({ t: new Date(AGORA - seg * 1000).toISOString(), ...e });

test('modelo: a ação é o último passo ou fala da sessão com menos de 20 s; depois some', () => {
  const inicio = ev(60, { tipo: 'inicio', cwd: '/proj' });
  const edita = (seg) => ev(seg, { tipo: 'passo', ferramenta: 'edit_file', titulo: '/proj/src/a.js', status: 'completed' });
  assert.equal(acaoAtual([inicio, edita(19)], AGORA).texto, 'Editar src/a.js');
  assert.equal(acaoAtual([inicio, edita(20)], AGORA), null, 'com 20 s já não é recente');
  assert.equal(acaoAtual([inicio, edita(5), ev(4, { tipo: 'permissao' }), ev(3, { tipo: 'passo', ferramenta: 'prompt', titulo: 'cutucada' })], AGORA).texto, 'Editar src/a.js', 'evento sem ação não apaga');
  assert.equal(acaoAtual([inicio, edita(5), ev(1, { tipo: 'texto', trecho: 'x' })], AGORA).tipo, 'pensar');
  assert.equal(acaoAtual([inicio, edita(5), ev(1, { tipo: 'fim', status: 'ok' })], AGORA), null);
  assert.equal(acaoAtual([inicio, edita(5), ev(1, { tipo: 'inicio', cwd: '/proj' })], AGORA), null, 'sessão nova começa sem ação');
  assert.equal(acaoAtual([inicio, ev(6, { tipo: 'passo', ferramenta: 'write', titulo: 'write', status: 'pending' }), ev(5, { tipo: 'passo', ferramenta: '', titulo: 'src/b.js', status: 'completed' })], AGORA).texto, 'Editar src/b.js', 'OpenCode: a ferramenta vem do passo aberto');
  const aberto = (ferramenta, extra) => ev(8, { tipo: 'passo', ferramenta, titulo: ferramenta, status: 'pending', ...extra });
  const pronto = (titulo, extra) => ev(5, { tipo: 'passo', ferramenta: '', titulo, status: 'completed', ...extra });
  assert.equal(acaoAtual([inicio, aberto('read'), aberto('execute'), pronto('src/b.js')], AGORA).texto, GENERICAS.ferramenta, 'dois abertos e nenhum id: não adivinha');
  assert.equal(acaoAtual([inicio, aberto('execute'), ev(7, { tipo: 'passo', ferramenta: 'execute', titulo: 'npm test', status: 'completed' }), aberto('write'), pronto('src/b.js')], AGORA).texto, 'Editar src/b.js', 'o que já terminou não conta');
  assert.equal(acaoAtual([inicio, aberto('read', { toolCallId: 'a' }), aberto('execute', { toolCallId: 'b' }), pronto('src/b.js', { toolCallId: 'a' })], AGORA).texto, 'Ler src/b.js', 'com toolCallId, é o passo dele');
  assert.equal(acaoAtual([inicio, aberto('read', { toolCallId: 'a' }), pronto('src/b.js', { toolCallId: 'z' })], AGORA).texto, GENERICAS.ferramenta);
  assert.equal(acaoAtual([], AGORA), null);
});

test('modelo: motivo do bloqueio', () => {
  const i = { tipo: 'inicio' };
  assert.equal(bloqueioDe([i, { tipo: 'erro', fase: 'cota' }], 'erro'), 'cota');
  assert.equal(bloqueioDe([i, { tipo: 'alerta', codigo: 'sandbox' }, { tipo: 'erro', fase: 'resultado' }], 'erro'), 'permissao');
  assert.equal(bloqueioDe([i, { tipo: 'fim', status: 'bloqueado' }], 'bloqueado'), 'pergunta');
  assert.equal(bloqueioDe([i, { tipo: 'erro', fase: 'processo' }], 'erro'), 'infra');
  assert.equal(bloqueioDe([i, { tipo: 'erro', fase: 'cota' }, i], 'ativo'), null);
});

test('modelo: o grafo leva ação, início e bloqueio de cada agente, donos dos gaps e a ação do orquestrador', () => {
  const repo = mkdtempSync(join(tmpdir(), 'agy-fab3d-'));
  const pasta = join(repo, 'specs', 'todo');
  mkdirSync(join(pasta, 'tarefas'), { recursive: true });
  for (const n of [1, 2]) writeFileSync(join(pasta, 'tarefas', `dev-${n}.md`), `# dev-${n}\n`);
  const base = join(pasta, 'runs', 'build-2', 'dev-2');
  mkdirSync(base, { recursive: true });
  const gravar = (extra) => writeFileSync(join(pasta, 'pipeline.json'), JSON.stringify({ slug: 'todo', estado: 'rodando', estagio: 'build', estagios: ['build', 'review', 'aprovar'], tentativa_build: 2, historico: [], branch: 'feat/todo', base: 'main', gaps_pendentes: [{ dono: 'dev-2' }], ...extra }));
  gravar();
  writeFileSync(join(pasta, '.lock'), '');
  writeFileSync(join(base, 'sessao.json'), JSON.stringify({ inicio: ev(60, {}).t, fim: null }));
  for (const e of [ev(60, { tipo: 'inicio', cwd: repo }), ev(3, { tipo: 'passo', ferramenta: 'run_command', titulo: 'npm test --token segredo123', status: 'in_progress' })]) appendFileSync(join(base, 'eventos.jsonl'), `${JSON.stringify(e)}\n`);
  const g = grafoDemanda(repo, 'todo', AGORA);
  const dev = g.nos.find((n) => n.id === 'dev-2');
  assert.deepEqual(dev.acao, { tipo: 'rodar', texto: 'Rodar npm test' });
  assert.equal(dev.desde, ev(60, {}).t); assert.equal(dev.ate, null); assert.equal(dev.bloqueadoPor, null);
  assert.equal(grafoDemanda(repo, 'todo', AGORA + 30000).nos.find((n) => n.id === 'dev-2').acao, null, 'o relógio do servidor apaga a ação velha, e o SSE manda o estado novo');
  assert.deepEqual(g.donosGaps, ['dev-2']);
  gravar({ gaps_pendentes: [{ dono: '*' }] }); assert.deepEqual(grafoDemanda(repo, 'todo', AGORA).donosGaps, ['dev-1', 'dev-2']);
  gravar({ estado: 'esgotado' }); assert.deepEqual(grafoDemanda(repo, 'todo', AGORA).donosGaps, []);
  // O servidor escreve atividade e estado no nó depois; a ação acompanha no JSON.
  for (const grafo of [g, grafoVazio(repo)]) {
    const o = grafo.nos[0];
    assert.equal(JSON.parse(JSON.stringify(o)).acao, null);
    o.estado = 'ativo'; o.atividade = 'Bash: git status --token segredo123';
    assert.deepEqual(JSON.parse(JSON.stringify(o)).acao, { tipo: 'rodar', texto: 'Rodar git status' });
  }
});

// ---------- cena ----------
const de = (cena, chave) => cena.agentes.find((a) => a.chave === chave);
const mudar = (e, id, extra) => { Object.assign(e.grafo.nos.find((n) => n.id === id), extra); return e; };

test('A1: 3 devs em build ocupam 3 bancadas, cada um com a sua ação', () => {
  const c = cenaDe(buildCom3Devs());
  const devs = c.agentes.filter((a) => a.estacao === 'build');
  assert.deepEqual(devs.map((a) => [a.chave, a.assento, a.status, a.acao?.texto]), [['dev-1', 0, 'trabalhando', 'Editar src/app.js'], ['dev-2', 1, 'trabalhando', 'Rodar npm test'], ['dev-3', 2, 'pensando', undefined]]);
  assert.equal(c.estacoes.find((e) => e.id === 'build').assentos, 3);
  assert.deepEqual(c.estacoes.map((e) => e.id), ESTACOES);
  assert.deepEqual(c.agentes.map((a) => a.chave), ['dev-1', 'dev-2', 'dev-3', 'hub', 'orq'], 'ordem da esteira');
  assert.deepEqual(c.placar, { trabalhando: 3, esperandoVoce: 0, atencao: 0, tentativa: 1, estagio: 'build' });
  assert.equal(c.legenda, '3 construindo');
  assert.equal(c.parada, false);
  assert.deepEqual(de(c, 'dev-2'), { chave: 'dev-2', papel: 'dev', motor: 'OpenCode', modelo: 'opencode-go/glm-5.3-flash · max', estacao: 'build', assento: 1, status: 'trabalhando', bloqueadoPor: null, acao: { tipo: 'rodar', texto: 'Rodar npm test' }, noId: 'dev-2', tela: [] });
});

test('cena: tabela de estado do nó para status', () => {
  const s = (estado, extra) => statusDe({ id: 'dev-1', estado, ...extra }, {});
  assert.equal(s('ativo', { acao: { tipo: 'ler', texto: 'x' } }), 'trabalhando');
  assert.equal(s('ativo', { acao: { tipo: 'pensar', texto: 'x' } }), 'pensando');
  assert.equal(s('ativo'), 'pensando');
  assert.equal(statusDe({ id: 'hub', estado: 'ativo' }, { grafo: { estagio: 'build' } }), 'trabalhando'); assert.equal(statusDe({ id: 'hub', estado: 'ativo' }, { grafo: { estagio: 'e2e' } }), 'pensando');
  for (const [do_, para] of [['atencao', 'esperando_voce'], ['bloqueado', 'bloqueado'], ['erro', 'falhou'], ['reprovado', 'falhou'], ['ok', 'entregou'], ['fila', 'ocioso'], ['monitorando', 'ocioso'], ['desconhecido', 'ocioso']]) assert.equal(s(do_), para, do_);
  const c = cenaDe(mudar(buildCom3Devs(), 'dev-1', { estado: 'erro', bloqueadoPor: 'cota' }));
  assert.deepEqual([de(c, 'dev-1').status, de(c, 'dev-1').bloqueadoPor, de(c, 'dev-1').acao], ['falhou', 'cota', null]);
  assert.equal(c.legenda, '2 construindo, 1 com falha');
  const misto = mudar(mudar(mudar(buildCom3Devs(), 'dev-1', { estado: 'erro' }), 'dev-2', { estado: 'bloqueado' }), 'orq', { estado: 'atencao' });
  assert.equal(cenaDe(misto).placar.atencao, 3, 'espera + bloqueio + falha'); assert.equal(cenaDe(misto).placar.esperandoVoce, 1);
});

test('A3: pedido de controle do navegador põe o orquestrador em esperando_voce', () => {
  const e = buildCom3Devs();
  for (const estado of ['monitorando', 'ativo', 'fila']) {
    mudar(e, 'orq', { estado });
    e.nav = { pedido: { id: 'a', motivo: 'login' }, agindo: false };
    assert.equal(de(cenaDe(e), 'orq').status, 'esperando_voce', estado);
    e.nav = { pedido: null, agindo: false };
    assert.notEqual(de(cenaDe(e), 'orq').status, 'esperando_voce', estado);
  }
  e.nav = { pedido: { id: 'a' } };
  assert.equal(cenaDe(e).legenda, '3 construindo, 1 esperando você');
  const ap = aguardandoAprovacao();
  assert.equal(de(cenaDe(ap), 'orq').status, 'pensando');
  ap.vez = { vez: 'voce' };
  assert.equal(de(cenaDe(ap), 'orq').status, 'esperando_voce', 'aprovação parada à espera do dono');
});

test('cena: o assento é estável enquanto o agente fica na estação', () => {
  const a = cenaDe(buildCom3Devs());
  const semUm = buildCom3Devs(); semUm.grafo.nos = semUm.grafo.nos.filter((n) => n.id !== 'dev-1');
  const b = cenaDe(semUm, a);
  assert.deepEqual([de(b, 'dev-2').assento, de(b, 'dev-3').assento], [1, 2]);
  assert.equal(b.estacoes.find((x) => x.id === 'build').assentos, 3, 'as bancadas ocupadas continuam existindo');
  const maisDois = buildCom3Devs();
  maisDois.grafo.nos = [...maisDois.grafo.nos.filter((n) => n.id !== 'dev-1'), { ...maisDois.grafo.nos[1], id: 'dev-4' }, { ...maisDois.grafo.nos[1], id: 'dev-5' }];
  const c = cenaDe(maisDois, b);
  assert.deepEqual([de(c, 'dev-4').assento, de(c, 'dev-5').assento], [0, 3], 'quem chega pega o menor livre');
  const muitos = buildCom3Devs(); muitos.grafo.nos = Array.from({ length: 12 }, (_, i) => ({ ...muitos.grafo.nos[1], id: `dev-${i + 1}` }));
  assert.equal(cenaDe(muitos).estacoes.find((x) => x.id === 'build').assentos, 12, 'sem "+N"');
});

// A mesma demanda da reprovação, um instante antes dela.
function emRevisao() {
  const e = reprovacaoComGaps();
  Object.assign(e.grafo, { estagio: 'review', tentativa: 1, historico: e.grafo.historico.slice(0, 1), donosGaps: [] });
  return mudar(mudar(e, 'dev-2', { estado: 'ok', run: 'build-1', acao: null }), 'reviewer', { estado: 'ativo' });
}

test('A2: reprovação devolve a caixa ao dev citado nos gaps, e só a ele', () => {
  const b = cenaDe(reprovacaoComGaps(), cenaDe(emRevisao()));
  assert.deepEqual(b.caixas.map(({ de: d, para, tipo }) => [d, para, tipo]), [['revisao', 'dev-2', 'gaps']], 'nem tarefa nova para ele, nem caixa para os outros');
  assert.deepEqual(cenaDe(reprovacaoComGaps(), b).caixas, [], 'não repete');
});

test('cena: caixas só em mudança; abrir o modo e trocar de demanda não reencenam o dia', () => {
  for (const e of [buildCom3Devs, reprovacaoComGaps, aguardandoAprovacao]) { const c = cenaDe(e()); assert.deepEqual(c.caixas, []); assert.deepEqual(cenaDe(e(), c).caixas, []); }
  const a = cenaDe(buildCom3Devs());
  const outra = aguardandoAprovacao(); outra.grafo.slug = 'outra';
  assert.deepEqual(cenaDe(outra, a).caixas, []);
  assert.deepEqual(cenaDe(buildCom3Devs(), { agentes: [] }).caixas, [], 'anterior que não é cena vale como abrir');

  // Dev entrega: caixa à esteira. Se o terminal dele voltar a piscar como ocupado, ela não sai de novo.
  const entregou = () => mudar(buildCom3Devs(), 'dev-1', { estado: 'ok', acao: null });
  const b = cenaDe(entregou(), a);
  assert.deepEqual(b.caixas, [{ id: 'todo/build-1/fim/dev-1>integracao', de: 'dev-1', para: 'integracao', tipo: 'entrega' }]);
  const c = cenaDe(buildCom3Devs(), b);
  assert.deepEqual(c.caixas, []); assert.deepEqual(cenaDe(entregou(), c).caixas, []);

  // Dev entrega e o build passa na mesma mudança: as caixas saem na ordem em que aconteceu.
  const passou = mudar(buildCom3Devs(), 'dev-1', { estado: 'ok', acao: null }); Object.assign(passou.grafo, { estagio: 'review', historico: aguardandoAprovacao().grafo.historico.slice(0, 1) });
  assert.deepEqual(cenaDe(passou, a).caixas.map((x) => `${x.de}>${x.para}`), ['dev-1>integracao', 'integracao>revisao']);

  // Dev que começa recebe a tarefa da entrada.
  const sem3 = buildCom3Devs(); sem3.grafo.nos = sem3.grafo.nos.filter((n) => n.id !== 'dev-3');
  assert.deepEqual(cenaDe(buildCom3Devs(), cenaDe(sem3)).caixas.map((x) => [x.de, x.para, x.tipo]), [['entrada', 'dev-3', 'tarefa']]);

  // Estágio que passa leva a caixa ao próximo; aprovada vai à doca.
  const hist = (n) => { const e = aguardandoAprovacao(); e.grafo.historico = e.grafo.historico.slice(0, n); return e; };
  assert.deepEqual(cenaDe(hist(1), cenaDe(hist(0))).caixas.map((x) => [x.de, x.para]), [['integracao', 'revisao']]);
  assert.deepEqual(cenaDe(hist(4), cenaDe(hist(3))).caixas.map((x) => [x.de, x.para, x.tipo]), [['docs', 'aprovacao', 'entrega']]);
  const fim = aguardandoAprovacao(); Object.assign(fim.grafo, { estado: 'concluido', estagio: 'fim' }); fim.grafo.historico.push({ estagio: 'aprovar', resultado: 'pass' });
  assert.deepEqual(cenaDe(fim, cenaDe(aguardandoAprovacao())).caixas.map((x) => [x.de, x.para, x.tipo]), [['aprovacao', 'entrega', 'aprovada']]);
});

test('cena: no E2E o hub mantém o app no ar e não conta como integrando; a cena diz a demanda', () => {
  const e = aguardandoAprovacao(); e.grafo.estagio = 'e2e'; e.grafo.estado = 'rodando'; mudar(mudar(mudar(e, 'orq', { estado: 'monitorando' }), 'hub', { estado: 'ativo' }), 'tester', { estado: 'ativo' });
  assert.equal(cenaDe(e).legenda, '1 testando'); assert.equal(cenaDe(e).placar.trabalhando, 1);
  e.grafo.estagio = 'build'; assert.match(cenaDe(e).legenda, /1 integrando/);
  assert.equal(cenaDe(e).demanda, 'todo');
});

test('cena: fila na entrada, conserto, parada e estado sem demanda', () => {
  const e = buildCom3Devs();
  e.demandas.push(...Array.from({ length: 8 }, (_, i) => ({ slug: `f${i}`, estado: 'rodando' })), { slug: 'b', estado: 'bloqueado' }, { slug: 'x', estado: 'esgotado' }, { slug: 'ok', estado: 'concluido' });
  const c = cenaDe(e);
  assert.deepEqual({ ...c.fila, itens: c.fila.itens.map((d) => d.slug) }, { total: 8, mostradas: 6, itens: ['f0', 'f1', 'f2', 'f3', 'f4'] }, 'a recepção nomeia até 5');
  assert.deepEqual(c.conserto, [{ slug: 'b', motivo: 'bloqueado' }, { slug: 'x', motivo: 'esgotado' }]);
  assert.equal(c.estacoes.find((x) => x.id === 'conserto').assentos, 2);
  const vazio = { demandas: [], nav: null, vez: { vez: null }, grafo: { slug: null, estado: 'sem_demanda', estagio: null, estagios: [], tentativa: 0, historico: [], nos: [{ id: 'orq', tipo: 'terminal', motor: 'Claude', estado: 'monitorando' }], fios: [] } };
  const p = cenaDe(vazio);
  assert.equal(p.parada, true); assert.equal(p.legenda, 'fábrica parada');
  vazio.grafo.nos[0].estado = 'ativo';
  assert.equal(cenaDe(vazio).parada, false, 'orquestrador planejando não é fábrica parada');
  assert.equal(cenaDe({ grafo: null }).agentes.length, 0);
  assert.equal(cenaDe(buildCom3Devs(), null, (k, v) => `${k}:${v?.n}`).legenda, 'fab.leg.construindo:3', 'legenda no idioma da tela');
});

// ---------- camada ----------
const t = (chave, vars = {}) => (TEXTOS.en[chave] ?? chave).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

test('camada: a ação aparece no idioma da tela', () => {
  assert.equal(textoDaAcao({ tipo: 'rodar', texto: 'Rodar npm test' }, t), 'Run npm test');
  assert.equal(textoDaAcao({ tipo: 'editar', texto: 'Editar src/a.js' }, t), 'Edit src/a.js');
  for (const [k, texto_] of Object.entries(GENERICAS)) assert.equal(textoDaAcao({ tipo: 'rodar', texto: texto_ }, t), TEXTOS.en[`fab.acao0.${k}`], k);
  assert.equal(textoDaAcao(null, t), '');
  assert.deepEqual([45000, 12 * 60000 + 5000, 125 * 60000, NaN, -1].map(duracao), ['45 s', '12 min', '2 h 05 min', '', '']);
});

test('camada: o balão troca no máximo a cada 2 s e fica com o texto mais novo (A1: até 3 s)', () => {
  let agora = 0; const fila = []; const vistos = [];
  const b = criarTrocador((x) => vistos.push([agora, x]), { agora: () => agora, em: (f, ms) => fila.push({ f, em: agora + ms }), cancelar: () => fila.splice(0) });
  const ate = (ms) => { for (agora = ms; fila[0]?.em <= agora;) fila.shift().f(); };
  b.definir('a'); ate(500); b.definir('b'); ate(900); b.definir('c');
  assert.deepEqual(vistos, [[0, 'a']], 'o primeiro é imediato, os outros esperam');
  ate(2000); assert.deepEqual(vistos.at(-1), [2000, 'c'], '"b" foi substituído antes de aparecer');
  ate(5000); b.definir('d'); assert.deepEqual(vistos.at(-1), [5000, 'd']);
  ate(5100); b.definir('e'); ate(5200); b.definir('d'); ate(7500);
  assert.equal(vistos.length, 3, 'voltou ao que já mostrava: não troca');
  ate(7600); b.definir(''); assert.deepEqual(vistos.at(-1), [7600, ''], 'sem ação o balão some');
});

test('camada: no toque, o boneco mais perto dentro da folga; com o mouse, só o que está sob o ponto', () => {
  const pos = { 'dev-1': { x: 100, y: 100, visivel: true }, 'dev-2': { x: 140, y: 100, visivel: true }, 'dev-3': { x: 101, y: 100, visivel: false } };
  const palco = { alvo: (x, y) => (Math.hypot(x - 100, y - 110) < 8 ? 'dev-1' : null), projetar: (c) => pos[c] || null };
  const perto = (x, y, folga) => alvoPerto(palco, Object.keys(pos), x, y, folga);
  assert.equal(perto(100, 112, 0), 'dev-1'); assert.equal(perto(118, 110, 0), null);
  assert.equal(perto(118, 110, 28), 'dev-1'); assert.equal(perto(125, 140, 28), 'dev-2'); assert.equal(perto(300, 300, 28), null);
});

// ---------- página ----------
const PUBLICO = new URL('../plugin/estudio/public/', import.meta.url);
const ler = (arq) => readFileSync(new URL(arq, PUBLICO), 'utf8');

test('A7: a página carrega só a alternância; three só entra pelo palco, depois do import dinâmico', () => {
  const pagina = paginaComModulos(fileURLToPath(new URL('index.html', PUBLICO)), fileURLToPath(PUBLICO), 'mod');
  assert.ok(pagina.includes('src="mod/fabrica.js"'));
  assert.ok(!/fabrica\/|vendor\/three/.test(pagina), 'nada da pasta fabrica/ na página');
  const alternancia = ler('mod/fabrica.js');
  assert.ok(!/vendor\/three|from 'three'|^import /m.test(alternancia));
  assert.ok(alternancia.includes('await import('));
  for (const arq of ['cena.js', 'camada.js', 'textos.js', 'index.js']) assert.ok(!/from '[^.]/.test(ler(`fabrica/${arq}`)), `${arq} só importa módulos locais`);
});

test('textos da tela: entram no I18N sem repetir chave, e a alternância fala os três idiomas', () => {
  const win = { dispatchEvent() {} };
  const ctx = { window: win, document: { documentElement: {}, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} }, CustomEvent: class {} };
  vm.runInNewContext(ler('i18n.js'), ctx);
  win.I18N.somar(vm.runInNewContext(`(${/I18N\.somar\((\{[\s\S]*?\n {2}\})\);/.exec(ler('mod/fabrica.js'))[1]})`));
  win.I18N.somar(TEXTOS);
  for (const [i, aviso] of [['pt', 'A fábrica precisa de WebGL; mostrando o fluxo.'], ['en', 'The factory needs WebGL; showing the flow.'], ['es', 'La fábrica necesita WebGL; mostrando el flujo.']]) { win.I18N.mudar(i); assert.equal(win.I18N.t('fab.semWebgl'), aviso); }
  win.I18N.mudar('pt');
  const usadas = ['mod/fabrica.js', 'fabrica/camada.js', 'fabrica/cena.js'].flatMap((a) => [...ler(a).matchAll(/'(fab\.[\w.]+)'/g)].map((m) => m[1]));
  for (const k of usadas) assert.notEqual(win.I18N.t(k), k, k);
});

test('textos: mesmas chaves nos três idiomas, e as estações e ações existem', () => {
  const chaves = Object.keys(TEXTOS.pt).sort();
  for (const i of ['en', 'es']) assert.deepEqual(Object.keys(TEXTOS[i]).sort(), chaves, i);
  for (const e of ESTACOES) assert.ok(TEXTOS.pt[`fab.estacao.${e}`], e);
  for (const g of Object.keys(GENERICAS)) assert.equal(TEXTOS.pt[`fab.acao0.${g}`], GENERICAS[g], g);
});

// ---------- sala de jogos (f13) ----------
const vagas = (m) => Object.fromEntries([...m].map(([k, v]) => [k, v]));

test('sala de jogos: quem chega completa a dupla antes de abrir outra mesa; do 7º em diante é torcida', () => {
  assert.deepEqual(vagas(salaDeJogos(new Map(), ['a', 'b', 'c'])), { a: 0, b: 1, c: 2 });
  const m = salaDeJogos(new Map(), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  assert.deepEqual(vagas(m), { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7 });
});

test('sala de jogos: a vaga é estável; quem chega depois fecha a dupla de quem ficou sozinho', () => {
  const antes = new Map([['a', 0], ['b', 1], ['c', 2]]);
  // b voltou a trabalhar: a fica sozinho na sinuca, c sozinho no ping-pong. Dois sozinhos viram dupla.
  assert.deepEqual(vagas(salaDeJogos(antes, ['a', 'c'])), { a: 0, c: 1 });
  // Quem chega completa a mesa de quem está sozinho, sem tirar ninguém do lugar.
  assert.deepEqual(vagas(salaDeJogos(new Map([['a', 0], ['c', 2], ['d', 3]]), ['a', 'c', 'd', 'e'])), { a: 0, c: 2, d: 3, e: 1 });
  // Abriu vaga na mesa: a torcida entra.
  assert.deepEqual(vagas(salaDeJogos(new Map([['a', 0], ['c', 2], ['d', 3], ['e', 4], ['f', 5], ['g', 6]]), ['a', 'c', 'd', 'e', 'f', 'g'])), { a: 0, c: 2, d: 3, e: 4, f: 5, g: 1 });
  // Mesa vazia com gente na torcida: a torcida desce e forma dupla.
  assert.deepEqual(vagas(salaDeJogos(new Map([['a', 0], ['b', 1], ['g', 6], ['h', 7]]), ['a', 'b', 'g', 'h'])), { a: 0, b: 1, g: 2, h: 3 });
});

const naSala = (c, k) => de(c, k).sala;
/** A mesma demanda da reprovação, mas já depois da revisão (no E2E): quem entregou pode ir jogar. */
const revisada = () => { const e = reprovacaoComGaps(); e.grafo.estagio = 'e2e'; return e; };
test('sala de jogos: quem entregou com a demanda viva vai jogar; falhou, bloqueado, esperando, orquestrador e hub ficam', () => {
  const e = revisada(); // dev-1 e dev-3 ok, dev-2 ativo (gaps), reviewer reprovado, hub ok
  const c = cenaDe(e);
  assert.deepEqual(naSala(c, 'dev-1'), { n: 0, jogo: 'sinuca', lado: 0 });
  assert.deepEqual(naSala(c, 'dev-3'), { n: 1, jogo: 'sinuca', lado: 1 });
  for (const k of ['dev-2', 'reviewer', 'hub', 'orq']) assert.equal(naSala(c, k), undefined, k);
  assert.equal(lugarDoAgente(de(c, 'dev-1')), 'jogos:0'); assert.equal(lugarDoAgente(de(c, 'dev-2')), 'build:1');
  assert.equal(de(c, 'dev-1').estacao, 'build', 'a casa continua sendo a bancada'); assert.equal(c.estacoes.find((x) => x.id === 'build').assentos, 3, 'a bancada de quem foi jogar continua');
  assert.equal(c.estacoes.find((x) => x.id === 'jogos').assentos, 2);
  for (const st of ['bloqueado', 'erro', 'atencao']) assert.equal(naSala(cenaDe(mudar(revisada(), 'dev-1', { estado: st })), 'dev-1'), undefined, st);
  // Reviewer, tester e document seguem a mesma regra; o orquestrador e o hub, que também ficam "ok", não.
  const ap = aguardandoAprovacao(); const ca = cenaDe(ap);
  assert.deepEqual(['dev-1', 'dev-2', 'dev-3', 'reviewer', 'tester', 'document'].map((k) => naSala(ca, k)?.jogo), ['sinuca', 'sinuca', 'pingpong', 'pingpong', 'toto', 'toto']);
  assert.equal(naSala(ca, 'hub'), undefined); assert.equal(naSala(ca, 'orq'), undefined);
});

test('sala de jogos: as vagas seguem estáveis de uma cena para a outra; quem volta a trabalhar volta à bancada', () => {
  const a = cenaDe(revisada());
  const e = revisada(); mudar(e, 'dev-2', { estado: 'ok' });
  const b = cenaDe(e, a);
  assert.deepEqual(['dev-1', 'dev-3', 'dev-2'].map((k) => naSala(b, k).n), [0, 1, 2]);
  const volta = revisada(); mudar(mudar(volta, 'dev-2', { estado: 'ok' }), 'dev-1', { estado: 'ativo', run: 'build-3' });
  const c = cenaDe(volta, b);
  assert.equal(naSala(c, 'dev-1'), undefined); assert.equal(lugarDoAgente(de(c, 'dev-1')), 'build:0');
  assert.deepEqual(['dev-3', 'dev-2'].map((k) => naSala(c, k).n), [1, 0], 'dois sozinhos viram dupla: quem está na mesa de trás vai até o outro');
});

test('sala de jogos: demanda concluída, entregue ou cancelada manda todos os quatro papéis embora, até quem estava na mesa', () => {
  for (const fim of [{ estado: 'concluido', estagio: 'fim' }, { estado: 'aguardando_aprovacao', entrega: { pr: 1 } }, { estado: 'cancelado' }]) {
    const e = reprovacaoComGaps(); Object.assign(e.grafo, fim);
    const c = cenaDe(e);
    for (const k of ['dev-1', 'dev-2', 'dev-3', 'reviewer']) { assert.equal(de(c, k).foi, true, `${fim.estado}: ${k}`); assert.equal(de(c, k).sala, undefined); assert.equal(lugarDoAgente(de(c, k)), null); }
    for (const k of ['orq', 'hub']) assert.equal('foi' in de(c, k), false, `${fim.estado}: ${k} fica`);
  }
  for (const viva of ['rodando', 'bloqueado', 'esgotado', 'aguardando_aprovacao']) {
    const e = reprovacaoComGaps(); e.grafo.estado = viva;
    assert.equal(de(cenaDe(e), 'dev-2').foi, undefined, viva);
  }
});

test('F4: a torcida não tem buracos; sala cheia transborda para o banco da espera, e o resto fica na mesa com o ✓', () => {
  // Buraco na torcida (7 saiu): quem está atrás chega para a frente, na ordem.
  assert.deepEqual(vagas(salaDeJogos(new Map([['a', 0], ['b', 1], ['c', 2], ['d', 3], ['e', 4], ['f', 5], ['g', 6], ['h', 7], ['i', 8]]), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'i'])), { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, i: 7 });
  assert.equal(VAGAS_SALA, 14);
  for (const total of [19, 25]) {
    const e = buildCom3Devs(); e.grafo.estagio = 'e2e'; e.grafo.nos = [...e.grafo.nos.filter((n) => n.papel !== 'dev'), ...Array.from({ length: total }, (_, i) => ({ ...e.grafo.nos[1], id: `dev-${i + 1}`, estado: 'ok', acao: null }))];
    const c = cenaDe(e); const lugares = c.agentes.filter((a) => a.papel === 'dev').map(lugarDoAgente);
    const naSala = lugares.filter((l) => l.startsWith('jogos:')); const noBanco = lugares.filter((l) => l.startsWith('espera:')); const naMesa = lugares.filter((l) => l.startsWith('build:'));
    assert.equal(naSala.length, 14, `${total}: sala cheia`); assert.equal(noBanco.length, Math.min(8, total - 14), `${total}: banco`); assert.equal(naMesa.length, Math.max(0, total - 22), `${total}: resto na mesa`);
    assert.equal(new Set(lugares).size, total, 'ninguém no mesmo lugar');
    assert.equal(c.estacoes.find((x) => x.id === 'jogos').assentos, 14, 'a sala nunca pede mais lugares do que tem');
    for (const a of c.agentes.filter((x) => x.papel === 'dev' && lugarDoAgente(x).startsWith('build:'))) assert.equal(a.status, 'entregou');
  }
});

test('legenda: com a fábrica parando, enquanto alguém ainda vai embora ela diz quantos saem; só depois diz "fábrica parada"', () => {
  const pt = (k, v = {}) => (TEXTOS.pt[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const parada = { parada: true, legenda: 'fábrica parada' };
  assert.equal(fraseDaLegenda(parada, 3, pt), '3 indo embora');
  assert.equal(fraseDaLegenda(parada, 0, pt), 'fábrica parada');
  assert.equal(fraseDaLegenda({ parada: false, legenda: '1 documentando' }, 2, pt), '1 documentando', 'fábrica viva: a legenda de sempre');
  for (const i of ['pt', 'en', 'es']) assert.ok(TEXTOS[i]['fab.leg.saindo'].includes('{n}'), i);
});

test('dev espera o veredito: entregou no build ou com a demanda em review fica na mesa, "aguardando revisão"; só depois da revisão vai jogar', () => {
  for (const estagio of ['build', 'review']) {
    const e = reprovacaoComGaps(); e.grafo.estagio = estagio; mudar(e, 'reviewer', { estado: 'ativo' });
    const c = cenaDe(e);
    for (const k of ['dev-1', 'dev-3']) { assert.equal(de(c, k).status, 'aguardando_revisao', `${estagio}: ${k}`); assert.equal(naSala(c, k), undefined); assert.equal(lugarDoAgente(de(c, k)), `build:${k === 'dev-1' ? 0 : 2}`); }
    assert.match(c.legenda, /2 aguardando revisão/, estagio);
  }
  // Revisão aprovada (o estágio passou de review) ou demanda concluída: entregou, e vai à sala.
  for (const estagio of ['e2e', 'document', 'aprovar']) { const e = reprovacaoComGaps(); e.grafo.estagio = estagio; assert.equal(de(cenaDe(e), 'dev-1').status, 'entregou', estagio); assert.ok(naSala(cenaDe(e), 'dev-1'), estagio); }
  // Sem revisão no pipeline, basta o build passar.
  const sem = reprovacaoComGaps(); Object.assign(sem.grafo, { estagios: ['build', 'aprovar'], estagio: 'aprovar' }); assert.equal(de(cenaDe(sem), 'dev-1').status, 'entregou');
  const semNoBuild = reprovacaoComGaps(); Object.assign(semNoBuild.grafo, { estagios: ['build', 'aprovar'], estagio: 'build' }); assert.equal(de(cenaDe(semNoBuild), 'dev-1').status, 'aguardando_revisao', 'sem revisão, ainda no build: espera');
  // Reviewer, tester e document não esperam ninguém: o estágio deles passou, vão jogar.
  const ap = aguardandoAprovacao(); assert.ok(['reviewer', 'tester', 'document'].every((k) => de(cenaDe(ap), k).status === 'entregou' && naSala(cenaDe(ap), k)));
  // Textos nos três idiomas.
  for (const i of ['pt', 'en', 'es']) for (const k of ['fab.status.aguardando_revisao', 'fab.leg.aguardandoRevisao']) assert.ok(TEXTOS[i][k], `${i}: ${k}`);
  assert.equal(TEXTOS.pt['fab.status.aguardando_revisao'], 'aguardando revisão');
});

test('F5: cada função exportada da camada leva o próprio comentário logo acima (duracao e fraseDaLegenda)', () => {
  const src = ler('fabrica/camada.js').replace(/\r\n/g, '\n');
  assert.match(src, /\/\*\* "45 s", "12 min", "2 h 05 min"\. \*\/\nexport function duracao/);
  assert.match(src, /só aparece depois que o último passa pela porta\.\n \*\/\nexport function fraseDaLegenda/);
  assert.doesNotMatch(src, /\*\/\n\/\*\*/, 'nenhum comentário órfão colado em outro');
});

test('F6: o leitor de tela ouve a primeira contagem de quem sai e o "fábrica parada", não cada número', () => {
  const pt = (k, v = {}) => (TEXTOS.pt[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const viva = criarLegendaViva(pt); const parada = { parada: true, legenda: 'fábrica parada' };
  assert.deepEqual(viva({ parada: false, legenda: '1 documentando' }, 0), { texto: '1 documentando', anunciar: true, adiar: false });
  assert.deepEqual(viva(parada, 3), { texto: '3 indo embora', anunciar: true, adiar: false });
  assert.deepEqual(viva(parada, 2), { texto: '2 indo embora', anunciar: false, adiar: false });
  assert.deepEqual(viva(parada, 1), { texto: '1 indo embora', anunciar: false, adiar: false });
  // F9: saindo do silêncio, a região volta a polite primeiro e a frase só é escrita no quadro seguinte (senão o leitor perde).
  assert.deepEqual(viva(parada, 0), { texto: 'fábrica parada', anunciar: true, adiar: true });
  assert.deepEqual(viva(parada, 0), { texto: 'fábrica parada', anunciar: true, adiar: false });
  const src = ler('fabrica/camada.js'); assert.match(src, /setAttribute\('aria-live', [^)]*anunciar/); assert.match(src, /if \(adiar\) \{ globalThis\.requestAnimationFrame\?\.\(pintarLegenda\); return; \}/, 'o próximo quadro vem mesmo com a fábrica parada');
});

test('F8: com a demanda concluída (ou entregue), o dev que entregou fica "entregou", mesmo saindo do review', () => {
  for (const fim of [{ estado: 'concluido', estagio: 'fim' }, { estado: 'aguardando_aprovacao', estagio: 'review', entrega: { pr: 1 } }, { estado: 'cancelado', estagio: 'review' }]) {
    const e = reprovacaoComGaps(); Object.assign(e.grafo, fim);
    assert.equal(de(cenaDe(e), 'dev-1').status, 'entregou', fim.estado);
  }
});
