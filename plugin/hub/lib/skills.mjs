import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MATT_PLUGIN = 'mattpocock-skills@claude-plugins-official';
export const RAIZ_PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const consultaMatt = () => {
  const r = spawnSync('claude', ['plugin', 'list', '--json'], {
    encoding: 'utf8', timeout: 300000, shell: process.platform === 'win32', windowsHide: true,
  });
  if (r.error) return { ok: false, detalhe: `claude indisponível: ${r.error.message}` };
  if (r.status !== 0) {
    const saida = (r.stderr || r.stdout || `código ${r.status}`).trim();
    if (/not recognized as an internal or external command|not found|comando interno/i.test(saida)) {
      return { ok: false, detalhe: `claude indisponível: ${saida}` };
    }
    return { ok: false, detalhe: `claude plugin list falhou: ${saida}` };
  }
  let lista;
  try { lista = JSON.parse(r.stdout); } catch { return { ok: false, detalhe: 'JSON inválido em claude plugin list --json' }; }
  if (!Array.isArray(lista)) return { ok: false, detalhe: 'JSON inválido em claude plugin list --json' };
  const instalado = lista.some((p) => p?.id === MATT_PLUGIN && p.enabled === true);
  return { ok: instalado, detalhe: instalado ? 'habilitado' : 'ausente ou desabilitado' };
};

function conferirMatt(fix) {
  let resultado = consultaMatt();
  if (!resultado.ok && fix && !resultado.detalhe.startsWith('claude indisponível:') && !resultado.detalhe.startsWith('JSON inválido')) {
    const instalar = spawnSync('claude', ['plugin', 'install', MATT_PLUGIN], {
      encoding: 'utf8', timeout: 300000, shell: process.platform === 'win32', windowsHide: true,
    });
    if (instalar.error) resultado = { ok: false, detalhe: `claude indisponível: ${instalar.error.message}` };
    else if (instalar.status !== 0) resultado = { ok: false, detalhe: `claude plugin install falhou: ${(instalar.stderr || instalar.stdout || `código ${instalar.status}`).trim()}` };
    else resultado = consultaMatt();
  }
  return resultado;
}

export function conferirSkills({ fix = false, raizPlugin = RAIZ_PLUGIN, home = homedir(), team = {} } = {}) {
  const planf3 = existsSync(join(raizPlugin, 'skills', 'planf3', 'SKILL.md'));
  const itens = [{
    nome: 'planf3 (skill do plugin)', ok: planf3, detalhe: planf3 ? 'instalada' : 'ausente', obrigatorio: true,
    acao: planf3 ? null : 'reinstale o plugin agy-sdlc',
  }];
  const matt = conferirMatt(fix);
  itens.push({
    nome: 'mattpocock-skills (plugin do Claude Code)', ok: matt.ok, detalhe: matt.detalhe, obrigatorio: true,
    acao: matt.ok ? null : `claude plugin install ${MATT_PLUGIN} (ou doctor --fix)`,
  });
  if (existsSync(join(home, '.claude', 'skills', 'planf3'))) {
    itens.push({ nome: 'outra planf3 em ~/.claude/skills', ok: false, detalhe: 'a do agy-sdlc é agy-sdlc:planf3; a solta não é usada pelo time', obrigatorio: false, acao: null });
  }
  if (team.planos?.imagens === true) {
    const uv = spawnSync('uv', ['--version'], { encoding: 'utf8', timeout: 10000, windowsHide: true, shell: process.platform === 'win32' });
    const temUv = uv.status === 0;
    itens.push({ nome: 'uv (imagens dos planos)', ok: temUv, detalhe: temUv ? (uv.stdout || 'instalado').trim() : 'ausente', obrigatorio: false, acao: temUv ? null : 'instale uv para gerar imagens dos planos' });
    const temChave = !!process.env.OPENAI_API_KEY;
    itens.push({ nome: 'OPENAI_API_KEY (imagens dos planos)', ok: temChave, detalhe: temChave ? 'definida' : 'ausente', obrigatorio: false, acao: temChave ? null : 'defina OPENAI_API_KEY para gerar imagens dos planos' });
  }
  return itens;
}

export function caminhoPlano(slug) {
  return `docs/planos/${slug}/plano.html`;
}
