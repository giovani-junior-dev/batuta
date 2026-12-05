// Execução de cada estágio. Devolve { resultado: 'pass'|'fail'|'erro', motivo, gaps?, run, detalhes }.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { rodarAgente } from './worker.mjs';
import { estudioDoProjeto, rodarAgenteTui } from './worker-tui.mjs';
import { adiamentos, commitar, ehDocumento, foraDaBranch, garantirWorktree, head, integrar, sincronizar, voltarPara } from './git.mjs';
import { promptDev, promptDocument, promptLente, promptReviewer, promptTester } from './prompts.mjs';
import { agora, anexarJsonl, lerJson } from './util.mjs';
import { gerarCronograma } from './cronograma.mjs';
import { prepararWorktree, raizWorktrees } from './worktrees.mjs';
import { encerrarProcessosEm } from './processos.mjs';
import { origensPermitidas } from './acp.mjs';
import { familiaDaFalha, limparForaDoAr, marcarForaDoAr, modeloDe, motorDe, motorForaDoAr, motorReserva } from './motores.mjs';
import { alertar } from './alertas.mjs';
import { evento, lerTeam } from './pipeline.mjs';
import { abrirTroca, avisarTroca, avisarVolta, esforcoAjustado } from './troca-motor.mjs';
import { protegidosDaBranch } from './freios.mjs';
import { lerVisao } from './visao.mjs';
import { empacotarEvidencias } from './evidencias.mjs';
import { aplicarPassagem, marcarInicio, runsInterrompidos } from './passagem.mjs';
import { guardarLicoes, licoesDaDemanda } from './licoes.mjs';
import { consolidar, deveEnxamear, escolhaAutomatica, falhasDe, gapsDe, gravarSugestoes, itensDe, lentesDoEnxame, limparTexto, mascararGap, MAX_SUGESTOES, motorDaLente, motorDoReviewer, motoresDisponiveis, motoresDoBuild, motorUsado, tamanhoDoDiff } from './revisao.mjs';
import { anexarGaps, conferirRodada, deltaDe, gapGenerico, gravarRevisao, gravarRubrica, itemDoGap, lerRevisao, rubricaDe } from './rodadas.mjs';

export const caminhos = (repo, slug) => {
  const wtBase = join(raizWorktrees(repo), slug);
  return {
    spec: join(repo, 'specs', slug, 'SPEC.md'),
    tarefasDir: join(repo, 'specs', slug, 'tarefas'),
    orientacao: join(repo, 'specs', slug, 'orientacao.md'),
    runs: join(repo, 'specs', slug, 'runs'),
    wtBase,
    integracao: join(wtBase, 'integracao'),
    dev: (n) => join(wtBase, `dev-${n}`),
    branchDev: (n) => `feat/${slug}--dev-${n}`,
  };
};

export function lerTarefas(repo, slug) {
  const dir = caminhos(repo, slug).tarefasDir;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^dev-\d+\.md$/.test(f)).map((f) => {
    const n = Number(f.match(/\d+/)[0]);
    const texto = readFileSync(join(dir, f), 'utf8');
    const resumo = (texto.split('\n').find((l) => l.trim()) || f).replace(/^#+\s*/, '').slice(0, 160);
    return { n, texto, resumo };
  }).sort((a, b) => a.n - b.n);
}

async function emLotes(itens, limite, fn) {
  const out = [];
  for (let i = 0; i < itens.length; i += limite) out.push(...await Promise.all(itens.slice(i, i + limite).map(fn)));
  return out;
}

// Linhas que dizem o que falhou (nome do teste, erro do compilador, assert), em qualquer ponto da saída.
const LINHA_DE_FALHA = /(^|\s)(error|erro|FAILED|FAIL|failed|panicked|assert\w*|Diff in)\b|^---- .* ----$|^failures:/i;

/** Saída do verify para o gap: as linhas de falha (até 40) + as últimas 30. A saída inteira vai para `log`. */
export function resumirSaida(texto, log) {
  const linhas = texto.trim().split('\n');
  if (log) { try { mkdirSync(dirname(log), { recursive: true }); writeFileSync(log, texto); } catch { /* sem log, segue */ } }
  const fim = linhas.slice(-30);
  const falhas = linhas.slice(0, linhas.length - fim.length).filter((l) => LINHA_DE_FALHA.test(l)).slice(0, 40);
  const partes = falhas.length ? ['[linhas de falha]', ...falhas, '[fim da saída]', ...fim] : fim;
  if (log) partes.push(`[saída completa: ${log}]`);
  return partes.join('\n');
}

