// Exporta a árvore do HEAD para a cópia pública do repositório e barra vazamento de dado pessoal.
// Uso: node scripts/exportar-publico.mjs <pasta-do-repo-publico>
// Termos proibidos extras (um por linha, fora do repo): ~/.agy-sdlc/proibidos-publico.txt
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

// Fica só no privado: planos internos e caches de ferramenta.
export const EXCLUIR = ['specs', '.impeccable', 'plugin/estudio/.impeccable'];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const EMAIL_OK = /@(users\.noreply\.github\.com|example\.(com|org)|exemplo\.com)$/i;
const EMAIL_GIT = /^git@github(\.com|-)/; // remote SSH, não é e-mail

/** Varre a pasta; devolve [{ arquivo, linha, achado }]. */
export function varrer(dir, termos = [], permitidos = []) {
  const achados = [];
  const andar = (d) => {
    for (const nome of readdirSync(d)) {
      if (nome === '.git' || nome === 'node_modules') continue;
      const p = join(d, nome);
      if (statSync(p).isDirectory()) { andar(p); continue; }
      const linhas = readFileSync(p, 'utf8').split('\n');
      linhas.forEach((l0, i) => {
        // Trechos liberados (linhas com "!" no arquivo de termos, ex.: o usuário público do GitHub) saem antes da busca.
        const l = permitidos.reduce((acc, t) => acc.split(t).join(''), l0);
        for (const m of l.match(EMAIL) || []) if (!EMAIL_OK.test(m) && !EMAIL_GIT.test(m) && !/^[^@]+@\d/.test(m)) achados.push({ arquivo: relative(dir, p), linha: i + 1, achado: 'e-mail' });
        for (const t of termos) if (l.toLowerCase().includes(t.toLowerCase())) achados.push({ arquivo: relative(dir, p), linha: i + 1, achado: 'termo proibido' });
      });
    }
  };
  andar(dir);
  return achados;
}

/** Apaga tudo de uma pasta menos .git (na raiz) e node_modules (em qualquer nível); tira as pastas que ficarem vazias. */
export function limpar(d, raiz = false) {
  for (const nome of readdirSync(d)) {
    if (nome === 'node_modules' || (raiz && nome === '.git')) continue;
    const c = join(d, nome);
    // lstat: um link para pasta é apagado como link, sem entrar nele (nunca apaga o destino).
    if (lstatSync(c).isDirectory()) { limpar(c); if (!readdirSync(c).length) rmSync(c, { recursive: true, force: true }); }
    else rmSync(c, { force: true });
  }
}

function main() {
  const destino = process.argv[2];
  if (!destino) { console.error('uso: node scripts/exportar-publico.mjs <pasta-do-repo-publico>'); process.exit(2); }
  mkdirSync(destino, { recursive: true });
  // Limpa a cópia pública (menos o .git e os node_modules, que o git ignora) e extrai o HEAD por cima.
  // Apagar plugin/estudio/node_modules fazia a primeira rodada do npm test no público falhar sem o 'ws'.
  limpar(destino, true);
  const tar = execFileSync('git', ['archive', '--format=tar', 'HEAD'], { windowsHide: true, maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', destino], { windowsHide: true, input: tar });
  for (const e of EXCLUIR) rmSync(join(destino, e), { recursive: true, force: true });
  const arq = join(homedir(), '.agy-sdlc', 'proibidos-publico.txt');
  const linhas = existsSync(arq) ? readFileSync(arq, 'utf8').split('\n').map((t) => t.trim()).filter(Boolean) : [];
  const termos = linhas.filter((t) => !t.startsWith('!'));
  const permitidos = linhas.filter((t) => t.startsWith('!')).map((t) => t.slice(1));
  const achados = varrer(destino, termos, permitidos);
  if (achados.length) {
    // O termo achado não é impresso: só onde está.
    for (const a of achados) console.error(`VAZAMENTO (${a.achado}): ${a.arquivo}:${a.linha}`);
    process.exit(1);
  }
  console.log(`ok: árvore pública em ${destino} (${termos.length} termos proibidos conferidos, nenhum achado)`);
}

if (process.argv[1] && process.argv[1].endsWith('exportar-publico.mjs')) main();
