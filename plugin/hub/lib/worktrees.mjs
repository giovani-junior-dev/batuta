// Onde ficam os worktrees do time e como cada um fica pronto para rodar o projeto.
//
// team.json:
//   "wt_dir": "../wt-agy"            pasta dos worktrees, relativa à raiz do repo (padrão: .agy-sdlc/wt).
//                                    Use fora do repo quando o projeto varre tudo (tsc "**/*.ts", vitest, eslint).
//   "preparar": {                    roda uma vez em cada worktree novo (antes do agente começar)
//     "links":  ["node_modules", { "de": "../wt/integracao/node_modules", "para": "node_modules" }],
//     "copiar": [".env", { "de": "../wt/integracao/.env", "para": ".env" }],
//     "cmd": "npx prisma db push --skip-generate",
//     "timeout_s": 600
//   }
// "de" é relativo à raiz do repo; "para" é relativo ao worktree. Pastas viram junction (Windows) ou symlink.
// Nada é sobrescrito: se o destino já existe, fica como está.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gravarJson, lerJson } from './util.mjs';
import { git } from './git.mjs';

/** Pasta raiz dos worktrees do time neste projeto. */
export function raizWorktrees(repo, team) {
  const t = team || lerJson(join(repo, '.agy-sdlc', 'team.json'), {});
  return t.wt_dir ? resolve(repo, t.wt_dir) : join(repo, '.agy-sdlc', 'wt');
}

const par = (x) => (typeof x === 'string' ? { de: x, para: x } : { de: x?.de, para: x?.para || x?.de });

/**
 * Prepara o worktree uma vez (marca em .agy-sdlc/preparados.json). Devolve Promise<{ ok, feito[], erro? }>.
 * Erro aqui é de infraestrutura, não do agente: o estágio para com o motivo.
 * Assíncrono de propósito: o `cmd` (npm ci, minutos) roda no mesmo processo do estágio que conduz as sessões ACP. Com um
 * spawnSync aqui o event loop parava e os initialize das sessões já abertas estouravam todos juntos.
 */
export async function prepararWorktree(repo, wt, team) {
  const ini = inicioDoPreparo(repo, wt, team);
  if (ini.fim) return ini.fim;
  const { cfg, feito } = ini;
  if (cfg.cmd) {
    const r = await rodarCmd(cfg.cmd, wt, (cfg.timeout_s || 600) * 1000);
    if (r.status !== 0) return { ok: false, feito, erro: erroDoCmd(cfg.cmd, r) };
    feito.push(`cmd ${cfg.cmd}`);
  }
  return concluirPreparo(repo, wt, feito);
}

/**
 * O mesmo preparo, síncrono. Só para quem não tem sessão de agente viva no processo (prova da reprodução, verify da base
 * depois da entrega): no caminho do estágio, use prepararWorktree.
 */
export function prepararWorktreeSync(repo, wt, team) {
  const ini = inicioDoPreparo(repo, wt, team);
  if (ini.fim) return ini.fim;
  const { cfg, feito } = ini;
  if (cfg.cmd) {
    const r = spawnSync(cfg.cmd, { cwd: wt, shell: true, encoding: 'utf8', windowsHide: true, timeout: (cfg.timeout_s || 600) * 1000, maxBuffer: MAX_SAIDA });
    if (r.status !== 0) return { ok: false, feito, erro: erroDoCmd(cfg.cmd, r) };
    feito.push(`cmd ${cfg.cmd}`);
  }
  return concluirPreparo(repo, wt, feito);
}

const MAX_SAIDA = 16 * 1024 * 1024;
const erroDoCmd = (cmd, r) => `preparar: "${cmd}" saiu com ${r.status ?? r.signal ?? r.error?.message}: ${String((r.stderr || '') + (r.stdout || '')).slice(-600)}`;