export function rodarVerify(cwd, verify, log) {
  if (!verify?.cmd) return { status: 'sem_verify' };
  const r = spawnSync(verify.cmd, { cwd, shell: true, encoding: 'utf8', timeout: (verify.timeout_s || 600) * 1000, windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
  const saida = resumirSaida(`${r.stdout || ''}\n${r.stderr || ''}`, log);
  if (r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGTERM') return { status: 'timeout', saida };
  return { status: r.status === 0 ? 'pass' : 'fail', codigo: r.status, saida };
}

const ERROS_INFRA = /nao abriu sessao|caiu|nao retomou|tempo_maximo|api do modelo|^infra:/;
// Cada execução de estágio tem pasta própria: build-2, build-2b, build-2c... (retomar não reaproveita resultado velho).
export function novoRun(c, estagio, tentativa) {
  const base = `${estagio}-${tentativa}`;
  if (!existsSync(join(c.runs, base))) return base;
  for (const s of 'bcdefghijklmnopqrstuvwxyz') if (!existsSync(join(c.runs, base + s))) return base + s;
  return `${base}-${Date.now()}`;
}
const runDirDe = (c, run, nome) => join(c.runs, run, nome);
// Motor, modelo, reservas e esforço do papel (team.json → motores, modelos). Ver motores.mjs.
// Executor: TUI real no Estúdio (visível) quando ele está no ar, senão ACP. team.json → execucao: auto | tui | acp.
// Motor reserva (team.json → motores.reserva): se a API do motor do papel falhar (cota esgotada, 429, 5xx) mesmo
// depois das tentativas, a mesma tarefa roda de novo no reserva, numa sessão nova, com o modelo e o esforço do papel
// nesse motor (modelos.<reserva>.<papel> ou .padrao; esforco.<papel> ou .padrao), lidos do team.json da hora. O motor e
// a família do modelo ficam "fora do ar" até o reset da cota (ou 30 min): as próximas sessões nessa família já abrem
// no reserva. A troca e a volta ao principal avisam uma vez cada (troca-motor.mjs).
const FALHA_DE_API = /api do modelo falhou/;
/** Modelos e esforço do team.json de agora (o dono pode ter mudado no meio do estágio); motores ficam os do estágio. */
function teamAtual(repo, team) {
  try { const t = lerTeam(repo); return { ...team, modelos: t.modelos, esforco: t.esforco }; } catch { return team; }
}
function noReserva(team, o, reserva) {
  const m = modeloDe({ ...team, motores: { ...(team.motores || {}), [o.papel]: reserva } }, o.papel);
  return { ...o, motor: reserva, modelo: m.modelo, reservas: m.reservas, esforco: m.esforco };
}
/**
 * Roda no reserva e, se esta troca abriu o episódio, avisa assim que a sessão disser o esforço aplicado (ou ao fim).
 */
async function rodarNoReserva(repo, team, o, alvo, motivo, familia, passagem) {
  anexarJsonl(join(o.runDir, 'eventos.jsonl'), { tipo: 'reserva', de: o.motor || 'agy', para: alvo.motor, modelo: alvo.modelo || null, motivo });
  const dados = abrirTroca(repo, o, alvo, motivo, familia);
  const sessao = executarNoMotor(repo, team, aplicarPassagem(alvo, passagem));
  if (!dados) return sessao;
  let fim = false;
  sessao.then(() => { fim = true; }, () => { fim = true; });
  let esf;
  for (let n = 0; n < 240 && !fim && (esf = esforcoAjustado(o.runDir)) === undefined; n++) await new Promise((r) => setTimeout(r, 250));
  if (esf === undefined) esf = esforcoAjustado(o.runDir);
  await avisarTroca(repo, o.runDir, dados, esf || null);
  return sessao;
}
// Passagem de bastão: toda sessão que continua a tarefa de outra recebe o resumo do que já foi feito. "o.anteriores" são
// os runs que falharam antes deste (executarComRepeticao) e "o.motivoAnterior", o porquê.
async function executar(repo, team, o) {
  o = marcarInicio(o);
  // Sem queda neste estágio, valem os runs que ficaram interrompidos antes da retomada.
  const anteriores = o.anteriores?.length ? o.anteriores : runsInterrompidos(o.runDir);
  const reserva = motorReserva(team);
  const motor = o.motor || 'agy';
  let r;
  const fora = reserva && reserva !== motor ? motorForaDoAr(repo, motor, o.modelo, teamAtual(repo, team)) : null;
  if (fora) {
    const motivo = `${motor} fora do ar (${fora.motivo || 'cota/API'}); indo direto ao reserva`;
    r = await rodarNoReserva(repo, team, o, noReserva(teamAtual(repo, team), o, reserva), motivo, fora.familia, { runs: anteriores, motivo: o.motivoAnterior || `${motor} fora do ar (cota ou API)` });
  } else {
    r = await executarNoMotor(repo, team, aplicarPassagem(o, { runs: o.anteriores, motivo: o.motivoAnterior }));
    if (r.ok) {
      limparForaDoAr(repo, motor, o.modelo);
      await avisarVolta(repo, o, teamAtual(repo, team));
    } else if (!r.trocar && FALHA_DE_API.test(r.erro || '')) {
      // O modelo que falhou é o que rodou por último (o worker passa às reservas do modelo antes de desistir).
      // Sem modelo no sessao.json (o set_model foi recusado), rodou o padrão do ACP; sem nenhum dos dois, o pedido
      // (a marca nunca cai na família "*", que pararia o motor inteiro).
      let rodouModelo = o.modelo;
      try {
        const ses = lerJson(join(o.runDir, 'sessao.json'), null);
        if (ses) rodouModelo = ses.modelo || ses.modelo_padrao_acp || o.modelo;
      } catch { /* sessao.json ilegível: vale o pedido */ }
      const rodou = { ...o, modelo: rodouModelo };
      marcarForaDoAr(repo, motor, r.erro, r.cota?.reset_ms, { modelo: rodou.modelo, team: teamAtual(repo, team) });
      if (reserva && reserva !== motor) {
        r = await rodarNoReserva(repo, team, rodou, noReserva(teamAtual(repo, team), o, reserva), r.erro, familiaDaFalha(motor, rodou.modelo, r.erro), { runs: [...anteriores, o.runDir], motivo: `cota ou API: ${r.erro}` });
      } else if (r.cota) {
        const volta = r.cota.reset_ms ? new Date(Date.now() + r.cota.reset_ms).toISOString() : null;
        await alertar(o.runDir, 'cota', `${o.nome}: cota do ${motor} esgotada${volta ? ` (volta às ${volta})` : ''} e o time não tem motor reserva. Configure em Time → Motor reserva, ou troque o motor deste agente no painel.`);
      }
    }
  }
  // Troca pedida pelo dono no Estúdio (painel do agente → Trocar): a mesma tarefa, numa sessão nova, no motor/modelo escolhido.
  for (let n = 0; r.trocar && n < 5; n++) {
    const { motor: m, modelo } = r.trocar;
    const base = noReserva(teamAtual(repo, team), o, m);
    r = await executarNoMotor(repo, team, aplicarPassagem(modelo ? { ...base, modelo, reservas: [] } : base, { runs: [...anteriores, o.runDir], motivo: 'troca pedida pelo dono' }));
  }
  return r;
}
async function executarNoMotor(repo, team, o) {
  const modo = team.execucao || 'auto';
  // OpenCode roda por ACP; a TUI dele aparece no card pelo attach (Estúdio).
  if (modo !== 'acp' && o.motor !== 'opencode') {
    const est = await estudioDoProjeto(repo);
    if (est) return rodarAgenteTui(o, est);
    if (modo === 'tui') return { ok: false, erro: 'nao abriu sessao: execucao=tui mas o Estúdio não está no ar (agy-hub estudio --detach)' };
  }
  return rodarAgente(o);
}
const permBase = (repo, team) => ({ leitura: [repo], rede: team.rede_permitida });

// Falhas de infraestrutura que valem repetir o mesmo agente numa sessão nova: ele terminou sem resultado.json
// válido, caiu além do teto, travou, não retomou ou nem abriu. Fora daqui: api do modelo (já tem reserva e
// tentativas), tempo_maximo (tarefa grande demais: o orquestrador decide) e execucao=tui sem Estúdio (configuração).
const INFRA_REPETIVEL = /terminou sem resultado|caiu|nao retomou|travado|nao abriu sessao(?!: execucao=tui)/;
// Agente que terminou o turno sem resultado (fase "sem_resultado", não queda) repete no máximo isto. Recusa explícita de
// gravar (fase "recusa") não repete: é agente bloqueado, não infra.
const MAX_SEM_RESULTADO = 1;
/** Falha do agente que para o estágio (erro), em vez de virar gap de código. */
const paraEstagio = (r) => ERROS_INFRA.test(r.erro || '') || r.fase === 'recusa';

/**
 * Executa o agente e, se ele falhar por infra repetível, roda de novo numa pasta de run nova (estagio-tb, -tc...),
 * até team.max_repeticoes_infra vezes. `montar(run)` devolve as opções do executar() para aquele run.
 * Esgotou → { ok:false, erro:'infra: ...' } (o estágio vira bloqueado de infraestrutura, sem gastar tentativa de build).
 */
async function executarComRepeticao(repo, team, p, c, estagio, nome, runInicial, montar) {
  const max = Number.isInteger(team.max_repeticoes_infra) ? team.max_repeticoes_infra : 2;
  let run = runInicial;
  const anteriores = [];
  let motivoAnterior = null;
  let semResultado = 0;
  for (let k = 0; ; k++) {
    const o = { ...montar(run), base: p.branch, anteriores: [...anteriores], motivoAnterior };
    const r = await executar(repo, team, o);
    if (o.aoTerminar) o.aoTerminar(o.runDir);
    if (r.pelaResposta) evento(repo, { slug: p.slug, tipo: 'resultado_pela_resposta', estagio, agente: nome, tentativa: p.tentativa_build, run });
    if (r.ok || r.fase === 'recusa' || !INFRA_REPETIVEL.test(r.erro || '')) return { ...r, run, runDir: o.runDir };
    const info = { slug: p.slug, tipo: 'infra', estagio, agente: nome, tentativa: p.tentativa_build, repeticao: k + 1, run, motivo: r.erro, ...(r.fase ? { fase: r.fase } : {}) };
    evento(repo, info);
    if (r.fase === 'sem_resultado') semResultado++;
    if (k >= max || semResultado > MAX_SEM_RESULTADO) {
      await alertar(o.runDir, 'infra_esgotado', `${nome} falhou por infra ${k + 1}x (${r.erro}); estágio parado sem gastar tentativa de build`);
      return { ...r, ok: false, erro: `infra: ${nome} sem resultado depois de ${k + 1} execuções (${r.erro})`, run, runDir: o.runDir };
    }
    if (!anteriores.length) anteriores.push(...runsInterrompidos(o.runDir));
    anteriores.push(o.runDir);
    motivoAnterior = `queda: ${r.erro}`;
    run = novoRun(c, estagio, p.tentativa_build);
    anexarJsonl(join(o.runDir, 'eventos.jsonl'), { tipo: 'repeticao_infra', motivo: r.erro, proximo: run });
    await alertar(o.runDir, 'infra_repeticao', `${nome}: ${r.erro}; repetindo em ${run} (${k + 1}/${max})`);
  }
}

// ---------------------------------------------------------------- build
/** Reprovações (review, e2e, aprovação) seguidas desde o último recomeço do zero. Build que passa não zera. */
export function reprovacoesSeguidas(p) {
  let n = 0;
  for (const h of [...(p.historico || [])].reverse()) {
    if (p.refeito_em && h.estagio === 'build' && h.tentativa === p.refeito_em) break;
    if (h.estagio === 'build') continue;
    if (h.resultado === 'fail') n++; else if (h.resultado === 'pass') continue; else break;
  }
  return n;
}

export async function build(repo, p, team) {
  const c = caminhos(repo, p.slug);
  const inicio = agora();
  const t = p.tentativa_build;
  const tarefas = lerTarefas(repo, p.slug);
  if (!tarefas.length) return { resultado: 'erro', motivo: 'sem tarefas em specs/<slug>/tarefas/dev-N.md', inicio };
  const run = novoRun(c, 'build', t);
  const orientacao = existsSync(c.orientacao) ? readFileSync(c.orientacao, 'utf8') : '';
  const gaps = p.gaps_pendentes || [];
  const licoes = licoesDaDemanda(repo, p.slug, team);
  const comGap = new Set(gaps.map((g) => g.dono));
  // Na 1a tentativa (ou gap sem dono certo) todos rodam; depois, só os devs com correção pedida.
  // Jogar fora: reprovações seguidas desde o último recomeço → todos recomeçam do commit inicial da demanda.
  const refazer = !!p.commit_inicial && team.refazer_apos > 0 && reprovacoesSeguidas(p) >= team.refazer_apos;
  if (refazer) {
    voltarPara(c.integracao, p.commit_inicial);
    p.refeito_em = t;
    anexarJsonl(join(c.runs, 'eventos-hub.jsonl'), { t: agora(), tipo: 'refazer', tentativa: t, reprovacoes: team.refazer_apos });
  }
  const rodar = refazer || t === 1 || comGap.has('*') || !tarefas.some((x) => comGap.has(`dev-${x.n}`))
    ? tarefas : tarefas.filter((x) => comGap.has(`dev-${x.n}`));

  const res = await emLotes(rodar, team.max_paralelo, async (tar) => {
    const wt = c.dev(tar.n);
    const { criado } = garantirWorktree(repo, wt, c.branchDev(tar.n), p.branch);
    if (refazer && !criado) voltarPara(wt, p.commit_inicial);
    if (!criado && !sincronizar(wt, p.branch)) return { n: tar.n, falha: `conflito ao atualizar dev-${tar.n} com ${p.branch}` };
    const prep = prepararWorktree(repo, wt, team);
    if (!prep.ok) return { n: tar.n, ok: false, erro: `infra: ${prep.erro}` };
    encerrarProcessosEm(wt); // sobra de tentativa anterior segurando arquivos
    const r = await executarComRepeticao(repo, team, p, c, 'build', `dev-${tar.n}`, run, (rr) => {
      const runDir = runDirDe(c, rr, `dev-${tar.n}`);
      return {
        papel: 'dev', nome: `dev-${tar.n}`, cwd: wt, runDir, ptyId: `${p.slug}.${rr}.dev-${tar.n}`,
        prompt: promptDev({ slug: p.slug, n: tar.n, tentativa: t, wt, spec: c.spec, tarefa: tar.texto, gaps, orientacao, refazer, licoes, resultado: join(runDir, 'resultado.json') }),
        permissoes: { ...permBase(repo, team), escrita: [wt, runDir], mcp: team.mcp.dev || [] },
        watchdog: team.watchdog, ...modeloDe(team, 'dev'),
      };
    });
    return { n: tar.n, ...r };
  });

  const gapsNovos = [];
  for (const r of res) {
    if (r.falha) { gapsNovos.push({ dono: `dev-${r.n}`, descricao: r.falha }); continue; }
    if (!r.ok) {
      if (paraEstagio(r)) return { resultado: 'erro', motivo: `dev-${r.n}: ${r.erro}`, inicio, run };
      gapsNovos.push({ dono: `dev-${r.n}`, descricao: `entrega incompleta: ${r.erro}` });
      continue;
    }
    if (r.resultado.status === 'bloqueado') return { resultado: 'erro', motivo: `dev-${r.n} bloqueado: ${r.resultado.bloqueio || r.resultado.resumo}`, inicio, run };
  }

  // Commit + verify por dev, depois merge na integração.
  const detalhes = [];
  const suspeitos = [];
  for (const r of res.filter((x) => x.ok && x.resultado?.status === 'ok')) {
    const wt = c.dev(r.n);
    const cm = commitar(wt, `feat(${p.slug}): dev-${r.n} tentativa ${t}`);
    const v = rodarVerify(wt, team.verify, join(r.runDir || runDirDe(c, run, `dev-${r.n}`), 'verify.log'));
    detalhes.push({ dev: `dev-${r.n}`, commit: cm.hash, arquivos: cm.arquivos, barrados: cm.barrados, verify: v.status });
    const adiados = team.barrar_adiamentos === false ? [] : adiamentos(wt, p.branch);
    if (adiados.length) gapsNovos.push({ dono: `dev-${r.n}`, descricao: `comentário de adiamento no código novo (faça agora o que ele adia, ou remova se não for preciso; não deixe para depois):\n${adiados.slice(0, 10).map((a) => `- ${a.arquivo}:${a.linha}  ${a.texto}`).join('\n')}` });
    if (cm.barrados.length) gapsNovos.push({ dono: `dev-${r.n}`, descricao: `arquivos proibidos no commit (segredo/dependência): ${cm.barrados.join(', ')} — remova-os da pasta` });
    if (v.status === 'timeout') return { resultado: 'erro', motivo: `verify estourou ${team.verify.timeout_s}s no dev-${r.n}`, inicio, run, detalhes };
    // Verify isolado é só indício: os testes de um dev podem depender dos arquivos de outro. Quem decide é o verify da integração.
    if (v.status === 'fail') suspeitos.push(`dev-${r.n}`);
  }
  if (gapsNovos.length) return { resultado: 'fail', motivo: `${gapsNovos.length} problema(s) no build`, gaps: gapsNovos, inicio, run, detalhes };

  for (const tar of tarefas) {
    const m = integrar(c.integracao, c.branchDev(tar.n), `merge dev-${tar.n} (${p.slug}, tentativa ${t})`);
    if (!m.ok) gapsNovos.push({ dono: `dev-${tar.n}`, descricao: `conflito de merge em: ${m.conflitos.join(', ')} — toque só nos seus arquivos` });
  }
  if (gapsNovos.length) return { resultado: 'fail', motivo: 'conflito ao integrar', gaps: gapsNovos, inicio, run, detalhes };

  const vi = rodarVerify(c.integracao, team.verify, join(runDirDe(c, run, 'integracao'), 'verify.log'));
  if (vi.status === 'timeout') return { resultado: 'erro', motivo: 'verify da integração estourou o tempo', inicio, run, detalhes };
  if (vi.status === 'fail') {
    const donos = suspeitos.length ? suspeitos : ['*'];
    return { resultado: 'fail', motivo: 'verify da integração falhou', gaps: donos.map((dono) => ({ dono, descricao: `verify falhou depois do merge (${team.verify.cmd}):\n${vi.saida}` })), inicio, run, detalhes };
  }
  return { resultado: 'pass', motivo: `${tarefas.length} dev(s) integrados; verify: ${vi.status}`, inicio, run, detalhes, motores: motoresDoBuild(c.runs, tarefas.map((x) => `dev-${x.n}`), team) };
}

// ---------------------------------------------------------------- review / e2e / document
// extra.nome: agente com id próprio no mesmo papel (lente); extra.run: run já escolhido; extra.pastaDividida: outros
// agentes usam a integração agora, e o fim desta sessão não encerra os processos deles.
async function agenteUnico(repo, p, team, papel, montarPrompt, extra = {}) {
  const c = caminhos(repo, p.slug);
  const inicio = agora();
  const t = p.tentativa_build;
  const nome = extra.nome || papel;
  const r = await executarComRepeticao(repo, team, p, c, p.estagio, nome, extra.run || novoRun(c, p.estagio, t), (rr) => {
    const runDir = runDirDe(c, rr, nome);
    return {
      papel, nome, cwd: c.integracao, runDir, ptyId: `${p.slug}.${rr}.${nome}`, pastaDividida: !!extra.pastaDividida,
      prompt: montarPrompt({ c, runDir, resultado: join(runDir, 'resultado.json') }),
      permissoes: { ...permBase(repo, team), escrita: [runDir, ...(extra.escrita || [])], mcp: team.mcp[papel] || [], ...(extra.rede ? { rede: extra.rede } : {}), ...(extra.origens ? { origens: extra.origens } : {}) },
      watchdog: team.watchdog, ...modeloDe(team, papel), aoTerminar: extra.aoTerminar,
    };
  });
  const run = r.run;
  if (!r.ok) return { resultado: paraEstagio(r) ? 'erro' : 'fail', motivo: `${nome}: ${r.erro}`, inicio, run, gaps: [] };
  if (r.resultado.status === 'bloqueado') return { resultado: 'erro', motivo: `${nome} bloqueado: ${r.resultado.bloqueio || r.resultado.resumo}`, inicio, run };
  return { r: r.resultado, inicio, run };
}

/**
 * Um revisor no motor escolhido pelo hub. O motor de sempre é o reserva, se não estiver em pausa: se o escolhido falhar
 * (API, não abre, cai, estoura o tempo), a revisão é refeita nele em vez de parar a demanda por causa de um motor que o
 * dono não pediu. O que não abre ou cai entra em pausa, para as próximas revisões não pagarem de novo.
 */
async function revisor(repo, p, team, motor, montarPrompt, extra) {
  const padrao = motorDe(team, 'reviewer');
  if (motor === padrao) return agenteUnico(repo, p, team, 'reviewer', montarPrompt, extra);
  const temReserva = !motorForaDoAr(repo, padrao, modeloDe(team, 'reviewer').modelo, team);
  const cruzado = { ...team, motores: { ...team.motores, reviewer: motor, ...(temReserva ? { reserva: padrao } : {}) } };
  const a = await agenteUnico(repo, p, cruzado, 'reviewer', montarPrompt, extra);
  if (a.r || a.resultado !== 'erro' || !temReserva || /bloqueado:|api do modelo/.test(a.motivo)) return a;
  if (!/tempo_maximo/.test(a.motivo)) marcarForaDoAr(repo, motor, a.motivo, null, { modelo: modeloDe(cruzado, 'reviewer').modelo, team: cruzado });
  return agenteUnico(repo, p, team, 'reviewer', montarPrompt, { ...extra, run: null });
}

/**
 * Revisão: conformidade sempre (agente `reviewer`); em demanda grande ou sensível, as lentes em paralelo (`reviewer-<lente>`).
 * Em rodadas (rodadas.mjs): a 1ª é completa e os gaps viram a checklist; da 2ª em diante só a conformidade roda, conferindo
 * a checklist e o delta desde a última rodada (a lente de segurança volta só se o delta tocar área protegida). Gap novo
 * fora do delta e sem critério em falha é rebaixado a sugestão. Reprovou na última rodada do teto: bloqueado, para o dono.
 */
export async function review(repo, p, team) {
  const c = caminhos(repo, p.slug);
  const solto = foraDaBranch(c.integracao, p.branch);
  if (solto) return { resultado: 'erro', motivo: solto, inicio: agora() };
  encerrarProcessosEm(c.integracao); // sobras de estágio anterior seguram arquivos (EPERM)
  const tarefas = lerTarefas(repo, p.slug);
  const devs = tarefas.map((t) => `dev-${t.n}`);
  const licoes = licoesDaDemanda(repo, p.slug, team);
  const commit_revisado = head(c.integracao);
  const doBuild = motoresDoBuild(c.runs, devs, team);
  const disponiveis = motoresDisponiveis(repo, team);
  const escolhido = motorDoReviewer(team, doBuild, disponiveis);
  const estadoRev = lerRevisao(repo, p.slug);
  const rodada = estadoRev.rodada + 1;
  // Re-review só com o delta legível (commit anterior ainda existe); sem ele, a rodada é completa.
  const delta = rodada > 1 && estadoRev.commit_revisado ? deltaDe(c.integracao, estadoRev.commit_revisado) : null;
  const reRevisao = !!delta;
  const desde = reRevisao ? estadoRev.commit_revisado : p.base;
  // Área protegida tocada (freios.mjs): enxame no automático e a lista no prompt de cada revisor.
  // Sem como comparar (git falhou), conta como tocado: o enxame roda (falha fechada).
  const doDiff = protegidosDaBranch(c.integracao, desde, 'HEAD', team, repo);
  const protegidos = doDiff || [];
  const tocaProtegido = doDiff === null || protegidos.length > 0;
  const lentes = reRevisao ? (tocaProtegido ? ['seguranca'] : [])
    : deveEnxamear(team, tamanhoDoDiff(c.integracao, p.base, p.slug), tocaProtegido) ? lentesDoEnxame(team) : [];
  const run = novoRun(c, p.estagio, p.tentativa_build);
  const dividida = lentes.length > 0;
  // A lente de arquitetura recebe a seção Arquitetura da visão (VISION.md do checkout principal, escrito pelo dono).
  const arquitetura = lentes.includes('arquitetura') ? lerVisao(repo)?.secoes?.arquitetura || '' : '';
  const checklist = estadoRev.checklist.filter((k) => k.estado !== 'feito');
  // Erro numa lente (disco, EPERM) vira resultado de infra dela: as outras são aguardadas antes de o estágio soltar a trava.
  const res = await emLotes([null, ...lentes].map((lente, i) => ({ lente, i })), Math.max(1, team.max_paralelo || 1), async ({ lente, i }) => {
    const nome = lente ? `reviewer-${lente}` : 'reviewer';
    const ficha = { nome, lente: lente || 'conformidade' };
    try {
      const a = await revisor(repo, p, team, motorDaLente(team, i, escolhido, disponiveis), ({ resultado }) => {
        const o = { slug: p.slug, wt: c.integracao, spec: c.spec, base: desde, tarefas, licoes, dividida, resultado, protegidos, arquitetura };
        return lente ? promptLente(lente, o) : promptReviewer({ ...o, base: p.base, rodada: reRevisao ? rodada : 1, desde: reRevisao ? desde : null, checklist });
      }, { nome, run, pastaDividida: dividida });
      return { ...a, ...ficha, motor: motorUsado(runDirDe(c, a.run, nome)) };
    } catch (e) { return { ...ficha, resultado: 'erro', motivo: `infra: ${nome}: ${e.message}`, inicio: agora(), run, motor: null }; }
  });
  if (dividida) encerrarProcessosEm(c.integracao); // sobras das lentes
  const a = res[0];
  // Lente que não entregou nunca aprova por omissão: a revisão inteira para (infra, ou agente bloqueado).
  const semResultado = res.find((x) => !x.r && (x.lente !== 'conformidade' || x.resultado === 'erro'));
  if (semResultado) return { resultado: 'erro', motivo: semResultado.motivo, inicio: a.inicio, run: semResultado.run };
  const motores = [...new Set(res.map((x) => x.motor).filter(Boolean))].sort();
  const fecho = { inicio: a.inicio, run: a.run, commit_revisado, motores };
  if (!a.r) return { ...fecho, resultado: a.resultado, motivo: a.motivo, gaps: a.gaps };
  if (escolhaAutomatica(team) && doBuild.includes(a.motor)) {
    anexarJsonl(join(runDirDe(c, a.run, 'reviewer'), 'eventos.jsonl'), { tipo: 'revisao_mesmo_motor', motor: a.motor });
    evento(repo, { slug: p.slug, tipo: 'revisao_mesmo_motor', estagio: 'review', tentativa: p.tentativa_build, run: a.run, motor: a.motor });
  }
  guardarLicoes(repo, team, a.r.licoes, { slug: p.slug, run: a.run, papel: 'reviewer' }, runDirDe(c, a.run, 'reviewer'));
  const itens = (a.r.itens || []).length;
  // Re-review: a checklist conferida e os gaps novos filtrados pelo delta; o rebaixado vira sugestão, com o motivo.
  // Rodada > 1 sem delta legível foi revisão completa: a checklist também é conferida, sem rebaixar nada.
  let conf = a.r;
  const completa = !reRevisao && rodada > 1 && estadoRev.checklist.length > 0;
  if (reRevisao || completa) {
    const f = conferirRodada(estadoRev, a.r, { delta, rodada, wt: c.integracao, completa });
    for (const x of f.rebaixados) evento(repo, { slug: p.slug, tipo: 'gap_rebaixado', estagio: 'review', rodada, run: a.run, dono: x.dono, texto: x.texto, evidencia: x.evidencia, motivo: x.motivo });
    conf = { ...a.r, gaps: f.gaps, veredito: f.gaps.length || falhasDe(a.r) ? 'reprovado' : 'aprovado', sugestoes: [...itensDe(a.r.sugestoes), ...f.rebaixados.map((x) => ({ texto: x.texto, evidencia: x.evidencia }))] };
  }
  let resultado; let motivo; let gaps = []; let sugestoes;
  if (lentes.length) {
    const cons = consolidar(res.map((x) => (x.lente === 'conformidade' ? { lente: x.lente, resultado: conf } : { lente: x.lente, resultado: x.r })), devs);
    const quem = res.map((x) => x.lente).join(', ');
    sugestoes = [...cons.sugestoes, ...(reRevisao ? sugestoesDe(conf).slice(MAX_SUGESTOES) : [])];
    gaps = cons.gaps;
    resultado = cons.aprovado ? 'pass' : 'fail';
    motivo = cons.aprovado ? `revisão aprovada (${itens} itens; lentes: ${quem})` : `revisão reprovada: ${gaps.length} gap(s)${cons.cortados ? ` e mais ${cons.cortados} além do limite, fora da lista` : ''} (lentes: ${quem})`;
  } else {
    sugestoes = sugestoesDe(conf);
    const falhas = falhasDe(conf);
    const meus = gapsDe(conf);
    if (conf.veredito === 'aprovado' && !falhas && !meus.length) { resultado = 'pass'; motivo = `revisão aprovada (${itens} itens)`; }
    else {
      gaps = (meus.length ? meus : [gapGenerico(conf)]).map((g) => mascararGap(g, devs));
      resultado = 'fail'; motivo = `revisão reprovada: ${gaps.length} gap(s)`;
    }
  }
  try { gravarSugestoes(repo, p.slug, a.run, sugestoes, { somar: rodada > 1 }); } catch (e) { evento(repo, { slug: p.slug, tipo: 'sugestoes', erro: e.message }); }
  // Checklist: todo gap sem item (rodada 1, lente, regressão, critério em falha sem detalhe) vira K; cada gap leva o id
  // do seu item para o prompt do dev.
  const comItem = () => gaps.map((g) => (g.item ? g : { ...g, item: itemDoGap(estadoRev, g) })).map(({ item, ...g }) => (item ? { ...g, item } : g));
  gaps = comItem();
  anexarGaps(estadoRev, gaps.filter((g) => !g.item), { origem: 'review', rodada });
  gaps = comItem();
  estadoRev.rodada = rodada;
  estadoRev.commit_revisado = commit_revisado;
  estadoRev.rubrica = rubricaDe(estadoRev, conf, sugestoes);
  try { gravarRevisao(repo, p.slug, estadoRev); gravarRubrica(repo, p.slug, estadoRev.rubrica); } catch (e) { evento(repo, { slug: p.slug, tipo: 'revisao', erro: e.message }); }
  const rodadaTxt = rodada > 1 ? ` · rodada ${rodada}` : '';
  if (resultado === 'pass') return { ...fecho, resultado, motivo: `${motivo}${rodadaTxt}` };
  const max = (Number.isInteger(team.revisao?.max_rodadas) && team.revisao.max_rodadas > 0 ? team.revisao.max_rodadas : 3) + (p.rodadas_extra || 0);
  if (rodada >= max) {
    const abertos = estadoRev.checklist.filter((k) => k.estado !== 'feito');
    return { ...fecho, resultado: 'fail', gaps, teto: { rodada, max, abertos: abertos.length }, motivo: `teto de rodadas de revisão (${max}): ${abertos.length} item(ns) aberto(s) na checklist (${abertos.slice(0, 8).map((k) => k.id).join(', ')}); a decisão é do dono` };
  }
  return { ...fecho, resultado, motivo: `${motivo}${rodadaTxt}`, gaps };
}

/** Sugestões de um resultado (texto ou objeto), limpas. */
function sugestoesDe(r) {
  return itensDe(r.sugestoes).map((s) => ({ lente: 'conformidade', texto: limparTexto(typeof s === 'string' ? s : s?.texto, 600), evidencia: limparTexto(s?.evidencia, 300) })).filter((s) => s.texto);
}

function matarArvore(proc) {
  if (!proc?.pid) return;
  if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* já saiu */ } }
  else { try { process.kill(-proc.pid, 'SIGTERM'); } catch { proc.kill(); } }
}

async function esperarHealth(url, timeoutS) {
  const fim = Date.now() + timeoutS * 1000;
  while (Date.now() < fim) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); if (r.status < 500) return true; } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

