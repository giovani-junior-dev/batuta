// Sandbox do sistema do Codex no Linux (W9b). O Codex isola os comandos com bubblewrap (namespace de usuário sem privilégio). No Ubuntu 24.04
// o padrão `kernel.apparmor_restrict_unprivileged_userns = 1` bloqueia isso ("bwrap: ... Permission denied"), e o orquestrador em
// workspace-write não consegue nem ler o repositório. Aqui se testa UMA vez se a sandbox funciona (com cache por versão e kernel) e se
// monta o perfil AppArmor que o dono pode aplicar se quiser a sandbox. Este módulo nunca muda nada no sistema.
//   sondarSandboxCodex(opcoes) → { ok, motivo, via, deCache }
//     via: 'codex-sandbox' (o próprio codex rodou um comando na sandbox), 'unshare' (o namespace sem privilégio não abre),
//          'nenhuma' (sem como testar: vale ok, o comportamento de antes)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, release } from 'node:os';
import { dirname, join, posix, win32 } from 'node:path';
import { binDoHarness } from './harness-tui.mjs';

const homeAgy = () => process.env.AGY_SDLC_HOME || join(homedir(), '.agy-sdlc');
export const arqCacheSandbox = () => join(homeAgy(), 'codex-sandbox.json');
const TTL_OK_MS = 24 * 3600000; // sandbox que funciona: confere de novo em 1 dia (ou ao mudar versão ou kernel)
const TTL_FALHA_MS = 10 * 60000; // sandbox que falha: o dono pode aplicar o perfil AppArmor a qualquer hora, então olha de novo logo
/** Formas de rodar um comando dentro da sandbox do Linux: mudaram entre versões do Codex (a primeira é a do 0.175). */
const SUBCOMANDOS = [['sandbox', '--', 'true'], ['sandbox', 'linux', '--', 'true'], ['debug', 'landlock', '--', 'true']];
const SEM_SUBCOMANDO = /unrecognized subcommand|unexpected argument|unknown (?:sub)?command|invalid value|no such command|Failed to execvp|Usage:/i;
const OK = { ok: true, motivo: null, via: 'nenhuma' };

const primeiraLinha = (r) => String(`${r?.stderr || ''}\n${r?.stdout || ''}`).split(/\r?\n/).map((l) => l.trim()).find(Boolean) || 'sem mensagem';

/** Lê um sysctl do kernel (string aparada) ou null. */
export function lerSysctl(nome, lerArq = readFileSync) {
  try { return String(lerArq(`/proc/sys/${nome.replace(/\./g, '/')}`, 'utf8')).trim(); } catch { return null; }
}

/**
 * Teste real, sem cache. `executar(cmd, args, opcoes)` é o spawnSync (injetável).
 * 1) o próprio codex roda `true` na sandbox; 2) sem esse subcomando, o namespace sem privilégio (`unshare --user`); 3) sem como testar, ok.
 */
export function testarSandboxLinux({ bin = binDoHarness('codex'), executar = spawnSync, sysctl = lerSysctl } = {}) {
  const [exe, ...pre] = bin;
  for (const sub of SUBCOMANDOS) {
    const r = executar(exe, [...pre, ...sub], { encoding: 'utf8', timeout: 20000, windowsHide: true });
    if (r.error) break; // codex ausente ou sem permissão: não dá para testar por aqui
    if (r.status === 0) return { ok: true, motivo: null, via: 'codex-sandbox' };
    const texto = `${r.stderr || ''}\n${r.stdout || ''}`;
    if (SEM_SUBCOMANDO.test(texto)) continue; // esta versão não tem esta forma (mesmo que a linha cite landlock ou sandbox)
    return { ok: false, motivo: primeiraLinha(r), via: 'codex-sandbox' };
  }
  const u = executar('unshare', ['--user', '--map-root-user', 'true'], { encoding: 'utf8', timeout: 10000 });
  if (!u.error) {
    if (u.status === 0) return { ok: true, motivo: null, via: 'unshare' };
    const restrito = sysctl('kernel.apparmor_restrict_unprivileged_userns') === '1' || sysctl('kernel.unprivileged_userns_clone') === '0';
    return { ok: false, motivo: `${primeiraLinha(u)}${restrito ? ' (kernel.apparmor_restrict_unprivileged_userns=1: o namespace sem privilégio está bloqueado)' : ''}`, via: 'unshare' };
  }
  return OK;
}

