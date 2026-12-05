#!/usr/bin/env node
// CLI do hub do agy-sdlc. Toda saída é uma linha JSON (ver docs/CONTRATO.md).
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { doctor } from './lib/doctor.mjs';
import { branchAtual, ehCronograma, existeBranch, foraDaBranch, garantirWorktree, git, head, raizRepo, commitar } from './lib/git.mjs';
import { retomarDemanda } from './lib/retomar.mjs';
import { ADW, arqPipeline, criarPipeline, evento, lerPipeline, lerTeam, transicionar } from './lib/pipeline.mjs';
import { conferirOrigem } from './lib/config-origem.mjs';
import { ESTAGIOS, caminhos, lerTarefas, rodarVerify } from './lib/stages.mjs';
import { gerarCronograma } from './lib/cronograma.mjs';
import { agora, lerJson, lerJsonl, saida, slugValido } from './lib/util.mjs';
import { apagarAusente, assinatura, gravarAusente, horaDeRetomar, gravarAutonomia, lerAusente, lerAutonomia, lerTrava, modoAutonomia, pendencias, specAprovada } from './lib/ausente.mjs';
import { atualizarComBase, commitsDaBranch, faltaRevisar, gates, mergear, pontaDe, SEM_REVISAO, TOCA_PROTEGIDO } from './lib/entrega.mjs';
import { limparWorktrees, prepararWorktree } from './lib/worktrees.mjs';
import { alertar, listarAlertas } from './lib/alertas.mjs';
import { detectarProjeto } from './lib/detectar.mjs';
import { confiar as confiarProjeto } from './lib/confiados.mjs';
import { guardarLicoes, origemExterna } from './lib/licoes.mjs';
import { fecharSessoes, fusoDe, revisarLimites, arquivosDaSpec, barrarInicio, conferirBloqueios, duracao, estadoFreios, gravarParada, lerParada, lerPausa, limitesAtingidos, pausar, protegidosDaBranch, protegidosDe, protegidosTocados, retomarFreios, sobreposicao, usoDoDia, verificarBase } from './lib/freios.mjs';

const [cmd, ...resto] = process.argv.slice(2);
const flags = {};
const pos = [];
for (let i = 0; i < resto.length; i++) {
  if (resto[i].startsWith('--')) {
    const k = resto[i].slice(2);
    flags[k] = resto[i + 1] && !resto[i + 1].startsWith('--') ? resto[++i] : true;
  } else pos.push(resto[i]);
}

function repoAdotado() {
  const repo = raizRepo(flags.repo || process.cwd());
  if (!existsSync(join(repo, '.agy-sdlc', 'team.json'))) throw new Error(`projeto não adotado: falta ${join(repo, '.agy-sdlc', 'team.json')} (rode /agy-sdlc:adopt)`);
  return repo;
}

function exigirSlug(s) {
  if (!slugValido(s)) throw new Error(`slug inválido: "${s}" (use a-z, 0-9 e -)`);
  return s;
}

function trava(repo, slug) {
  const arq = join(repo, 'specs', slug, '.lock');
  // Trava viva = processo existe e é de depois do último boot (depois de desligar, o pid pode ter sido reusado).
  const t = lerTrava(arq);
  if (t?.vivo) throw new Error(`já existe um estágio rodando para "${slug}" (pid ${t.pid})`);
  writeFileSync(arq, JSON.stringify({ pid: process.pid, inicio: Date.now() }));
  return () => { try { unlinkSync(arq); } catch { /* ok */ } };
}