export async function e2e(repo, p, team) {
  const inicio = agora();
  if (!team.run?.cmd) return { resultado: 'erro', motivo: 'team.json sem "run" (como subir o app para o e2e)', inicio };
  const c = caminhos(repo, p.slug);
  const prep = prepararWorktree(repo, c.integracao, team);
  if (!prep.ok) return { resultado: 'erro', motivo: prep.erro, inicio };
  encerrarProcessosEm(c.integracao); // app de e2e anterior ou servidor esquecido ainda de pé
  const port = team.run.port || 8765;
  const cmd = team.run.cmd.replaceAll('{port}', String(port));
  const url = (team.run.health || `http://127.0.0.1:${port}/`).replaceAll('{port}', String(port));
  const app = spawn(cmd, { cwd: c.integracao, shell: true, stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' });
  try {
    if (!(await esperarHealth(url, team.run.timeout_s || 60))) return { resultado: 'erro', motivo: `app não respondeu em ${url} (cmd: ${cmd})`, inicio };
    const tarefas = lerTarefas(repo, p.slug);
    const a = await agenteUnico(repo, p, team, 'tester', ({ c: cc, resultado }) =>
      promptTester({ slug: p.slug, wt: cc.integracao, spec: cc.spec, url, criterios: 'seção "Critérios de aceite"', tarefas, licoes: licoesDaDemanda(repo, p.slug, team), resultado }),
      { origens: origensPermitidas([url]), aoTerminar: (runDir) => guardarPlaywright(c.integracao, runDir) });
    if (!a.r) return a;
    guardarLicoes(repo, team, a.r.licoes, { slug: p.slug, run: a.run, papel: 'tester' }, runDirDe(c, a.run, 'tester'));
    const falhas = (a.r.criterios || []).filter((x) => x.status === 'falha');
    if (a.r.veredito === 'aprovado' && !falhas.length) return { resultado: 'pass', motivo: `e2e ${a.r.placar || 'aprovado'}`, inicio: a.inicio, run: a.run };
    const gaps = (a.r.gaps || []).length ? a.r.gaps : falhas.map((f) => ({ dono: '*', descricao: `critério ${f.id} falhou: ${f.observado}` }));
    return { resultado: 'fail', motivo: `e2e reprovado ${a.r.placar || ''}`.trim(), gaps, inicio: a.inicio, run: a.run };
  } finally {
    matarArvore(app);
    encerrarProcessosEm(c.integracao); // filhos do app (next dev) que sobrevivem ao shell
    // Sobra (agente que nem rodou até o fim): vai para o último run do e2e.
    if (existsSync(join(c.integracao, '.playwright-mcp'))) {
      const ultimo = readdirSync(c.runs).filter((d) => d.startsWith(`e2e-${p.tentativa_build}`)).sort().pop();
      guardarPlaywright(c.integracao, join(c.runs, ultimo || `e2e-${p.tentativa_build}`, 'tester'));
    }
  }
}

/**
 * O Playwright MCP grava snapshots, vídeo (.webm) e trace em <cwd>/.playwright-mcp mesmo com --output-dir:
 * move para o run do tester (evidência), empacota o trace em trace.zip e deixa a integração limpa.
 */
function guardarPlaywright(cwd, runDir) {
  const pw = join(cwd, '.playwright-mcp');
  if (!existsSync(pw)) return;
  const destino = join(runDir, 'playwright-mcp');
  try {
    mkdirSync(runDir, { recursive: true });
    if (existsSync(destino)) rmSync(destino, { recursive: true, force: true });
    renameSync(pw, destino);
    empacotarEvidencias(destino);
  } catch { rmSync(pw, { recursive: true, force: true }); }
}

export async function documentar(repo, p, team) {
  const c = caminhos(repo, p.slug);
  const solto = foraDaBranch(c.integracao, p.branch);
  if (solto) return { resultado: 'erro', motivo: solto, inicio: agora() };
  encerrarProcessosEm(c.integracao); // sobras de estágio anterior seguram arquivos (EPERM)
  const a = await agenteUnico(repo, p, team, 'document', ({ c: cc, resultado }) =>
    promptDocument({ slug: p.slug, wt: cc.integracao, spec: cc.spec, base: p.base, runsDir: cc.runs, resultado }), { escrita: [join(c.integracao, 'docs')] });
  if (!a.r) return a;
  gerarCronograma(repo, join(c.integracao, 'docs', 'cronograma.md'));
  // Já revisado: daqui em diante só entra texto e imagem em docs/ (a entrega barra o resto).
  const cm = commitar(c.integracao, `docs(${p.slug}): progresso, decisões e cronograma`, { so: ehDocumento(c.integracao) });
  if (cm.fora.length) evento(repo, { slug: p.slug, tipo: 'sobra', estagio: 'document', arquivos: cm.fora.slice(0, 50) });
  return { resultado: 'pass', motivo: `documentação: ${cm.arquivos.join(', ') || 'sem mudanças'}${cm.fora.length ? `; fora do commit (só texto e imagem em docs/ entram depois da revisão): ${cm.fora.slice(0, 10).join(', ')}` : ''}`, inicio: a.inicio, run: a.run };
}

export const ESTAGIOS = { build, review, e2e, document: documentar };