/** Versão do codex (primeira linha de `codex --version`), ou null. */
function versaoDoCodex(bin, executar) {
  const [exe, ...pre] = bin;
  const r = executar(exe, [...pre, '--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  return r.error || r.status !== 0 ? null : String(r.stdout || '').trim().split(/\r?\n/)[0] || null;
}

/**
 * Sondagem com cache (`~/.agy-sdlc/codex-sandbox.json`, por versão do codex + kernel + sysctl). Só o Linux testa: Windows e macOS
 * voltam ok sem teste (o Windows tem o caminho dele em orq-comando.mjs). `AGY_SDLC_CODEX_SANDBOX=ok|sem` força o resultado.
 */
export function sondarSandboxCodex({ plataforma = process.platform, bin = binDoHarness('codex'), executar = spawnSync, sysctl = lerSysctl, arq = arqCacheSandbox(), agora = Date.now(), env = process.env, testar = testarSandboxLinux, semCache = false } = {}) {
  if (env.AGY_SDLC_CODEX_SANDBOX === 'ok') return { ...OK, via: 'env' };
  if (env.AGY_SDLC_CODEX_SANDBOX === 'sem') return { ok: false, motivo: 'AGY_SDLC_CODEX_SANDBOX=sem', via: 'env' };
  if (plataforma !== 'linux') return OK;
  const chave = { versao: versaoDoCodex(bin, executar), kernel: release(), apparmor: sysctl('kernel.apparmor_restrict_unprivileged_userns') };
  let c = null;
  try { c = JSON.parse(readFileSync(arq, 'utf8')); } catch { c = null; }
  if (!semCache && c && c.versao === chave.versao && c.kernel === chave.kernel && c.apparmor === chave.apparmor && agora - Date.parse(c.em) < (c.ok ? TTL_OK_MS : TTL_FALHA_MS)) return { ok: c.ok, motivo: c.motivo, via: c.via, deCache: true };
  const r = testar({ bin, executar, sysctl });
  try { mkdirSync(dirname(arq), { recursive: true }); writeFileSync(arq, JSON.stringify({ ...chave, ...r, em: new Date(agora).toISOString() }, null, 1)); } catch { /* sem cache: testa de novo na próxima */ }
  return r;
}

/** Caminho do binário NATIVO do codex (é ele que abre o namespace; o `codex` do npm é um script que o chama). Melhor esforço. */
export function caminhoNativoCodex(bin = binDoHarness('codex')) {
  let exe = bin[0];
  try { exe = realpathSync(exe); } catch { /* fica como está */ }
  if (typeof exe !== 'string') return null;
  if (!posix.isAbsolute(exe) && !win32.isAbsolute(exe)) return null;
  const script = /\.(?:js|mjs|cjs)$/i.test(exe);
  if (script || /(?:^|[\\/])bin[\\/]codex$/.test(exe)) {
    // npm: .../@openai/codex/bin/codex.js  →  .../codex-linux-<arq>/vendor/<alvo>/bin/codex (ou codex/codex)
    try {
      const pacote = join(dirname(dirname(exe)));
      for (const arq of ['x64', 'arm64']) {
        const alvo = arq === 'x64' ? 'x86_64-unknown-linux-musl' : 'aarch64-unknown-linux-musl';
        for (const base of [join(pacote, 'node_modules', '@openai', `codex-linux-${arq}`), join(dirname(pacote), `codex-linux-${arq}`)]) {
          for (const rel of [['bin', 'codex'], ['codex', 'codex']]) {
            const nativo = join(base, 'vendor', alvo, ...rel);
            if (existsSync(nativo)) return nativo;
          }
        }
      }
    } catch { /* melhor esforço */ }
  }
  return script ? null : exe; // binário nativo instalado direto (ex.: /usr/local/bin/codex) volta como está
}

/**
 * Perfil AppArmor que libera o namespace sem privilégio SÓ para o binário do Codex (Ubuntu 24.04). O dono decide se aplica:
 * nada aqui escreve em /etc.
 */
export function perfilAppArmorCodex(caminho) {
  return ['abi <abi/4.0>,', 'include <tunables/global>', '', `profile codex-agy ${caminho} flags=(unconfined) {`, '  userns,', '  include if exists <local/codex-agy>', '}'].join('\n');
}
/** Passo a passo (uma linha) para o doctor: arquivo, conteúdo e comando. */
export const instrucaoAppArmorCodex = (caminho) => caminho
  ? `salve em /etc/apparmor.d/codex-agy: ${perfilAppArmorCodex(caminho).split('\n').join(' ⏎ ')} — depois: sudo apparmor_parser -r /etc/apparmor.d/codex-agy (o Estúdio não aplica nada no sistema)`
  : 'o binário nativo do codex não foi encontrado: o perfil AppArmor precisa do caminho dele (instale o Codex com o binário nativo e rode o doctor no Linux de novo; nada é aplicado no sistema)';