const comandos = {
  async doctor() {
    const r = doctor({ fix: !!flags.fix });
    saida(r, r.ok ? 0 : 1);
  },

  async adopt() {
    const repo = raizRepo(flags.repo || process.cwd());
    const { cpSync, readdirSync, statSync, appendFileSync } = await import('node:fs');
    const { dirname: dn, relative: rel } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const origem = join(dn(fileURLToPath(import.meta.url)), '..', 'templates', 'project');
    const criados = [];
    const pular = [];
    const andar = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? andar(join(dir, f)) : [join(dir, f)]));
    // Detecta como o projeto funciona (verify, run, base, worktrees fora do repo, preparo). Funciona em projeto novo e em andamento.
    const det = detectarProjeto(repo);
    if (flags.base) det.sugestao.pr_base = flags.base;
    if (flags.simular) {
      // Só mostra o que faria: nada é gravado.
      const criaria = andar(origem).map((a) => rel(origem, a)).filter((r) => !existsSync(join(repo, r)) && !(flags['ignorar-local'] && /^docs[\\/]/.test(r)));
      return saida({ ok: true, simulacao: true, repo, andamento: det.andamento, team_sugerido: det.sugestao, evidencias: det.evidencias, avisos: det.avisos, criaria });
    }
    // --ignorar-local (projeto em andamento): docs/*.md não são criados no worktree principal. O info/exclude vale para
    // todos os worktrees do repo; ignorá-los faria a documentação do agente document sumir do commit da demanda.
    // Quem cria e commita os docs é o document, na branch da demanda.
    const local = !!flags['ignorar-local'];
    const doTemplate = (r) => !(local && /^docs[\\/]/.test(r));
    for (const arq of andar(origem)) {
      const r = rel(origem, arq);
      if (!doTemplate(r)) continue;
      const dest = join(repo, r);
      if (existsSync(dest)) { pular.push(r); continue; }
      cpSync(arq, dest, { recursive: true });
      criados.push(r);
    }
    // team.json novo recebe a detecção; um que já existia não é tocado (só aparece a sugestão na saída).
    const team = lerJson(join(repo, '.agy-sdlc', 'team.json'));
    if (criados.includes(join('.agy-sdlc', 'team.json'))) {
      Object.assign(team, det.sugestao);
      writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team, null, 2) + '\n');
    }
    // --ignorar-local: ignora pelo .git/info/exclude (sem mudar nenhum arquivo versionado do projeto).
    const { git: gitCmd } = await import('./lib/git.mjs');
    const gi = flags['ignorar-local'] ? join(gitCmd(repo, ['rev-parse', '--git-common-dir']).replace(/^(?![A-Za-z]:|\/)/, `${repo}/`), 'info', 'exclude') : join(repo, '.gitignore');
    const { mkdirSync: mk } = await import('node:fs');
    mk(dn(gi), { recursive: true });
    const atual = existsSync(gi) ? readFileSync(gi, 'utf8') : '';
    const linhas = ['.agy-sdlc/wt/', '.agy-sdlc/eventos.jsonl', 'specs/*/runs/', 'specs/*/.lock', '.playwright-mcp/', '.agy-sdlc/estudio.json', '.agy-sdlc/estudio-servidor.json', '.agy-sdlc/estudio.log', '.agy-sdlc/ausente.json', '.agy-sdlc/orquestrador.json', '.agy-sdlc/preparados.json', '.agy-sdlc/imagens/', '.agy-sdlc/alertas.jsonl', '.agy-sdlc/navegador.json', '.agy-sdlc/navegador-porta.json', '.agy-sdlc/navegador-mcp.json', '.agy-sdlc/navegador-pedido.json', '.agy-sdlc/licoes.json', '.agy-sdlc/licoes.json.*', 'specs/*/sugestoes.json', 'specs/*/revisao.json', 'specs/*/rubrica-revisao.md', '.agy-sdlc/despertadores.json', '.agy-sdlc/batedor/', '.agy-sdlc/resumos/', '.agy-sdlc/intents-aprovados.json', '.agy-sdlc/intents-de-fora.json', ...(local ? ['.agy-sdlc/', '/intent/TEMPLATE.md', '/VISION.md'] : [])].filter((l) => !atual.split(/\r?\n/).includes(l));
    if (linhas.length) appendFileSync(gi, `${atual && !atual.endsWith('\n') ? '\n' : ''}# agy-sdlc\n${linhas.join('\n')}\n`);
    confiarProjeto(repo, 'adopt'); // adotar aqui é a decisão do dono: o hook passa a subir o Estúdio sozinho
    saida({ ok: true, repo, andamento: det.andamento, criados, ja_existiam: pular, ignorados_em: gi, gitignore: linhas, pr_base: team.pr_base, team, evidencias: det.evidencias, avisos: det.avisos, sugestao_nao_aplicada: criados.includes(join('.agy-sdlc', 'team.json')) ? null : det.sugestao, falta: [!team.verify?.cmd && 'verify.cmd', !team.run?.cmd && 'run.cmd (e2e)'].filter(Boolean) });
  },

  async init() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const adw = flags.adw || 'feature';
    if (!ADW[adw]) throw new Error(`adw inválido: ${adw} (${Object.keys(ADW).join(', ')})`);
    if (existsSync(arqPipeline(repo, slug))) return saida({ ok: false, erro: `demanda "${slug}" já iniciada`, pipeline: lerPipeline(repo, slug) }, 1);
    const c = caminhos(repo, slug);
    if (!existsSync(c.spec)) throw new Error(`falta a SPEC: ${c.spec}`);
    const tarefas = lerTarefas(repo, slug);
    if (!tarefas.length) throw new Error(`falta ao menos uma tarefa em ${c.tarefasDir}\\dev-1.md`);
    // F8: intent que não nasceu do dono (Origem:/Sugestão:) só roda com a aprovação dele pelo Estúdio.
    const { aprovadoPeloDono, exigeDono } = await import('./lib/aprovacao.mjs');
    if (exigeDono(repo, slug) && !aprovadoPeloDono(repo, slug)) return saida({ ok: false, slug, erro: `intent/${slug}.md veio de fora do dono (Origem/Sugestão): só o dono aprova, no Estúdio (Batedor → Aprovar). O init espera a aprovação dele` }, 1);
    const team = lerTeam(repo);
    // Freios: parada geral, pausa e limites do dia barram demanda nova.
    const barra = barrarInicio(repo, team, 'init');
    if (barra) return saida({ ok: false, slug, erro: barra }, 1);
    const textoSpec = readFileSync(c.spec, 'utf8');
    const sobre = sobreposicao(repo, slug, textoSpec);
    const protSpec = protegidosTocados(arquivosDaSpec(textoSpec), protegidosDe(team, repo));
    const base = flags.base || team.pr_base;
    if (!existeBranch(repo, base)) throw new Error(`branch base "${base}" não existe (pr_base do team.json)`);
    const branch = `feat/${slug}`;
    garantirWorktree(repo, c.integracao, branch, base);
    const prep = prepararWorktree(repo, c.integracao, team);
    if (!prep.ok) throw new Error(prep.erro);
    // A SPEC e as tarefas entram na branch da demanda: o histórico do plano fica no repo.
    const { cpSync, mkdirSync } = await import('node:fs');
    const destSpec = join(c.integracao, 'specs', slug);
    mkdirSync(destSpec, { recursive: true });
    cpSync(c.spec, join(destSpec, 'SPEC.md'));
    cpSync(c.tarefasDir, join(destSpec, 'tarefas'), { recursive: true });
    const intentArq = join(repo, 'intent', `${slug}.md`);
    if (existsSync(intentArq)) { mkdirSync(join(c.integracao, 'intent'), { recursive: true }); cpSync(intentArq, join(c.integracao, 'intent', `${slug}.md`)); }
    commitar(c.integracao, `docs(${slug}): intent, SPEC e tarefas aprovadas`);
    // R3: demanda que segue uma concluída há pouco é rodada de ajustes; da 2ª em série, o dono é avisado (não barra).
    const { seguimentoDe, SERIE_ALERTA, textoSerie } = await import('./lib/serie.mjs');
    const seg = seguimentoDe(repo, slug, team);
    const p = criarPipeline(repo, slug, adw, base, { commit_inicial: git(c.integracao, ['rev-parse', 'HEAD'], { permitirFalha: true })?.trim() || null, ...(origemExterna(repo, slug) ? { origem_externa: true } : {}), ...(seg ? { seguimento_de: seg.de, serie: seg.serie } : {}) });
    const emSerie = seg && seg.serie >= SERIE_ALERTA;
    if (emSerie) evento(repo, { slug, tipo: 'rodadas_em_serie', serie: seg.serie, de: seg.de });
    // Tudo o que é do dono numa linha só: área protegida e rodadas em série podem vir juntas.
    const doDono = [
      ...(protSpec.length ? ['a SPEC lista arquivo de área protegida: só o dono entrega'] : []),
      ...(emSerie ? [`${textoSerie(seg.serie)} (segue ${seg.de}). Achado que não bloqueia vai para docs/bugs.md ou sugestoes.json; peça o OK do dono antes de rodar esta demanda`] : []),
    ];
    if (sobre.length) evento(repo, { slug, tipo: 'sobreposicao', com: sobre.map((s) => s.slug), arquivos: [...new Set(sobre.flatMap((s) => s.arquivos))].slice(0, 50) });
    saida({
      ok: true, slug, adw, base, branch, integracao: c.integracao, devs: tarefas.map((t) => `dev-${t.n}`), estagio: p.estagio,
      ...(sobre.length ? { sobreposicao: sobre, aviso: `a SPEC lista arquivos de demanda aberta: ${sobre.map((s) => `${s.slug} (${s.arquivos.slice(0, 5).join(', ')})`).join('; ')}. Conflito provável na entrega: considere esperar a outra ou ajustar a divisão` } : {}),
      ...(protSpec.length ? { protegidos: protSpec } : {}),
      ...(seg ? { seguimento_de: seg.de, serie: seg.serie } : {}),
      ...(doDono.length ? { precisa_do_dono: doDono.join('; ') } : {}),
    });
  },

  async stage() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const p = lerPipeline(repo, slug);
    if (p.estado !== 'rodando') return saida({ ok: true, slug, estado: p.estado, estagio: p.estagio, motivo: p.motivo || null, aviso: 'nada a rodar neste estado' });
    const exec = ESTAGIOS[p.estagio];
    if (!exec) return saida({ ok: true, slug, estado: p.estado, estagio: p.estagio, aviso: 'estágio é do orquestrador' });
    conferirOrigem(repo); // D4: motor, modelo, esforço ou execução mudados fora do painel viram alerta
    const team = lerTeam(repo);
    // Freios: com parada (fora do dreno), pausa ou limite do dia, nenhum estágio novo começa; o que roda termina.
    const barra = barrarInicio(repo, team, 'stage');
    if (barra) return saida({ ok: false, slug, estado: p.estado, estagio: p.estagio, erro: barra }, 1);
    const solta = trava(repo, slug);
    // Com a trava nossa, nenhuma sessão desta demanda está viva: as sem fim são órfãs de um estágio que morreu.
    fecharSessoes(repo, slug);
    let r;
    try {
      evento(repo, { slug, tipo: 'estagio_inicio', estagio: p.estagio, tentativa: p.tentativa_build });
      r = await exec(repo, p, team);
    } catch (e) {
      r = { resultado: 'erro', motivo: e.message, inicio: agora() };
    } finally {
      solta();
    }
    const estagio = p.estagio;
    const p2 = transicionar(repo, p, team, r);
    const pausou = ['bloqueado', 'esgotado'].includes(p2.estado) && conferirBloqueios(repo);
    saida({ ok: true, slug, ...(pausou ? { pausa: lerPausa(repo)?.motivo } : {}), estagio, resultado: r.resultado, motivo: r.motivo, gaps: r.gaps || [], run: r.run || null, detalhes: r.detalhes || null, proximo: p2.estagio, estado: p2.estado, tentativa_build: p2.tentativa_build, motivo_estado: p2.motivo || null });
  },

  async approve() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    lerPipeline(repo, slug);
    if (!flags.rubrica || !existsSync(flags.rubrica)) throw new Error('passe --rubrica <arquivo> com a rubrica da aprovação');
    const solta = trava(repo, slug);
    try {
      const p = lerPipeline(repo, slug);
      if (p.estagio !== 'aprovar') throw new Error(`"${slug}" não está em aprovar (está em ${p.estagio}/${p.estado})`);
      const team = lerTeam(repo);
      const c = caminhos(repo, slug);
      const solto = foraDaBranch(c.integracao, p.branch);
      if (solto) throw new Error(solto);
      // O commit vem antes: se ele falhar, a demanda continua em aprovar. Estado e commit aprovado saem numa gravação só.
      const r = { resultado: 'pass', motivo: `aprovado pelo orquestrador (${flags.rubrica})`, inicio: p.atualizado, fim: agora() };
      gerarCronograma(repo, join(c.integracao, 'docs', 'cronograma.md'), [{ t: r.fim, slug, tipo: 'estagio', estagio: 'aprovar', tentativa: p.tentativa_build, ...r }]);
      const cm = commitar(c.integracao, `docs(${slug}): cronograma final`, { so: ehCronograma(c.integracao) });
      if (cm.fora.length) evento(repo, { slug, tipo: 'sobra', estagio: 'aprovar', arquivos: cm.fora.slice(0, 50) });
      // A entrega só sai deste commit: o que entrar na branch depois volta para a revisão.
      p.commit_aprovado = head(c.integracao);
      delete p.commit_entrega;
      const p2 = transicionar(repo, p, team, r);
      saida({ ok: true, slug, estado: p2.estado, branch: p.branch, base: p.base, commit_cronograma: cm.hash, fora_do_commit: cm.fora, integracao: c.integracao });
    } finally { solta(); }
  },

  async reject() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const p = lerPipeline(repo, slug);
    if (p.estagio !== 'aprovar') throw new Error(`"${slug}" não está em aprovar`);
    // Lista de gaps, ou { gaps: [...], licoes: ["regra geral do projeto", ...] }.
    const arq = lerJson(flags.gaps);
    const gaps = Array.isArray(arq) ? arq : arq?.gaps;
    if (!Array.isArray(gaps) || !gaps.length) throw new Error('--gaps deve apontar para um JSON com lista de { dono, descricao } ou { gaps, licoes }');
    const team = lerTeam(repo);
    const p2 = transicionar(repo, p, team, { resultado: 'fail', motivo: 'reprovado pelo orquestrador', gaps, inicio: p.atualizado });
    const licoes = arq.licoes ? guardarLicoes(repo, team, arq.licoes, { slug, run: null, papel: 'orquestrador' }) : null;
    saida({ ok: true, slug, estado: p2.estado, estagio: p2.estagio, tentativa_build: p2.tentativa_build, ...(licoes ? { licoes } : {}) });
  },

  // retomar <slug>: demanda bloqueada ou esgotada volta a andar.
  // retomar (sem slug): o dono tira a pausa do hub e a parada geral (cancela o dreno).
  async retomar() {
    const repo = repoAdotado();
    if (!pos[0]) {
      const tinha = retomarFreios(repo, String(flags.motivo || 'dono'));
      return saida({ ok: true, retomado: tinha.pausa || tinha.parada, ...tinha });
    }
    const slug = exigirSlug(pos[0]);
    saida({ ok: true, ...retomarDemanda(repo, slug, { maisTentativas: Number(flags['mais-tentativas']) || 0, motivo: flags.motivo || '', dono: !!flags.dono }) });
  },

  async status() {
    const repo = repoAdotado();
    if (pos[0]) return saida({ ok: true, pipeline: lerPipeline(repo, exigirSlug(pos[0])) });
    const { readdirSync } = await import('node:fs');
    const dir = join(repo, 'specs');
    const lista = existsSync(dir) ? readdirSync(dir).filter((s) => existsSync(arqPipeline(repo, s))).map((s) => {
      const p = lerPipeline(repo, s);
      return { slug: s, estado: p.estado, estagio: p.estagio, tentativa_build: p.tentativa_build, atualizado: p.atualizado, motivo: p.motivo || null };
    }) : [];
    saida({ ok: true, repo, branch: branchAtual(repo), demandas: lista });
  },

  async cronograma() {
    const repo = repoAdotado();
    saida({ ok: true, arquivo: gerarCronograma(repo, flags.destino || join(repo, 'docs', 'cronograma.md')) });
  },

  async estudio() {
    const repo = repoAdotado();
    const { existsSync: ex, openSync, writeFileSync: wf } = await import('node:fs');
    const { dirname: dn } = await import('node:path');
    const { fileURLToPath: f2p } = await import('node:url');
    const { spawn } = await import('node:child_process');
    const { homedir } = await import('node:os');
    const hubArq = f2p(import.meta.url);
    const pasta = join(dn(hubArq), '..', 'estudio');
    const registro = join(repo, '.agy-sdlc', 'estudio-servidor.json');
    // Abrir o Estúdio à mão é confirmar o projeto nesta máquina (o hook de sessão só sobe projeto confirmado).
    if (!flags.parar) confiarProjeto(repo, 'estudio');
    const abrir = (url) => {
      const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      try { spawn(c, a, { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch { /* sem navegador */ }
    };

    if (flags.atalho) {
      // Atalho na Área de Trabalho: duplo clique sobe o Estúdio deste projeto e abre o navegador (sem terminal).
      const nome = `Estudio agy - ${repo.split(/[\\/]/).pop()}`;
      const desk = join(homedir(), 'Desktop');
      if (process.platform !== 'win32') throw new Error('--atalho por enquanto só no Windows');
      const arq = join(desk, `${nome}.cmd`);
      wf(arq, `@echo off\r\ntitle ${nome}\r\ncd /d "${repo}"\r\nnode "${hubArq}" estudio --abrir\r\n`, 'utf8');
      return saida({ ok: true, atalho: arq, aviso: 'o atalho aponta para esta versão do plugin; depois de atualizar o plugin, rode --atalho de novo' });
    }
    if (flags.parar) {
      const { pararEstudio } = await import('./lib/unidade.mjs');
      const { pausarLigado } = await import('../estudio/vigia-portal.mjs');
      pausarLigado(repo); // o dono parou: o vigia do portal não religa
      return saida(pararEstudio(repo));
    }

    // Instalação limpa pelo marketplace não traz node_modules: instala na primeira vez (uma vez por versão do plugin).
    const temDeps = () => ['@lydell/node-pty', 'ws', 'three'].every((d) => ex(join(pasta, 'node_modules', ...d.split('/'))));
    if (!temDeps()) {
      const { spawnSync } = await import('node:child_process');
      process.stderr.write('Estúdio: instalando dependências na primeira vez (node-pty, ws, xterm)…\n');
      const r = spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: pasta, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', shell: process.platform === 'win32', timeout: 300000 });
      if (!temDeps()) throw new Error(`não consegui instalar as dependências do Estúdio em ${pasta}: ${(r.stderr || r.error?.message || '').slice(-400)}`);
    }
    const { iniciarEstudio, portaLivre, estudioAtivo } = await import('../estudio/server.mjs');
    const ativo = await estudioAtivo(repo);
    if (ativo) {
      if (flags.abrir) abrir(ativo.url);
      return saida({ ok: true, url: ativo.url, reaproveitado: true, pid: ativo.pid });
    }

    // Linux com systemd: o Estúdio sobe numa unidade própria (agy-projeto-<nome>) com teto de memória, CPU e processos.
    // Um build pesado não derruba os outros projetos, e parar encerra a árvore inteira (orquestrador, agentes, apps).
    if (flags.detach) {
      const { subirEmUnidade, usaUnidade } = await import('./lib/unidade.mjs');
      if (usaUnidade()) {
        const anteriorU = Number(lerJson(registro, null)?.porta) || 0;
        const portaU = flags.port ? Number(flags.port) : (anteriorU && await portaLivre(anteriorU, 1).catch(() => 0)) || await portaLivre(4710);
        const unit = subirEmUnidade(repo, hubArq, portaU, { novoToken: !!flags['novo-token'] });
        const fimU = Date.now() + 30000;
        while (Date.now() < fimU) {
          const r = await estudioAtivo(repo);
          if (r) { if (flags.abrir) abrir(r.url); return saida({ ok: true, url: r.url, pid: r.pid, detach: true, unit }); }
          await new Promise((ok) => setTimeout(ok, 300));
        }
        throw new Error(`o Estúdio não subiu em 30 s na unidade ${unit} (journalctl --user -u ${unit})`);
      }
    }
    if (flags.detach) {
      // Sobe um processo separado que fica vivo depois desta chamada e espera o registro aparecer.
      const log = openSync(join(repo, '.agy-sdlc', 'estudio.log'), 'a');
      const filho = spawn(process.execPath, [hubArq, 'estudio', '--repo', repo, ...(flags.port ? ['--port', String(flags.port)] : []), ...(flags['novo-token'] ? ['--novo-token'] : [])], { cwd: repo, detached: true, stdio: ['ignore', log, log], windowsHide: true });
      filho.unref();
      const fim = Date.now() + 20000;
      while (Date.now() < fim) {
        const r = await estudioAtivo(repo);
        if (r) { if (flags.abrir) abrir(r.url); return saida({ ok: true, url: r.url, pid: r.pid, detach: true }); }
        await new Promise((ok) => setTimeout(ok, 300));
      }
      // Pelo objeto do filho, não pelo número: se ele já saiu, o pid pode ser de outro processo agora.
      if (filho.exitCode === null && filho.signalCode === null) filho.kill();
      throw new Error(`o Estúdio não subiu em 20 s; pid ${filho.pid} encerrado (veja ${join(repo, '.agy-sdlc', 'estudio.log')})`);
    }

    // Mesmo link: volta à porta da última vez, se estiver livre. Sem isso, dois projetos reiniciados juntos trocam de porta.
    const anterior = Number(lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null)?.porta) || 0;
    const porta = flags.port ? Number(flags.port) : (anterior && await portaLivre(anterior, 1).catch(() => 0)) || await portaLivre(4710);
    const e = await iniciarEstudio(repo, porta, { novoToken: !!flags['novo-token'] });
    if (flags.abrir) abrir(e.url);
    saida({ ok: true, url: e.url, porta, aviso: 'o link leva um token de acesso: não compartilhe' });
  },

  async novo() {
    // Cria um projeto na pasta de projetos (AGY_SDLC_PROJETOS ou ~/projetos), adota e commita a adoção.
    //   novo --nome x --vazio            repo novo (main + dev)
    //   novo --nome x --continuar        clona o GitHub pendente (chave do projeto já colada em Deploy keys)
    //        [--base <branch>] [--andamento]   base escolhida; em andamento adota com --ignorar-local, sem commit
    //   novo --nome x --branches         branches do GitHub pendente e a sugestão de base
    const { branchesGithub, clonarGithub, criarVazio, pendentes } = await import('./lib/novo-projeto.mjs');
    const nome = String(flags.nome || '');
    if (flags.vazio) return saida({ ok: true, ...criarVazio(nome) });
    if (flags.continuar) {
      const gh = pendentes()[nome]?.github;
      if (!gh) throw new Error(`nenhum projeto pendente "${nome}" (gere a chave pelo portal primeiro)`);
      return saida({ ok: true, ...clonarGithub(nome, gh, { base: flags.base ? String(flags.base) : undefined, andamento: !!flags.andamento }) });
    }
    if (flags.branches) {
      const gh = pendentes()[nome]?.github;
      if (!gh) throw new Error(`nenhum projeto pendente "${nome}" (gere a chave pelo portal primeiro)`);
      return saida({ ok: true, ...branchesGithub(nome, gh) });
    }
    throw new Error('use: novo --nome <nome> --vazio | --continuar [--base b] [--andamento] | --branches');
  },

  async portal() {
    // Um endereço para todos os projetos: "/" lista; "/<nome>/" abre o Estúdio do projeto (ver estudio/portal.mjs).
    const { openSync } = await import('node:fs');
    const { fileURLToPath: f2p } = await import('node:url');
    const { spawn } = await import('node:child_process');
    const { iniciarPortal, portalAtivo, arqPortal } = await import('../estudio/portal.mjs');
    const { homeAgy } = await import('./lib/projetos.mjs');
    const hubArq = f2p(import.meta.url);
    if (flags.parar) {
      const r = lerJson(arqPortal(), null);
      if (!r?.pid) return saida({ ok: true, aviso: 'nenhum portal registrado' });
      try { process.kill(r.pid); } catch { /* já parado */ }
      return saida({ ok: true, parado: r.pid });
    }
    const ativo = await portalAtivo();
    if (ativo && !flags['novo-token']) return saida({ ok: true, url: ativo.url, reaproveitado: true, pid: ativo.pid });
    if (ativo) { try { process.kill(ativo.pid); } catch { /* já parado */ } await new Promise((ok) => setTimeout(ok, 500)); }
    const porta = Number(flags.port) || Number(process.env.AGY_SDLC_PORTAL_PORTA) || 4700;
    if (flags.detach) {
      const { mkdirSync } = await import('node:fs');
      mkdirSync(homeAgy(), { recursive: true });
      const log = openSync(join(homeAgy(), 'portal.log'), 'a');
      const filho = spawn(process.execPath, [hubArq, 'portal', '--port', String(porta), ...(flags['novo-token'] ? ['--novo-token'] : [])], { detached: true, stdio: ['ignore', log, log], windowsHide: true });
      filho.unref();
      const fim = Date.now() + 20000;
      while (Date.now() < fim) {
        const r = await portalAtivo();
        if (r && r.pid === filho.pid) return saida({ ok: true, url: r.url, pid: r.pid, detach: true });
        await new Promise((ok) => setTimeout(ok, 300));
      }
      throw new Error(`o portal não subiu em 20 s (veja ${join(homeAgy(), 'portal.log')})`);
    }
    const e = await iniciarPortal(porta, { novoToken: !!flags['novo-token'] });
    saida({ ok: true, url: e.url, porta, aviso: 'o link leva o token do portal: não compartilhe' });
  },

  async orquestrar() {
    // Entrega a condução ao Claude do card Orquestrador do Estúdio (abre o claude se preciso).
    const repo = repoAdotado();
    const texto = flags.texto || (pos[0] ? `/agy-sdlc:run ${exigirSlug(pos[0])}` : null);
    if (!texto) throw new Error('use: orquestrar <slug>  ou  orquestrar --texto "..."');
    const r = lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null);
    if (!r?.url) throw new Error('Estúdio não está no ar (agy-hub estudio --detach)');
    const u = new URL(r.url);
    const resp = await fetch(`${u.protocol}//${u.host}/api/orq/enviar`, { method: 'POST', headers: { 'x-estudio-token': u.searchParams.get('t'), 'content-type': 'application/json' }, body: JSON.stringify({ texto }), signal: AbortSignal.timeout(90000) });
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(j.erro || `Estúdio HTTP ${resp.status}`);
    saida({ ok: true, enviado: texto, iniciado: j.iniciado, estudio: `${u.protocol}//${u.host}/` });
  },

  // Modo ausente: o dono saiu da tela. Liga com merge automático na base (nunca main/master, salvo --permitir-main).
  //   ausente [--sem-merge] [--permitir-main] [--limite N]   liga
  //   ausente --parar --motivo "..." [--retomar-em +90m|17:15|ISO]   o orquestrador para; o Estúdio o acorda na hora,
  //                                                          quando o projeto andar ou, com pendência, a cada 30 min
  //   ausente --status                                       mostra o estado
  async ausente() {
    const repo = repoAdotado();
    const atual = lerAusente(repo);
    if (flags.status) return saida({ ok: true, ausente: atual, pendencias: atual ? pendencias(repo, atual) : [] });
    if (flags.parar) {
      if (!atual) throw new Error('o modo ausente não está ligado');
      let retomar = null;
      if (flags['retomar-em'] !== undefined) { retomar = horaDeRetomar(flags['retomar-em']); if (!retomar) throw new Error('--retomar-em: use +90m, +2h, 17:15 ou uma data ISO'); }
      atual.parado = { quando: agora(), motivo: String(flags.motivo || 'sem motivo'), assinatura: assinatura(repo), ...(retomar ? { retomar_em: retomar } : {}) };
      gravarAusente(repo, atual);
      evento(repo, { tipo: 'ausente_parado', motivo: atual.parado.motivo });
      return saida({ ok: true, parado: atual.parado });
    }
    const a = {
      desde: atual?.desde || agora(), merge: !flags['sem-merge'], permitir_main: !!flags['permitir-main'],
      limite_voltas: Number(flags.limite || atual?.limite_voltas || 8), voltas: 0, assinatura: assinatura(repo), parado: null,
    };
    gravarAusente(repo, a);
    evento(repo, { tipo: 'ausente', merge: a.merge, permitir_main: a.permitir_main });
    saida({ ok: true, ausente: a, pendencias: pendencias(repo, a) });
  },

  // Autonomia do plano (dono presente): SPEC aprovada autoriza o plano inteiro. Padrão "plano"; "manual" desliga.
  //   autonomia --status                     modo e pendências
  //   autonomia --parar --motivo "..."       o orquestrador escalou: o hook deixa parar até o progresso mudar
  //   autonomia --modo plano|manual          grava no team.json
  async autonomia() {
    const repo = repoAdotado();
    const arqTeam = join(repo, '.agy-sdlc', 'team.json');
    const team = lerJson(arqTeam);
    if (flags.modo) {
      if (!['plano', 'manual'].includes(flags.modo)) throw new Error('use: autonomia --modo plano|manual');
      team.autonomia = flags.modo;
      writeFileSync(arqTeam, JSON.stringify(team, null, 2) + '\n');
      return saida({ ok: true, autonomia: flags.modo });
    }
    const a = lerAutonomia(repo);
    if (flags.parar) {
      a.parado = { quando: agora(), motivo: String(flags.motivo || 'sem motivo') };
      a.assinatura = assinatura(repo);
      gravarAutonomia(repo, a);
      evento(repo, { tipo: 'autonomia_parada', motivo: a.parado.motivo });
      return saida({ ok: true, parado: a.parado });
    }
    saida({ ok: true, autonomia: modoAutonomia(team), estado: a, pendencias: pendencias(repo, null, { plano: true }) });
  },

  // Volta do dono: desliga o modo ausente e devolve o resumo do que aconteceu desde então.
  async presente() {
    const repo = repoAdotado();
    const a = lerAusente(repo);
    if (!a) return saida({ ok: true, aviso: 'o modo ausente não estava ligado', eventos: [] });
    apagarAusente(repo);
    const eventos = lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => (e.t || '') >= a.desde && !['permissao', 'texto', 'passo'].includes(e.tipo));
    evento(repo, { tipo: 'presente', desde: a.desde });
    saida({ ok: true, desde: a.desde, parado: a.parado, eventos: eventos.slice(-200) });
  },

  // Merge da demanda concluída na base, depois dos gates (estágios aprovados, revisão depois do último build,
  // autorização). Com GitHub: PR + merge da PR; sem remote: merge local --no-ff.
  async entregar() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const team = lerTeam(repo);
    const ausente = lerAusente(repo);
    const c = caminhos(repo, slug);
    lerPipeline(repo, slug);
    const solta = trava(repo, slug);
    try {
      const p = lerPipeline(repo, slug);
      const base = p.base || team.pr_base;
      const plano = modoAutonomia(team) === 'plano' && specAprovada(repo, slug);
      // Código que ninguém revisou: volta ao review, para a demanda não ficar presa nem sair sem olhar. Duas voltas por
      // demanda: daí em diante a causa é outra (hook, processo) e repetir review, e2e e document não resolve.
      const devolver = async (falhas) => {
        p.voltas_entrega = (p.voltas_entrega || 0) + 1;
        const bloqueia = p.voltas_entrega > 2;
        p.estado = bloqueia ? 'bloqueado' : 'rodando'; p.estagio = 'review'; p.atualizado = agora();
        if (bloqueia) p.motivo = `entrega: a demanda já voltou 2 vezes ao review e a branch mudou de novo (${falhas.join('; ')})`;
        delete p.commit_aprovado; delete p.commit_entrega;
        writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
        evento(repo, { slug, tipo: 'estado', estado: p.estado, motivo: p.motivo || `entrega: ${falhas.join('; ')}; de volta ao review` });
        if (bloqueia) await alertar(join(c.runs, 'entrega', 'hub'), 'entrega_volta', p.motivo);
        return saida({ ok: false, slug, base, erro: bloqueia ? p.motivo : 'gates não passaram', falhas, ...(bloqueia ? {} : { proximo: `stage ${slug}` }) }, 1);
      };
      const commits = commitsDaBranch(repo, p);
      // Freios: área protegida e pausa só o dono passa; o teto de entregas automáticas do dia pausa o hub.
      const protegidos = protegidosDaBranch(repo, base, p.branch, team); // null: git falhou → só o dono (falha fechada)
      if (!flags.confirmado) for (const a of limitesAtingidos(team, usoDoDia(repo, Date.now(), fusoDe(team)), ['entregas_auto_dia'])) pausar(repo, { tipo: 'limite', limite: a.limite, motivo: a.motivo, escopo: 'entregas', fuso: fusoDe(team) });
      revisarLimites(repo, team);
      const pausa = flags.confirmado ? null : lerPausa(repo);
      const parada = flags.confirmado ? null : lerParada(repo);
      const falhas = gates(p, { base, ausente, confirmado: !!flags.confirmado, plano, commits, protegidos, pausa, parada });
      if ((protegidos === null || protegidos.length) && !flags.confirmado) {
        const { alertarRepo } = await import('./lib/alertas.mjs');
        await alertarRepo(repo, 'protegido', protegidos ? `${slug} toca ${protegidos.slice(0, 8).join(', ')}` : `não consegui conferir as áreas protegidas de ${slug} (git)`, slug);
      }
      if (falhas.length && falhas.every(faltaRevisar) && p.estagios.includes('review')) return await devolver(falhas);
      // Barrou por área protegida (ou git que não deixou conferir): a entrega espera o dono. Fica registrado com a ponta
      // da branch, e as pendências do modo ausente param de pedir "entregar" até a branch mudar.
      const doDono = falhas.find((f) => f.startsWith(TOCA_PROTEGIDO));
      if (doDono && !flags.confirmado) {
        p.espera_dono = { motivo: doDono, quando: agora(), ponta: pontaDe(repo, p) || null };
        writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
        evento(repo, { slug, tipo: 'espera_dono', motivo: doDono });
      }
      if (falhas.length) return saida({ ok: false, slug, base, erro: 'gates não passaram', falhas, ...(doDono ? { espera_dono: 'a entrega espera o dono (Estúdio → Freios → Entregar como dono); não tente de novo' } : {}) }, 1);
      let conferido = commits.ponta; // o commit que os gates viram: só ele (ou o merge da base que o hub fizer) entra
      const mudou = `${SEM_REVISAO}: ${p.branch} mudou durante a entrega`;
      // A base pode ter andado desde o build (outra demanda entrou): junta e verifica de novo antes do merge.
      const solto = existsSync(c.integracao) ? foraDaBranch(c.integracao, p.branch) : null;
      if (solto) return saida({ ok: false, slug, base, erro: solto }, 1);
      if (team.reverificar_na_entrega !== false && existsSync(c.integracao)) {
        const s = atualizarComBase(c.integracao, base, (wt) => rodarVerify(wt, team.verify, join(c.runs, 'verify-entrega.log')),
          { runs: c.runs, registrar: (x) => evento(repo, { slug, tipo: 'sobra_entrega', ...x }) }, conferido);
        evento(repo, { slug, tipo: 'entrega_base', status: s.status, conflitos: s.conflitos || undefined, motivo: s.motivo });
        // Continua concluída: resolvida a sobra, é só rodar entregar de novo.
        if (s.status === 'sobra') return saida({ ok: false, slug, base, erro: `entrega barrada: há mudança não commitada em ${c.integracao} e não consegui guardar a cópia (${s.motivo}). Nada foi descartado; resolva e rode entregar de novo` }, 1);
        if (s.status === 'intruso') return await devolver([mudou]);
        if (s.status === 'atualizado') {
          conferido = s.commit;
          p.commit_entrega = s.commit; // merge da base feito e verificado pelo hub: se o merge da PR falhar, a próxima tentativa passa no gate
          p.atualizado = agora();
          writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
        }
        if (s.status === 'conflito' || s.status === 'timeout') {
          p.estado = 'bloqueado';
          p.motivo = s.status === 'conflito' ? `entrega: conflito ao juntar ${base} atualizada em ${s.conflitos.join(', ')}` : `entrega: o verify estourou o tempo depois de juntar ${base}${s.desfeito === false ? `; ${s.motivo}. Desfaça com git reset na pasta de integração antes de retomar` : ''}`;
          p.atualizado = agora();
          writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
          // Como toda demanda que bloqueia: evento de estado (conta nos bloqueios seguidos dos freios).
          evento(repo, { slug, tipo: 'estado', estado: 'bloqueado', motivo: p.motivo });
          conferirBloqueios(repo);
          return saida({ ok: false, slug, base, erro: p.motivo }, 1);
        }
        if (s.status === 'falhou') {
          // Juntas, as mudanças quebram: volta ao build com o erro, sem perder a demanda.
          p.estado = 'rodando'; p.estagio = 'build'; p.tentativa_build++;
          p.gaps_pendentes = [{ dono: '*', origem: 'entrega', descricao: `depois de juntar ${base} atualizada (outra demanda entrou), o verify falhou. Corrija a integração com o que entrou na base:\n${s.saida}` }];
          p.atualizado = agora();
          writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
          evento(repo, { slug, tipo: 'estado', estado: 'rodando', motivo: 'entrega: verify falhou com a base atualizada; de volta ao build' });
          return saida({ ok: false, slug, base, erro: `verify falhou depois de juntar ${base} atualizada; a demanda voltou ao build (tentativa ${p.tentativa_build})`, proximo: `stage ${slug}` }, 1);
        }
      }
      if (pontaDe(repo, p) !== conferido) return await devolver([mudou]);
      const r = mergear(repo, p, base, conferido);
      delete p.espera_dono;
      p.entrega = { quando: agora(), via: r.via, pr: r.pr, commit: r.commit, base, por: flags.confirmado ? 'dono' : ausente?.merge ? 'modo ausente' : 'plano aprovado', ...(protegidos?.length ? { protegidos: protegidos.slice(0, 20) } : {}) };
      p.atualizado = agora();
      writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
      evento(repo, { slug, tipo: 'entregue', ...p.entrega });
      // Depois do merge, o verify na base: falhou → alerta, pausa das entregas automáticas e intent de correção.
      const vb = verificarBase(repo, { slug, base, team, verificar: (wt) => rodarVerify(wt, team.verify, join(c.runs, 'verify-base.log')) });
      if (vb.status !== 'sem_verify') { p.entrega.verify_base = vb.status; writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n'); }
      saida({ ok: true, slug, entrega: p.entrega, ...(['fail', 'timeout'].includes(vb.status) ? { aviso: `o verify falhou em ${base} depois do merge: entregas automáticas pausadas; intent de correção em rascunho (intent/${vb.intent}.md). Reverter fica com o dono` } : vb.status === 'erro' ? { aviso: `não consegui rodar o verify em ${base} depois do merge: ${vb.motivo}` } : {}) });
    } finally { solta(); }
  },

  // Gatilhos externos: viram intent em RASCUNHO (nada roda até o dono aprovar).
  //   gatilho github [--rotulo agy-sdlc]                  issues abertas com o rótulo
  //   gatilho texto --titulo "..." --texto "..." [--origem cron]
  //   gatilho github --todos                              todos os projetos registrados (o agendamento usa isto)
  //   gatilho agendar [--minutos 15]                      um agendamento só, para a máquina inteira
  async gatilho() {
    const { agendar, criarIntentRascunho, issuesDoGithub, varrerGithub } = await import('./lib/gatilhos.mjs');
    const tipo = pos[0];
    if (tipo === 'agendar') {
      const { homedir } = await import('node:os');
      return saida({ ok: true, ...agendar({ minutos: Math.max(5, Number(flags.minutos) || 15), home: homedir() }) });
    }
    if (tipo === 'github' && flags.todos) {
      const { listarProjetos } = await import('./lib/projetos.mjs');
      const r = varrerGithub(listarProjetos(), String(flags.rotulo || 'agy-sdlc'), (repo) => lerTeam(repo));
      for (const p of r.filter((x) => x.criados?.length)) for (const slug of p.criados) evento(listarProjetos()[p.nome], { tipo: 'gatilho', slug, origem: 'github' });
      return saida({ ok: true, projetos: r });
    }
    const repo = repoAdotado();
    let itens;
    if (tipo === 'github') itens = issuesDoGithub(repo, String(flags.rotulo || 'agy-sdlc')).map((i) => ({ titulo: i.title, texto: i.body, origem: 'github', ref: i.url }));
    else if (tipo === 'texto') {
      if (!flags.titulo) throw new Error('gatilho texto: falta --titulo');
      itens = [{ titulo: String(flags.titulo), texto: String(flags.texto || ''), origem: String(flags.origem || 'manual'), ref: flags.ref ? String(flags.ref) : `${flags.origem || 'manual'}:${agora()}` }];
    } else throw new Error('use: gatilho github [--todos] [--rotulo X] | gatilho texto --titulo "..." [--texto "..."] [--origem cron] | gatilho agendar [--minutos 15]');
    const feitos = itens.map((i) => criarIntentRascunho(repo, i));
    for (const f of feitos.filter((x) => x.criado)) evento(repo, { tipo: 'gatilho', slug: f.slug, origem: tipo });
    saida({ ok: true, criados: feitos.filter((x) => x.criado).map((x) => x.slug), ja_existiam: feitos.filter((x) => !x.criado).map((x) => x.slug) });
  },

  // Despertador do orquestrador: agenda uma nota e encerra o turno; o Estúdio acorda na hora.
  //   despertar --em +20m|17:15 --nota "..." | --listar | --cancelar <id>
  async despertar() {
    const repo = repoAdotado();
    const d = await import('./lib/despertador.mjs');
    if (flags.listar) return saida({ ok: true, despertadores: d.listar(repo) });
    if (flags.cancelar) {
      const n = d.remover(repo, [String(flags.cancelar)]);
      if (!n) throw new Error(`nenhum despertador ${flags.cancelar}`);
      return saida({ ok: true, cancelado: String(flags.cancelar) });
    }
    if (!flags.em) throw new Error('use: despertar --em +20m|17:15 --nota "..." | --listar | --cancelar <id>');
    saida({ ok: true, despertador: d.criar(repo, { em: flags.em, nota: flags.nota }) });
  },

  // Aviso ao dono fora do Estúdio (push nos aparelhos inscritos pelo portal e webhook).
  //   aviso --testar [--idioma pt|en|es]   (mensagens em pt por padrão)
  async aviso() {
    if (!flags.testar) throw new Error('use: aviso --testar');
    const { avisar } = await import('./lib/avisos.mjs');
    const { txt } = await import('./lib/vigia-textos.mjs');
    const r = await avisar({ titulo: txt('teste.titulo'), texto: txt('teste.texto'), gravidade: 'info' });
    const { traduzir } = await import('./lib/vigia-textos.mjs');
    saida({ ok: r.ok, configurado: r.configurado, envios: r.envios, ...(r.erro ? { erro: r.erro } : r.configurado ? {} : { codigo: 'sem_canal', erro: traduzir(txt('aviso.semCanal'), flags.idioma) }) }, r.ok ? 0 : 1);
  },

  // Métricas de confiança: aprovadas de primeira, tentativas, tempo do pedido à entrega, reversões na base.
  async metricas() {
    const repo = repoAdotado();
    const { metricas } = await import('./lib/metricas.mjs');
    saida({ ok: true, ...metricas(repo, lerTeam(repo)) });
  },

  // Apaga os worktrees da demanda (desfazendo antes os links do preparo). Só depois de entregue, ou com --forcar.
  async navegador() {
    // Navegador visível do projeto (Linux sem tela): o orquestrador opera pelo CDP; o dono assiste no card do Estúdio.
    //   navegador --subir | --parar | --estado      (team.json → estudio.navegador.sandbox: false só se o AppArmor barrar)
    //   navegador --pedir "<motivo>" [--minutos 9]  chama o dono (senha, 2FA, captcha) e espera o Devolver no Estúdio
    //   navegador --aguardar [--minutos 9] | --cancelar   continua esperando o pedido aberto / desiste dele
    const repo = repoAdotado();
    const nav = await import('./lib/navegador.mjs');
    const { nomeDoProjeto } = await import('./lib/projetos.mjs');
    const cfg = lerTeam(repo).estudio?.navegador || {};
    if (flags.parar) return saida({ ok: true, ...(await nav.parar(repo)) });
    const ms = Math.min(Math.max(Number(flags.minutos) || 9, 0.05), 30) * 60000;
    if (flags.pedir) { const p = nav.pedirControle(repo, flags.pedir === true ? '' : flags.pedir); return saida({ ok: true, pedido: p.id, ...(await nav.esperarDevolucao(repo, p.id, { ms })) }); }
    if (flags.aguardar) { const p = nav.lerPedido(repo); if (!p) return saida({ ok: true, devolvido: true, semPedido: true }); return saida({ ok: true, pedido: p.id, ...(await nav.esperarDevolucao(repo, p.id, { ms })) }); }
    if (flags.cancelar) return saida({ ok: true, ...nav.atenderPedido(repo) });
    if (flags.subir) return saida({ ok: true, ...(await nav.subir(repo, nomeDoProjeto(repo), { sandbox: cfg.sandbox !== false, ...nav.localDoNavegador(cfg) })) });
    return saida({ ok: true, ...(await nav.estado(repo)) });
  },

  async mcp() {
    // MCPs dos três motores (menu Apps do Estúdio). Segredos nunca saem: a listagem só tem os nomes das chaves.
    //   mcp --listar | mcp --adicionar '<json>' [--motores claude,agy,opencode] | mcp --remover <nome> [--motores ...]
    //   mcp --saude | mcp --papeis <nome> --lista dev,reviewer,tester,document (vazio tira de todos)
    const m = await import('./lib/mcps.mjs');
    const motores = flags.motores ? String(flags.motores).split(',').filter((x) => m.MOTORES_MCP.includes(x)) : m.MOTORES_MCP;
    if (flags.adicionar) { let d; try { d = JSON.parse(String(flags.adicionar)); } catch { throw new Error('--adicionar espera um JSON'); } return saida({ ok: true, resultado: m.adicionar(d, motores) }); }
    if (flags.remover) return saida({ ok: true, resultado: m.remover(String(flags.remover), motores) });
    // Fase 2: conexão/login de cada MCP (lento) e liberar um MCP para papéis do time (team.json → mcp).
    if (flags.saude) return saida({ ok: true, saude: m.saude() });
    if (flags.papeis) {
      const repo = repoAdotado();
      const lista = flags.lista === true || !flags.lista ? [] : String(flags.lista).split(',').filter(Boolean);
      return saida({ ok: true, mcp: m.liberarParaPapeis(join(repo, '.agy-sdlc', 'team.json'), String(flags.papeis), lista) });
    }
    return saida({ ok: true, ...m.listar() });
  },

  async limpar() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const p = lerPipeline(repo, slug);
    if (!p.entrega && !flags.forcar) throw new Error(`"${slug}" ainda não foi entregue (estado: ${p.estado}); use --forcar para limpar mesmo assim`);
    const r = limparWorktrees(repo, slug, lerTeam(repo));
    evento(repo, { slug, tipo: 'limpo', removidos: r.removidos });
    saida({ ok: true, slug, ...r });
  },

  // Agir num agente no meio do estágio (o orquestrador usa ao receber um alerta).
  //   controle <slug> <agente> tela | mensagem --texto "..." | cutucar | relancar | trocar --motor agy|opencode [--modelo X]
  async controle() {
    const repo = repoAdotado();
    const slug = exigirSlug(pos[0]);
    const agente = pos[1];
    const acao = pos[2];
    if (!/^[\w.-]+$/.test(agente || '') || !['tela', 'mensagem', 'cutucar', 'relancar', 'trocar'].includes(acao)) throw new Error('use: controle <slug> <agente> tela|mensagem|cutucar|relancar|trocar [--texto "..."] [--motor agy|opencode --modelo X]');
    if (acao === 'trocar' && !['agy', 'opencode'].includes(flags.motor)) throw new Error('trocar: --motor agy|opencode');
    const { readdirSync, statSync } = await import('node:fs');
    const runs = join(repo, 'specs', slug, 'runs');
    const candidatos = (existsSync(runs) ? readdirSync(runs) : []).map((r) => join(runs, r, agente)).filter((d) => existsSync(join(d, 'sessao.json'))).sort((a, b) => statSync(join(b, 'sessao.json')).mtimeMs - statSync(join(a, 'sessao.json')).mtimeMs);
    if (!candidatos.length) throw new Error(`nenhuma sessão de ${agente} em ${slug}`);
    const dir = candidatos[0];
    const run = dir.split(/[\\/]/).slice(-2)[0];
    const sessao = lerJson(join(dir, 'sessao.json'), {});
    const est = lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null);
    const chamar = async (caminho, corpo) => {
      if (!est?.url) return null;
      const u = new URL(est.url);
      const r = await fetch(`${u.protocol}//${u.host}${caminho}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-estudio-token': u.searchParams.get('t'), 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(15000) }).catch(() => null);
      return r ? r.json().catch(() => ({})) : null;
    };
    if (acao === 'tela') {
      const tela = sessao.modo === 'tui' ? await chamar(`/api/pty/tela?id=${encodeURIComponent(`${slug}.${run}.${agente}`)}&n=4000`) : null;
      const texto = tela?.tela ? String(tela.tela).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean).slice(-40).join('\n') : null;
      const ev = lerJsonl(join(dir, 'eventos.jsonl')).slice(-15).map((e) => `${(e.t || '').slice(11, 19)} ${e.tipo} ${e.titulo || e.motivo || e.erro || e.trecho || e.codigo || ''}`.slice(0, 200));
      return saida({ ok: true, slug, run, agente, modo: sessao.modo || 'acp', ativo: !sessao.fim, tela: texto, eventos: ev });
    }
    if (sessao.fim) throw new Error(`a sessão de ${agente} em ${run} já terminou (${sessao.erro || 'ok'}); para refazer, pare o estágio (parar) e retome (retomar)`);
    const troca = acao === 'trocar' ? { motor: flags.motor, modelo: flags.modelo ? String(flags.modelo) : null } : {};
    const r = await chamar('/api/controle', { slug, run, agente, acao, texto: String(flags.texto || ''), ...troca });
    if (!r) {
      if (acao === 'relancar') throw new Error('relançar precisa do Estúdio no ar (agy-hub estudio --detach)');
      const { appendFileSync } = await import('node:fs');
      appendFileSync(join(dir, 'controle.jsonl'), JSON.stringify({ acao, texto: String(flags.texto || ''), ...troca }) + '\n');
    }
    evento(repo, { slug, tipo: 'controle', agente, run, acao });
    saida({ ok: true, slug, run, agente, acao, via: r ? 'estudio' : 'arquivo' });
  },

  // Encerra o estágio em andamento (agentes e processo do hub) e deixa a demanda bloqueada para retomar depois.
  //   parar <slug> [--motivo]                encerra o estágio dessa demanda (bloqueada, para retomar depois)
  //   parar --dreno [--limite 60m]           parada geral: nada novo começa; o que está em andamento termina; então o
  //                                          Estúdio para. Vencido o limite, vira parada imediata
  //   parar --agora                          parada geral imediata (o Estúdio encerra estágios e para)
  async parar() {
    const repo = repoAdotado();
    if (!pos[0] && (flags.dreno || flags.agora)) {
      let limiteMs = null;
      if (flags.limite !== undefined) { limiteMs = duracao(flags.limite); if (!limiteMs) throw new Error('--limite: use 60m, 90m ou 2h'); }
      const p = gravarParada(repo, { modo: flags.agora ? 'imediata' : 'dreno', motivo: flags.motivo ? String(flags.motivo) : '', limiteMs, quem: 'cli' });
      const est = estadoFreios(repo, lerTeam(repo));
      const { concluirParada, estudioNoAr } = await import('./lib/freios.mjs');
      // Estúdio no ar: ele acompanha e para na hora certa. Desligado, a CLI faz o que ele faria (como o portal):
      // agora → encerra os estágios vivos e conclui; dreno sem nada em andamento → conclui; dreno com trabalho fica.
      if (!(await estudioNoAr(repo)) && (flags.agora || !est.andamento.length)) {
        const { spawnSync } = await import('node:child_process');
        const { fileURLToPath } = await import('node:url');
        for (const d of est.andamento.filter((x) => x.rodando)) spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'parar', d.slug, '--repo', repo, '--motivo', 'parada geral'], { windowsHide: true, timeout: 60000 });
        const feita = concluirParada(repo, flags.agora ? est.andamento : []);
        return saida({ ok: true, parada: feita, em_andamento: est.andamento, estudio: 'desligado', proximo: 'parado; agy-hub retomar volta a deixar começar trabalho novo' });
      }
      return saida({ ok: true, parada: p, em_andamento: est.andamento, proximo: 'o Estúdio acompanha e para sozinho (desligado, ele continua o dreno ao subir); agy-hub retomar cancela' });
    }
    const slug = exigirSlug(pos[0]);
    const motivo = String(flags.motivo || 'parado pelo orquestrador');
    const { lerTrava } = await import('./lib/ausente.mjs');
    const trava = lerTrava(join(repo, 'specs', slug, '.lock'));

    // Fecha as TUIs do estágio no Estúdio.
    const est = lerJson(join(repo, '.agy-sdlc', 'estudio-servidor.json'), null);
    if (est?.url) {
      const u = new URL(est.url);
      const base = `${u.protocol}//${u.host}`;
      const h = { 'x-estudio-token': u.searchParams.get('t'), 'content-type': 'application/json' };
      const lista = await fetch(`${base}/api/pty`, { headers: h, signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => ({ terminais: [] }));
      for (const tm of lista.terminais || []) if (tm.vivo && tm.id.startsWith(`${slug}.`)) await fetch(`${base}/api/pty/encerrar`, { method: 'POST', headers: h, body: JSON.stringify({ id: tm.id }), signal: AbortSignal.timeout(8000) }).catch(() => {});
    }
    try { unlinkSync(join(repo, 'specs', slug, '.lock')); } catch { /* ok */ }
    // O estágio (hub) com a árvore e tudo que roda nos worktrees da demanda, inclusive pelo cwd (o agente, no Linux).
    const { encerrarDemanda } = await import('./lib/processos.mjs');
    const { raizWorktrees } = await import('./lib/worktrees.mjs');
    const fim = encerrarDemanda(trava?.vivo ? trava.pid : null, join(raizWorktrees(repo), slug));
    // Sessões que ficaram sem fim (o hub foi morto antes de gravar) não podem contar horas para sempre.
    fecharSessoes(repo, slug);
    const p = lerPipeline(repo, slug);
    if (p.estado === 'rodando') {
      p.estado = 'bloqueado'; p.motivo = `parado: ${motivo}`; p.atualizado = agora();
      writeFileSync(arqPipeline(repo, slug), JSON.stringify(p, null, 2) + '\n');
    }
    // O que ficou vivo de propósito (pid da trava reaproveitado, processo do dono no worktree) vai no evento: o
    // Estúdio chama parar e não lê a saída.
    evento(repo, { slug, tipo: 'parado', motivo, estagio: p.estagio, ...(fim.avisos.length ? { avisos: fim.avisos } : {}) });
    saida({ ok: true, slug, estado: p.estado, estagio: p.estagio, encerrou_hub: fim.hub, processos_encerrados: fim.encerrados.length, ...(fim.avisos.length ? { avisos: fim.avisos } : {}), proximo: `corrija o que precisa e rode: retomar ${slug} --motivo "..."` });
  },

  // Freios: protegidos, limites e uso do dia, pausa e parada.
  //   freios [--limites '{"demandas_dia":3}'] [--protegidos '["**/auth/**"]']   grava no team.json (0 = sem limite)
  async freios() {
    const repo = repoAdotado();
    if (flags.limites || flags.protegidos) {
      const { salvarFreios } = await import('./lib/freios.mjs');
      let lim; let prot;
      try { lim = flags.limites ? JSON.parse(String(flags.limites)) : undefined; prot = flags.protegidos ? JSON.parse(String(flags.protegidos)) : undefined; } catch { throw new Error('--limites e --protegidos esperam JSON'); }
      salvarFreios(repo, { limites: lim, protegidos: prot });
    }
    saida({ ok: true, ...estadoFreios(repo, lerTeam(repo)) });
  },

  // Visão do projeto (VISION.md): seções e as áreas protegidas que ela soma aos freios. Só lê.
  async visao() {
    const repo = repoAdotado();
    const { lerVisao } = await import('./lib/visao.mjs');
    const { areasDaVisao } = await import('./lib/freios.mjs');
    const v = lerVisao(repo);
    saida({ ok: true, existe: !!v, preenchida: !!v?.preenchida, ...(v ? { titulo: v.titulo, frase: v.frase, secoes: v.secoes, ignoradas: v.ignoradas, areas_protegidas: areasDaVisao(v) } : { aviso: 'sem VISION.md: o dono escreve pelo Estúdio (botão Visão)' }) });
  },

  // Batedor nível 1: propõe trabalho como intent em rascunho (nada roda sem o dono aprovar).
  //   batedor --status                 configuração, se rodaria agora, última rodada, rascunhos e recusados
  //   batedor --rodar                  rodada pedida pelo dono (dispensa ativo, fila e intervalo; freios valem)
  //   batedor --rodar --agendado       rodada do laço do Estúdio: só roda se deveRodar deixar
  //   batedor --resumo [--dia D]       (re)grava o resumo do dia em .agy-sdlc/resumos/<D>.md (padrão: ontem)
  async batedor() {
    const repo = repoAdotado();
    const team = lerTeam(repo);
    const b = await import('./lib/batedor.mjs');
    const t = flags.agora ? Date.parse(String(flags.agora)) : Date.now(); // relógio falso nos testes
    if (!Number.isFinite(t)) throw new Error('--agora: data ISO inválida');
    if (flags.rodar) {
      const r = await b.rodar(repo, team, { agora: t, manual: !flags.agendado });
      return saida(r, r.ok || flags.agendado ? 0 : 1);
    }
    if (flags.resumo) {
      const { gerarResumo } = await import('./lib/batedor-caixa.mjs');
      if (flags.dia !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(flags.dia))) throw new Error('--dia: use AAAA-MM-DD');
      return saida({ ok: true, ...(await gerarResumo(repo, team, t, { dia: flags.dia ? String(flags.dia) : null, soUmaVez: false })) });
    }
    if (!flags.status) throw new Error('use: batedor --status | --rodar [--agendado] | --resumo [--dia AAAA-MM-DD]');
    saida({ ok: true, ...b.statusBatedor(repo, team, t) });
  },

  // Intent que veio de fora do dono (gatilho, revisão, batedor). Comando do DONO: o hook nega ao orquestrador.
  //   intent --aprovar <slug>   aprova e registra (como o botão Aprovar do Estúdio)
  //   intent --listar           os que esperam a aprovação do dono
  async intent() {
    const repo = repoAdotado();
    const { aprovarIntent, esperandoAprovacao, exigeDono } = await import('./lib/aprovacao.mjs');
    if (flags.aprovar) {
      const slug = exigirSlug(String(flags.aprovar));
      if (!exigeDono(repo, slug) || !aprovarIntent(repo, slug, 'dono')) throw new Error(`intent/${slug}.md não é um intent de fora do dono esperando aprovação`);
      return saida({ ok: true, slug, aprovado: true });
    }
    if (!flags.listar) throw new Error('use: intent --aprovar <slug> | --listar');
    saida({ ok: true, esperando: esperandoAprovacao(repo).map(({ slug, titulo, origem, foraDoEstudio }) => ({ slug, titulo, origem, foraDoEstudio })) });
  },

  // Alertas do time (mais novos por último). --desde <ISO> filtra.
  async alertas() {
    const repo = repoAdotado();
    const slug = pos[0] ? exigirSlug(pos[0]) : null;
    const lista = listarAlertas(repo, { slug, desde: flags.desde });
    saida({ ok: true, total: lista.length, alertas: lista.slice(-Number(flags.n || 20)) });
  },

  /** Confirma o projeto nesta máquina sem abrir o Estúdio (o hook de sessão passa a subir o Estúdio sozinho). */
  async confiar() {
    const repo = repoAdotado();
    confiarProjeto(repo, 'confiar');
    saida({ ok: true, repo, confiado: true });
  },

  async painel() {
    const repo = repoAdotado();
    const { iniciarPainel } = await import('./painel/server.mjs');
    const porta = Number(flags.port || 4700);
    const srv = await iniciarPainel(repo, porta);
    // O estado só abre com o token: o link impresso já traz ?t=.
    saida({ ok: true, url: `http://127.0.0.1:${porta}/?t=${srv.token}` });
  },
};

const fn = comandos[cmd];
if (!fn) {
  saida({ ok: false, erro: `comando desconhecido: ${cmd || '(vazio)'}`, comandos: Object.keys(comandos) }, 1);
} else {
  fn().catch((e) => saida({ ok: false, erro: e.message }, 1));
}
