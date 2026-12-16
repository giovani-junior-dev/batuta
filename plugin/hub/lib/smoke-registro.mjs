// Registro do smoke de segurança do orquestrador (etapa 6, A6): com que versão de cada harness o smoke real passou por último.
// O smoke (scripts/smoke-orquestrador.mjs) grava; o doctor lê e avisa quando a versão instalada mudou. Fica no home do hub
// (fora do projeto): é fato da máquina, não do repositório.
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { binDoHarness } from './harness-tui.mjs';
import { gravarJson, lerJson } from './util.mjs';

export const arqSmoke = () => join(process.env.AGY_SDLC_HOME || join(homedir(), '.agy-sdlc'), 'smoke-orquestrador.json');

/** { claude: { versao, quando, ok }, codex: {...} }; {} sem registro. */
export function lerSmoke() {
  const r = lerJson(arqSmoke(), {});
  return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
}

/** Grava o resultado do smoke do harness. Só um smoke que passou (ok) fixa a versão: o que falhou não vira "última versão boa". */
export function registrarSmoke(harness, { versao, ok, quando = new Date().toISOString() }) {
  const atual = lerSmoke();
  gravarJson(arqSmoke(), { ...atual, [harness]: ok ? { versao, quando, ok: true } : { ...(atual[harness] || {}), ultimaFalha: { versao, quando } } });
}

/** Primeira linha de `<harness> --version`, ou null se o CLI não roda. */
export function versaoDoHarness(harness) {
  try {
    const [bin, ...pre] = binDoHarness(harness);
    const r = spawnSync(bin, [...pre, '--version'], { encoding: 'utf8', timeout: 30000, windowsHide: true, shell: process.platform === 'win32' && !/\.exe$/i.test(bin) });
    const linha = `${r.stdout || ''}${r.stderr || ''}`.trim().split(/\r?\n/)[0];
    return r.status === 0 && linha ? linha : null;
  } catch { return null; }
}
