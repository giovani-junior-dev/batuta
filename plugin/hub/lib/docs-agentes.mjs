import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './git.mjs';

const RAIZ_PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BLOCO = `## Agent skills

### Issue tracker

Markdown local em \`.scratch/<feature>/\`. Veja \`docs/agents/issue-tracker.md\`.

### Domain docs

Um contexto só (\`GLOSSARY.md\` + \`docs/adr/\`). Veja \`docs/agents/domain.md\`.`;

export function prepararDocsAgentes(repo, { local = false, simular = false } = {}) {
  const arquivos = [
    ['docs/planos/.gitkeep', null],
    ['docs/adr/.gitkeep', null],
    ['docs/agents/issue-tracker.md', join(RAIZ_PLUGIN, 'templates', 'agentes', 'issue-tracker.md')],
    ['docs/agents/domain.md', join(RAIZ_PLUGIN, 'templates', 'agentes', 'domain.md')],
  ];
  const criados = [];
  const ja_existiam = [];
  for (const [rel, origem] of arquivos) {
    const destino = join(repo, rel);
    if (local && rel.endsWith('.gitkeep')) continue;
    if (existsSync(destino)) { ja_existiam.push(rel); continue; }
    criados.push(rel);
    if (!simular) {
      mkdirSync(dirname(destino), { recursive: true });
      if (origem) writeFileSync(destino, readFileSync(origem, 'utf8'), 'utf8');
      else writeFileSync(destino, '', 'utf8');
    }
  }
  if (local) {
    for (const rel of ['docs/planos/', 'docs/adr/']) {
      const destino = join(repo, rel);
      if (existsSync(destino)) ja_existiam.push(rel);
      else {
        criados.push(rel);
        if (!simular) mkdirSync(destino, { recursive: true });
      }
    }
  }
  const dono = ['CLAUDE.md', 'AGENTS.md'].find((nome) => existsSync(join(repo, nome)));
  let bloco;
  if (local) bloco = { arquivo: null, acao: 'pulado' };
  else if (!dono) bloco = { arquivo: null, acao: 'pulado', motivo: 'o dono escolhe onde incluir as instruções dos agentes' };
  else {
    const texto = readFileSync(join(repo, dono), 'utf8');
    const presente = texto.includes('## Agent skills');
    bloco = { arquivo: dono, acao: presente ? 'ja_existe' : 'adicionado' };
    if (!presente && !simular) writeFileSync(join(repo, dono), `${texto}${texto && !texto.endsWith('\n') ? '\n' : ''}\n${BLOCO}\n`, 'utf8');
  }
  const exclude = [];
  if (local) {
    const gitCommonDir = git(repo, ['rev-parse', '--git-common-dir']);
    const arquivoExclude = join(gitCommonDir.startsWith('/') || /^[A-Za-z]:[\\/]/.test(gitCommonDir) ? gitCommonDir : join(repo, gitCommonDir), 'info', 'exclude');
    const linha = '/docs/agents/';
    const atuais = existsSync(arquivoExclude) ? readFileSync(arquivoExclude, 'utf8').split(/\r?\n/) : [];
    if (!atuais.includes(linha)) {
      exclude.push(linha);
      if (!simular) {
        mkdirSync(dirname(arquivoExclude), { recursive: true });
        const atual = existsSync(arquivoExclude) ? readFileSync(arquivoExclude, 'utf8') : '';
        appendFileSync(arquivoExclude, `${atual && !atual.endsWith('\n') ? '\n' : ''}${linha}\n`);
      }
    }
  }
  const rascunho = `${arquivos.filter(([, origem]) => origem).map(([rel, origem]) => `### ${rel}\n\n${existsSync(join(repo, rel)) ? readFileSync(join(repo, rel), 'utf8') : readFileSync(origem, 'utf8')}`).join('\n\n')}\n\n### Bloco para ${bloco.arquivo || 'o arquivo de instruções escolhido pelo dono'}\n\n${BLOCO}`;
  return { criados, ja_existiam, bloco, exclude, rascunho };
}