/** Links e cópias (rápidos, síncronos). { fim } quando já acabou (sem preparo, já feito ou erro); senão { cfg, feito }. */
function inicioDoPreparo(repo, wt, team) {
  const cfg = team?.preparar;
  if (!cfg) return { fim: { ok: true, feito: [] } };
  const feitos = lerJson(join(repo, '.agy-sdlc', 'preparados.json'), {});
  const marca = feitos[resolve(wt).toLowerCase()];
  // Mudou algum arquivo de dependência desde o preparo (projeto que nasceu vazio: o dev cria package.json e lockfile depois):
  // prepara de novo, sem refazer o que já existe. Marca antiga sem `deps` conta como "sem dependências": se o worktree tem
  // arquivos de dependência hoje, prepara uma vez a mais (é o caso do worktree preparado vazio antes desta versão).
  if (marca && (marca.deps ?? '') === impressaoDeDependencias(wt)) return { fim: { ok: true, feito: [], ja: true } };
  const feito = [];
  for (const item of cfg.links || []) {
    const { de, para } = par(item);
    if (!de || !para) continue;
    const src = resolve(repo, de), dst = join(wt, para);
    if (existsSync(dst)) continue;
    if (!existsSync(src)) return { fim: { ok: false, feito, erro: `preparar: não existe a origem do link ${src}` } };
    mkdirSync(dirname(dst), { recursive: true });
    const pasta = statSync(src).isDirectory();
    try { symlinkSync(src, dst, pasta ? 'junction' : 'file'); } catch (e) {
      if (pasta) return { fim: { ok: false, feito, erro: `preparar: não consegui ligar ${dst} → ${src}: ${e.message}` } };
      copyFileSync(src, dst); // link de arquivo exige privilégio no Windows: copia
    }
    feito.push(`link ${para}`);
  }
  for (const item of cfg.copiar || []) {
    const { de, para } = par(item);
    if (!de || !para) continue;
    const src = resolve(repo, de), dst = join(wt, para);
    if (existsSync(dst)) continue;
    if (!existsSync(src)) return { fim: { ok: false, feito, erro: `preparar: não existe o arquivo ${src}` } };
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    feito.push(`copia ${para}`);
  }
  return { cfg, feito };
}

const ARQUIVOS_DE_DEPENDENCIA = ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'pyproject.toml', 'go.sum'];

/** Impressão dos arquivos de dependência da raiz do worktree (os que existirem); '' quando não há nenhum. */
export function impressaoDeDependencias(wt) {
  let nomes = [];
  try { nomes = readdirSync(wt); } catch { return ''; }
  const lista = nomes.filter((n) => ARQUIVOS_DE_DEPENDENCIA.includes(n) || /^requirements.*\.txt$/i.test(n)).sort();
  if (!lista.length) return '';
  const h = createHash('sha256');
  for (const n of lista) {
    try { h.update(`${n}\0`).update(readFileSync(join(wt, n))).update('\0'); } catch { /* sumiu entre a listagem e a leitura */ }
  }
  return h.digest('hex').slice(0, 16);
}

function concluirPreparo(repo, wt, feito) {
  // Relê o registro na hora de gravar: outro preparo do mesmo processo pode ter gravado enquanto o cmd deste rodava.
  const reg = join(repo, '.agy-sdlc', 'preparados.json');
  const feitos = lerJson(reg, {});
  const chave = resolve(wt).toLowerCase();
  // O que o preparo deixou mudado no worktree (cmd que regrava arquivo rastreado, cópia que não é ignorada): não é trabalho de
  // ninguém e o hub nunca o commita (sujosDoPreparo). Worktree recém-criado: tudo o que aparece no status veio do preparo.
  // No preparo repetido (dependências mudaram) o status já tem trabalho de verdade: fica a lista do primeiro preparo.
  const sujou = Array.isArray(feitos[chave]?.sujou) ? feitos[chave].sujou : statusDe(wt);
  feitos[chave] = { quando: new Date().toISOString(), feito, sujou, deps: impressaoDeDependencias(wt) };
  gravarJson(reg, feitos);
  return { ok: true, feito };
}

/**
 * spawn com shell, no formato do spawnSync de antes: { status, signal, error, stdout, stderr }. Estourou o tempo: mata a
 * árvore (no Windows o shell saía e o filho ficava) e devolve signal SIGTERM, como o spawnSync. Guarda até MAX_SAIDA por saída.
 */
