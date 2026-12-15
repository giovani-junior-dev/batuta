// F26: em qual projeto do ai-memory o orquestrador grava a nota de entrega. O projeto vem do campo `project` do
// `.ai-memory.toml` do repositório (sobe a partir da raiz); sem o arquivo, vale o nome da pasta do projeto, com aviso.
// Nunca "agy-sdlc" por omissão: sem projeto explícito a nota cairia no projeto errado.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const campo = (texto, nome) => new RegExp(`^\\s*${nome}\\s*=\\s*["']([^"'\\r\\n]+)["']`, 'm').exec(String(texto || ''))?.[1]?.trim() || '';

/** Sobe a partir de `repo` procurando o `.ai-memory.toml`. → { projeto, workspace, origem: 'toml'|'pasta', arquivo?, aviso? } */
export function projetoDaMemoria(repo) {
  let dir = resolve(repo);
  for (let i = 0; i < 8; i++) {
    const arq = join(dir, '.ai-memory.toml');
    if (existsSync(arq)) {
      let texto = '';
      try { texto = readFileSync(arq, 'utf8'); } catch { texto = ''; }
      const projeto = campo(texto, 'project');
      if (projeto) return { projeto, workspace: campo(texto, 'workspace') || 'default', origem: 'toml', arquivo: arq };
    }
    const pai = dirname(dir);
    if (pai === dir) break;
    dir = pai;
  }
  const projeto = basename(resolve(repo));
  return { projeto, workspace: 'default', origem: 'pasta', aviso: `sem .ai-memory.toml com o campo project: usando o nome da pasta (${projeto}). Avise o dono e peça para criar o arquivo` };
}

/** Texto para o orquestrador: como gravar a nota de entrega no projeto certo. */
export function orientacaoDeMemoria(repo, slug) {
  const m = projetoDaMemoria(repo);
  return [
    `Grave a nota de entrega com memory_write_page: workspace "${m.workspace}", project "${m.projeto}", path "notes/entrega-${slug}.md".`,
    'Nunca omita o project (sem ele a nota cai no projeto de outra sessão) nem use o nome do plugin (agy-sdlc).',
    ...(m.aviso ? [`Aviso ao dono: ${m.aviso}.`] : []),
  ].join('\n');
}
