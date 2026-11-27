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
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync } from 'node:fs';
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
 * Prepara o worktree uma vez (marca em .agy-sdlc/preparados.json). Devolve { ok, feito[], erro? }.
 * Erro aqui é de infraestrutura, não do agente: o estágio para com o motivo.
 */
export function prepararWorktree(repo, wt, team) {
  const cfg = team?.preparar;
  if (!cfg) return { ok: true, feito: [] };
  const reg = join(repo, '.agy-sdlc', 'preparados.json');
  const feitos = lerJson(reg, {});
  const chave = resolve(wt).toLowerCase();
  if (feitos[chave]) return { ok: true, feito: [], ja: true };
  const feito = [];
  for (const item of cfg.links || []) {
    const { de, para } = par(item);
    if (!de || !para) continue;
    const src = resolve(repo, de), dst = join(wt, para);
    if (existsSync(dst)) continue;
    if (!existsSync(src)) return { ok: false, feito, erro: `preparar: não existe a origem do link ${src}` };
    mkdirSync(dirname(dst), { recursive: true });
    const pasta = statSync(src).isDirectory();
    try { symlinkSync(src, dst, pasta ? 'junction' : 'file'); } catch (e) {
      if (pasta) return { ok: false, feito, erro: `preparar: não consegui ligar ${dst} → ${src}: ${e.message}` };
      copyFileSync(src, dst); // link de arquivo exige privilégio no Windows: copia
    }
    feito.push(`link ${para}`);
  }
  for (const item of cfg.copiar || []) {
    const { de, para } = par(item);
    if (!de || !para) continue;
    const src = resolve(repo, de), dst = join(wt, para);
    if (existsSync(dst)) continue;
    if (!existsSync(src)) return { ok: false, feito, erro: `preparar: não existe o arquivo ${src}` };
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    feito.push(`copia ${para}`);
  }
  if (cfg.cmd) {
    const r = spawnSync(cfg.cmd, { cwd: wt, shell: true, encoding: 'utf8', windowsHide: true, timeout: (cfg.timeout_s || 600) * 1000, maxBuffer: 16 * 1024 * 1024 });
    if (r.status !== 0) return { ok: false, feito, erro: `preparar: "${cfg.cmd}" saiu com ${r.status ?? r.signal ?? r.error?.message}: ${String((r.stderr || '') + (r.stdout || '')).slice(-600)}` };
    feito.push(`cmd ${cfg.cmd}`);
  }
  feitos[chave] = { quando: new Date().toISOString(), feito };
  gravarJson(reg, feitos);
  return { ok: true, feito };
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