function rodarCmd(cmd, cwd, timeoutMs) {
  return new Promise((resolver) => {
    let f;
    try { f = spawn(cmd, { cwd, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' }); } catch (e) { resolver({ status: null, signal: null, error: e, stdout: '', stderr: '' }); return; }
    const out = { stdout: [], stderr: [] }, tam = { stdout: 0, stderr: 0 };
    const junta = (k) => (b) => { if (tam[k] >= MAX_SAIDA) return; out[k].push(b); tam[k] += b.length; };
    f.stdout.on('data', junta('stdout'));
    f.stderr.on('data', junta('stderr'));
    let estourou = false, erro = null, acabou = false;
    const relogio = setTimeout(() => { estourou = true; matarArvore(f); }, timeoutMs);
    const fim = (status, signal) => {
      if (acabou) return;
      acabou = true;
      clearTimeout(relogio);
      resolver({ status: estourou ? null : status, signal: estourou ? 'SIGTERM' : signal, error: erro, stdout: Buffer.concat(out.stdout).toString('utf8'), stderr: Buffer.concat(out.stderr).toString('utf8') });
    };
    f.on('error', (e) => { erro = e; if (f.pid === undefined) fim(null, null); });
    f.on('close', fim);
  });
}

function matarArvore(proc) {
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {});
    else process.kill(-proc.pid, 'SIGTERM');
  } catch { try { proc.kill(); } catch { /* já saiu */ } }
}

/** Caminhos no `git status` do worktree ("pasta/" para pasta nova inteira). */
function statusDe(wt) {
  let raw = '';
  try { raw = execFileSync('git', ['status', '--porcelain=v1', '-z'], { cwd: wt, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return []; }
  const partes = raw.split('\0').filter(Boolean);
  const out = [];
  for (let i = 0; i < partes.length; i++) {
    out.push(partes[i].slice(3).replace(/\\/g, '/'));
    if (/[RC]/.test(partes[i].slice(0, 2))) i++; // o nome antigo da renomeação vem na entrada seguinte
  }
  return out;
}

/**
 * Função que diz se um caminho foi sujo pelo preparo deste worktree (null se nada): o hub tira esses arquivos de todo commit que
 * faz no worktree. Sem isso, um arquivo que o preparo regrava (config de ferramenta, lock) entrava no commit da fase ou do dev.
 */
export function sujosDoPreparo(repo, wt) {
  const lista = lerJson(join(repo, '.agy-sdlc', 'preparados.json'), {})[resolve(wt).toLowerCase()]?.sujou;
  if (!Array.isArray(lista) || !lista.length) return null;
  const itens = lista.map((x) => String(x).toLowerCase());
  return (f) => { const n = String(f).replace(/\\/g, '/').toLowerCase(); return itens.some((x) => (x.endsWith('/') ? n.startsWith(x) : n === x)); };
}

/**
 * Remove os worktrees de uma demanda com segurança. Antes de apagar cada pasta, desfaz os links do preparo
 * (junction/symlink): apagar a pasta com o link dentro pode apagar o DESTINO, como o node_modules da integração.
 * As branches ficam (o histórico continua no git).
 */
export function limparWorktrees(repo, slug, team) {
  const base = join(raizWorktrees(repo, team), slug);
  if (!existsSync(base)) return { removidos: [] };
  const destinos = [...(team?.preparar?.links || [])].map((x) => par(x).para).filter(Boolean);
  const reg = join(repo, '.agy-sdlc', 'preparados.json');
  const feitos = lerJson(reg, {});
  const removidos = [];
  for (const nome of readdirSync(base)) {
    const wt = join(base, nome);
    for (const d of destinos) {
      const alvo = join(wt, d);
      try { if (lstatSync(alvo).isSymbolicLink()) unlinkSync(alvo); } catch { /* não existe */ }
    }
    // Segurança extra: qualquer link restante na raiz do worktree também sai antes da remoção.
    for (const f of readdirSync(wt)) { try { if (lstatSync(join(wt, f)).isSymbolicLink()) unlinkSync(join(wt, f)); } catch { /* ok */ } }
    git(repo, ['worktree', 'remove', '--force', wt], { permitirFalha: true });
    if (existsSync(wt)) rmSync(wt, { recursive: true, force: true });
    delete feitos[resolve(wt).toLowerCase()];
    removidos.push(nome);
  }
  try { rmSync(base, { recursive: true, force: true }); } catch { /* ok */ }
  git(repo, ['worktree', 'prune'], { permitirFalha: true });
  gravarJson(reg, feitos);
  return { removidos };
}
