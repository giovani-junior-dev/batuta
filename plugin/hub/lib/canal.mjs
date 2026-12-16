import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { anexarJsonl, gravarJson, lerJson } from './util.mjs';
import { idsPlanoDoRun, validarObjeto, resultadoDaResposta, validarResultado } from './resultado.mjs';
import { mascarar } from './mascarar.mjs';
import { lerSessaoCanal } from './canal-sessao.mjs';
import { removerArquivos } from './remover.mjs';
import { caminhoDoTeste, comandoValido } from './reproducao.mjs';
import { FERRAMENTAS_ORQUESTRADOR, chamarFerramentaOrquestrador, tokenOrquestradorValido } from './canal-orquestrador.mjs';

const MAX_RESULTADO = 262144;

export const FERRAMENTAS = [
  { name: 'entregar_resultado', description: 'Entrega o resultado ao hub.', inputSchema: { type: 'object', properties: { resultado: { oneOf: [{ type: 'object' }, { type: 'string' }] } }, required: ['resultado'], additionalProperties: false } },
  { name: 'reportar_bloqueio', description: 'Reporta um bloqueio da tarefa.', inputSchema: { type: 'object', properties: { motivo: { type: 'string', minLength: 1, maxLength: 4000 }, tipo: { type: 'string', enum: ['spec', 'ambiente', 'acesso'] } }, required: ['motivo', 'tipo'], additionalProperties: false } },
  { name: 'remover_arquivos', description: 'Remove arquivos ou pastas dentro do seu worktree (o hub confere cada caminho).', inputSchema: { type: 'object', properties: { caminhos: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 200 }, recursivo: { type: 'boolean' } }, required: ['caminhos'], additionalProperties: false } },
];

// F7: só o dev de uma demanda bug reporta a reprodução (o hub a prova; ver reproducao.mjs).
export const FERRAMENTA_REPRODUCAO = { name: 'reportar_reproducao', description: 'Reporta o teste que reproduz o bug: o hub o roda na base e exige que falhe.', inputSchema: { type: 'object', properties: { teste: { type: 'string', minLength: 1, maxLength: 300 }, comando: { type: 'string', minLength: 1, maxLength: 1000 } }, required: ['teste', 'comando'], additionalProperties: false } };

/** Pasta specs/<slug> do run (onde está o pipeline.json), subindo de runDir (specs/<slug>/runs/<run>/<agente>). */
function pastaDaDemanda(runDir) {
  let dir = resolve(String(runDir || '.'));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, 'pipeline.json'))) return dir;
    const pai = dirname(dir);
    if (pai === dir) break;
    dir = pai;
  }
  return null;
}
/** adw da demanda do run, lido de specs/<slug>/pipeline.json. */
export function adwDoRun(runDir) {
  const dir = pastaDaDemanda(runDir);
  if (!dir) return null;
  try { return lerJson(join(dir, 'pipeline.json')).adw || null; } catch { return null; }
}
/** verify.isolado do team.json do projeto (repo = a pasta acima de specs/), para o comando de teste de projeto que não é node. */
function isoladoDoRun(runDir) {
  const dir = pastaDaDemanda(runDir);
  try { return String(lerJson(join(dirname(dirname(dir)), '.agy-sdlc', 'team.json'), {}).verify?.isolado || ''); } catch { return ''; }
}
const demandaBug = (ctx) => ctx?.papel === 'dev' && /^bug(-|$)/.test(adwDoRun(ctx.runDir) || '');

export function ferramentasDoPapel(papel, ctx = null) {
  if (papel === 'orquestrador') return FERRAMENTAS_ORQUESTRADOR; // só chega aqui com o token do Estúdio conferido (sessaoDoCanal)
  const base = papel === 'dev' ? FERRAMENTAS : FERRAMENTAS.filter((f) => f.name !== 'remover_arquivos');
  return ctx && demandaBug({ ...ctx, papel }) ? [...base, FERRAMENTA_REPRODUCAO] : base;
}

