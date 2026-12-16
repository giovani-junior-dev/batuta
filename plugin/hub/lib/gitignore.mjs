// O .gitignore que o hub escreve no adopt e confere a cada init. Tudo o que o hub grava para rodar (estado, trava, alerta, run,
// rubrica da revisão) fica fora do git: arquivo de execução solto na base é sujeira que trava o merge da entrega (LB8) ou
// vai parar num commit sem querer. Versionado fica o planejamento (intent, SPEC.md, tarefas, orientacao.md, plano, stories) e o
// .agy-sdlc/team.json (que só o dono commita). `.agy-sdlc/*` com a exceção do team.json cobre também o arquivo de execução que
// uma versão futura do hub passar a gravar; as linhas por nome ficam para quem lê o arquivo e para o --ignorar-local.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { branchAtual, git } from './git.mjs';
import { PROTEGIDAS } from './ausente.mjs';

/** Linhas do .gitignore do projeto adotado, na ordem em que entram (a exceção "!" vem depois do padrão que ela abre). */
export const LINHAS_IGNORADAS = [
  '.agy-sdlc/wt/',
  '.agy-sdlc/mcp/',
  '.agy-sdlc/eventos.jsonl',
  'specs/*/runs/',
  'specs/*/.lock',
  '.playwright-mcp/',
  '.agy-sdlc/estudio.json',
  '.agy-sdlc/estudio-servidor.json',
  '.agy-sdlc/segredos/',
  '.agy-sdlc/estudio.log',
  '.agy-sdlc/ausente.json',
  '.agy-sdlc/orquestrador.json',
  '.agy-sdlc/preparados.json',
  '.agy-sdlc/imagens/',
  '.agy-sdlc/alertas.jsonl',
  '.agy-sdlc/navegador.json',
  '.agy-sdlc/navegador-porta.json',
  '.agy-sdlc/navegador-mcp.json',
  '.agy-sdlc/navegador-pedido.json',
  '.agy-sdlc/licoes.json',
  '.agy-sdlc/licoes.json.*',
  'specs/*/sugestoes.json',
  'specs/*/revisao.json',
  'specs/*/sessoes.json',
  'specs/*/rubrica-revisao.md',
  '.agy-sdlc/despertadores.json',
  '.agy-sdlc/batedor/',
  '.agy-sdlc/resumos/',
  '.agy-sdlc/intents-aprovados.json',
  '.agy-sdlc/intents-de-fora.json',
  '.agy-sdlc/team-origem.json',
  '.agy-sdlc/autonomia.json',
  '.agy-sdlc/bloqueios-aviso.json',
  '.agy-sdlc/negacoes.json',
  '.agy-sdlc/gerente/',
  '.agy-sdlc/fundacao/',
  '.agy-sdlc/fundacao.json',
  '.agy-sdlc/conversas/',
  '.agy-sdlc/*',
  '!.agy-sdlc/team.json',
  '.agy-sdlc/ids-plano/',
  '.agy-sdlc/motor-fora-do-ar.json',
  '.agy-sdlc/plano-hash.json',
  'specs/*/pipeline.json',
  'specs/*/revisao-fase-*.json',
  'specs/*/rubrica-revisao-fase-*.md',
  'specs/*/gaps-aprovacao*.json'
];

/** Linhas a mais quando o ignorado é local (--ignorar-local, .git/info/exclude): a pasta toda e os modelos do plugin. */
export const LINHAS_LOCAIS = ['.agy-sdlc/', '/intent/TEMPLATE.md', '/VISION.md'];

const linhasDe = (texto) => String(texto || '').split(/\r?\n/);

/** O que falta no texto atual, sem repetir linha que já existe. */
export const linhasFaltando = (texto, local = false) => {
  const tem = new Set(linhasDe(texto));
  return [...LINHAS_IGNORADAS, ...(local ? LINHAS_LOCAIS : [])].filter((l) => !tem.has(l));
};