export const LEMBRETE_ENTREGA = 'No fim, entregue o resultado pela ferramenta entregar_resultado (se ela não existir nesta sessão, num bloco ```json``` na sua última mensagem).';
export function cobrancaEntrega(motivo, arquivo = null) {
  return `Falta o resultado (${motivo}). Chame AGORA entregar_resultado com o JSON no formato pedido na tarefa, sem refazer o trabalho; se ela não existir, responda só com o JSON num bloco \`\`\`json\`\`.${arquivo ? `\nSe puder escrever arquivos, grave o arquivo abaixo (resultado.json):\n${arquivo}` : ''}`;
}

/** Sessão retomada porque o agente terminou sem resultado.json: só pede o que falta (E1). */
export function pedidoDeResultado(arquivo) {
  return `Você terminou o trabalho sem entregar o resultado. Grave o resultado.json agora, sem refazer o que já fez, com o JSON no formato pedido na tarefa. ${LEMBRETE_ENTREGA}\nGrave o arquivo abaixo (resultado.json):\n${arquivo}`;
}

export function sessaoDoCanal({ env = process.env, cwd = process.cwd(), home = homedir() } = {}) {
  const keys = ['BATUTA_RUN_DIR', 'BATUTA_PAPEL', 'BATUTA_CWD', 'BATUTA_TOKEN'];
  // W8: o orquestrador não tem run; o token vem do Estúdio (BATUTA_TOKEN ou AGY_SDLC_ORQ_TOKEN) e é conferido contra o hash que ele gravou.
  if (env.BATUTA_PAPEL === 'orquestrador') {
    const token = env.BATUTA_TOKEN || env.AGY_SDLC_ORQ_TOKEN;
    const dir = env.BATUTA_CWD || cwd;
    return token && tokenOrquestradorValido({ repo: dir, token, home, dirHub: env.AGY_SDLC_HOME }) ? { ok: true, ctx: { runDir: null, papel: 'orquestrador', cwd: dir, token } } : { ok: false, erro: 'token do orquestrador ausente ou inválido (só o Estúdio o emite)' };
  }
  if (keys.every((k) => env[k])) return { ok: true, ctx: { runDir: env.BATUTA_RUN_DIR, papel: env.BATUTA_PAPEL, cwd: env.BATUTA_CWD, token: env.BATUTA_TOKEN } };
  const sessoes = lerSessaoCanal({ cwd, home });
  if (sessoes.length === 1) {
    const ctx = sessoes[0];
    if (ctx.papel === 'orquestrador' && !tokenOrquestradorValido({ repo: ctx.cwd || cwd, token: ctx.token, home, dirHub: env.AGY_SDLC_HOME })) return { ok: false, erro: 'token do orquestrador inválido (só o Estúdio o emite)' };
    return { ok: true, ctx: ctx.papel === 'orquestrador' ? { ...ctx, cwd: ctx.cwd || cwd } : ctx };
  }
  return { ok: false, erro: sessoes.length ? 'mais de uma sessão do hub nesta pasta: entregue pelo bloco json' : 'sem sessão do hub nesta pasta' };
}

function textoRecusado(motivo) { return `resultado recusado: ${motivo}. Corrija e chame entregar_resultado de novo.`; }
function mascararObjeto(valor) {
  if (Array.isArray(valor)) return valor.map(mascararObjeto);
  if (!valor || typeof valor !== 'object') return typeof valor === 'string' ? mascarar(valor) : valor;
  return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [mascarar(chave), mascararObjeto(item)]));
}

function gravarEntrega(ctx, ferramenta, resultado) {
  const serializado = JSON.stringify(resultado);
  const validacao = resultado?.papel !== ctx.papel
    ? { ok: false, motivo: `papel ${resultado?.papel ?? 'ausente'} no lugar de ${ctx.papel}` }
    : serializado.length > MAX_RESULTADO
      ? { ok: false, motivo: 'resultado excede 262144 caracteres' }
      : validarObjeto(resultado, ctx.papel, { idsPlano: idsPlanoDoRun(ctx.runDir) });
  if (!validacao.ok) {
    const motivo = mascarar(validacao.motivo);
    anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta, ok: false, motivo });
    return { ok: false, texto: textoRecusado(motivo) };
  }
  const protegido = mascararObjeto(resultado);
  let anterior = null;
  try { anterior = lerJson(join(ctx.runDir, 'entrega-canal.json'), null); } catch { /* primeira entrega */ }
  const n = (Number.isInteger(anterior?.n) ? anterior.n : 0) + 1;
  gravarJson(join(ctx.runDir, 'resultado.json'), protegido);
  gravarJson(join(ctx.runDir, 'entrega-canal.json'), { token: ctx.token, n, quando: new Date().toISOString(), ferramenta, resultado: protegido }, { privado: true });
  anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta, n, ok: true });
  return { ok: true, texto: `recebido (entrega ${n}). Pode encerrar.` };
}