/** Acrescenta ao arquivo as linhas que faltam, sob o marcador "# agy-sdlc". Devolve as linhas acrescentadas. */
export function acrescentarIgnorados(arquivo, local = false) {
  mkdirSync(dirname(arquivo), { recursive: true });
  const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '';
  const linhas = linhasFaltando(atual, local);
  if (linhas.length) appendFileSync(arquivo, `${atual && !atual.endsWith('\n') ? '\n' : ''}# agy-sdlc\n${linhas.join('\n')}\n`);
  return linhas;
}

/**
 * Projeto adotado numa versão antiga do hub: no init, quem já ignora o .agy-sdlc/wt/ (no .gitignore ou no .git/info/exclude)
 * recebe as linhas novas, sem duplicar. Projeto que nunca foi adotado ou ignora de outro jeito não é tocado.
 * Devolve { arquivo, linhas } ou null. Nunca lança: o init não falha por causa do .gitignore.
 */
export function atualizarIgnorados(repo) {
  try {
    const candidatos = [join(repo, '.gitignore')];
    try { candidatos.push(join(git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'info', 'exclude')); } catch { /* sem git */ }
    for (const arq of candidatos) {
      if (!existsSync(arq) || !linhasDe(readFileSync(arq, 'utf8')).includes('.agy-sdlc/wt/')) continue;
      const linhas = acrescentarIgnorados(arq, arq !== candidatos[0]);
      return linhas.length ? { arquivo: arq, linhas } : null;
    }
  } catch { /* melhor esforço */ }
  return null;
}

/**
 * O .gitignore versionado que o init acabou de completar fica sujo na base e a entrega recusaria ("alterações não commitadas").
 * Se a base é a branch aberta e a única mudança do arquivo são linhas nossas acrescentadas, o hub commita só ele (como faz
 * com o planejamento). Qualquer outra mudança do dono nele: não commita e devolve o aviso. Nunca lança.
 * Base main/master (PROTEGIDAS): nunca commita; devolve `protegida` com o aviso para o dono commitar.
 * → { status: 'commitado'|'nada'|'protegida'|'outra_branch'|'alheio'|'falhou', hash?, motivo? }
 */
export function commitarIgnorados(repo, base) {
  try {
    const sujo = git(repo, ['status', '--porcelain', '--', '.gitignore'], { permitirFalha: true }) || '';
    if (!/^ ?M/.test(sujo)) return { status: 'nada' };
    // Regra do dono: o hub nunca commita direto em main/master (as mesmas bases protegidas do merge automático).
    if (PROTEGIDAS.includes(base)) return { status: 'protegida', motivo: `a base "${base}" é protegida: o hub não commita direto nela. O .gitignore foi completado e está sem commit: o dono o commita (ex.: git commit -m "chore: .gitignore do agy-sdlc" -- .gitignore) antes de entregar, senão a entrega recusa por alteração não commitada` };
    if (branchAtual(repo) !== base) return { status: 'outra_branch', motivo: `o repositório não está em "${base}": o .gitignore atualizado segue sem commit` };
    const diff = (git(repo, ['diff', 'HEAD', '-U0', '--', '.gitignore'], { permitirFalha: true }) || '').split(/\r?\n/).filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
    const nossas = new Set([...LINHAS_IGNORADAS, '# agy-sdlc', '']);
    if (!diff.length || diff.some((l) => l[0] === '-' || !nossas.has(l.slice(1)))) return { status: 'alheio', motivo: 'o .gitignore tem mudança que não é do hub: commite à mão' };
    git(repo, ['-c', 'user.name=agy-sdlc', '-c', 'user.email=agy-sdlc@local', 'commit', '-q', '-m', 'chore(agy-sdlc): .gitignore com os arquivos de execução do hub', '--', '.gitignore']);
    return { status: 'commitado', hash: git(repo, ['rev-parse', 'HEAD']) };
  } catch (e) { return { status: 'falhou', motivo: String(e.message).slice(0, 300) }; }
}