export function chamarFerramenta(ctx, nome, args = {}) {
  if (ctx.papel === 'orquestrador') return chamarFerramentaOrquestrador(ctx, nome, args);
  if (nome === 'remover_arquivos') {
    if (ctx.papel !== 'dev') return { ok: false, texto: 'remover_arquivos é só do dev' };
    const resultado = removerArquivos({ cwd: ctx.cwd, caminhos: args.caminhos, recursivo: args.recursivo });
    anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'remocao', ...resultado });
    const linhas = [`removidos: ${resultado.removidos.length}; recusados: ${resultado.recusados.length}`];
    linhas.push(...resultado.recusados.map((r) => `- ${r.caminho}: ${r.motivo}`));
    return { ok: true, texto: linhas.join('\n') };
  }
  if (nome === 'reportar_reproducao') {
    if (!demandaBug(ctx)) return { ok: false, texto: 'reportar_reproducao é só do dev de uma demanda bug' };
    const recusa = (motivo) => {
      anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta: nome, ok: false, motivo });
      return { ok: false, texto: `reprodução recusada: ${motivo}. Corrija e chame reportar_reproducao de novo.` };
    };
    if (typeof args.teste !== 'string' || typeof args.comando !== 'string') return recusa('teste e comando são texto obrigatório');
    const teste = caminhoDoTeste(args.teste);
    if (!teste) return recusa(`caminho de teste inválido: ${mascarar(args.teste).slice(0, 100)} (use o caminho relativo ao projeto)`);
    const v = comandoValido(args.comando, teste, isoladoDoRun(ctx.runDir));
    if (!v.ok) return recusa(v.motivo);
    gravarJson(join(ctx.runDir, 'reproducao.json'), { teste, comando: args.comando.trim(), quando: new Date().toISOString() });
    anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta: nome, ok: true });
    return { ok: true, texto: `reprodução recebida (${teste}). O hub vai rodar o teste na base (2 vezes) e exigir que falhe. Entregue o resultado e encerre.` };
  }
  if (!['entregar_resultado', 'reportar_bloqueio'].includes(nome)) return { ok: false, texto: `ferramenta desconhecida: ${nome}` };
  let resultado;
  if (nome === 'reportar_bloqueio') {
    if (typeof args.motivo !== 'string' || args.motivo.length < 1 || args.motivo.length > 4000 || !['spec', 'ambiente', 'acesso'].includes(args.tipo)) {
      const motivo = 'argumentos de bloqueio invalidos';
      anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta: nome, ok: false, motivo });
      return { ok: false, texto: textoRecusado(motivo) };
    }
    resultado = { papel: ctx.papel, status: 'bloqueado', resumo: args.motivo, bloqueio: args.motivo, bloqueio_tipo: args.tipo };
  } else {
    try { resultado = typeof args.resultado === 'string' ? JSON.parse(args.resultado) : args.resultado; }
    catch { resultado = null; }
  }
  if (!resultado || typeof resultado !== 'object' || Array.isArray(resultado)) {
    const motivo = 'resultado.json nao e objeto';
    anexarJsonl(join(ctx.runDir, 'eventos.jsonl'), { tipo: 'entrega_canal', ferramenta: nome, ok: false, motivo });
    return { ok: false, texto: textoRecusado(motivo) };
  }
  return gravarEntrega(ctx, nome, resultado);
}

export { resultadoDaResposta, validarObjeto, validarResultado };
