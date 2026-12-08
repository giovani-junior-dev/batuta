import { lstatSync, readlinkSync, readdirSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep, win32 } from 'node:path';
import { SEMPRE_PROTEGIDOS, protegidosTocados } from './freios.mjs';
import { dentro } from './util.mjs';

const caminhoGit = (caminho) => caminho.split(/[\\/]+/).some((p) => p.toLowerCase() === '.git');
const relativo = (raiz, caminho) => relative(raiz, caminho).split(sep).join('/');

function motivoProtegido(raiz, lexical, real) {
  const caminhos = [relativo(raiz, lexical)];
  if (real !== lexical && dentro(real, raiz)) caminhos.push(relativo(raiz, real));
  return caminhos.some(caminho => protegidosTocados([caminho], SEMPRE_PROTEGIDOS).length > 0);
}

function inspecionar(raiz, caminho) {
  if (typeof caminho !== 'string' || !caminho) return { motivo: 'não existe' };
  if (isAbsolute(caminho) || win32.isAbsolute(caminho)) return { motivo: 'caminho absoluto' };
  const lexical = resolve(raiz, caminho.replace(/[\\/]+/g, sep));
  if (!dentro(lexical, raiz) || lexical === raiz) return { motivo: 'fora do worktree' };

  const partes = relative(raiz, lexical).split(sep).filter(Boolean);
  let atual = raiz;
  let info;
  for (let i = 0; i < partes.length; i++) {
    atual = resolve(atual, partes[i]);
    try { info = lstatSync(atual); } catch { return { motivo: 'não existe' }; }
    if (info.isSymbolicLink()) {
      let alvo = resolve(dirname(atual), readlinkSync(atual));
      try { alvo = realpathSync(alvo); } catch { /* link quebrado: o caminho lexical limita a remoção ao próprio link */ }
      if (!dentro(alvo, raiz)) return { motivo: 'link para fora do worktree' };
      if (i < partes.length - 1) atual = alvo;
    }
  }
  const finalReal = info.isSymbolicLink() ? lexical : (() => { try { return realpathSync(atual); } catch { return atual; } })();
  if (!dentro(finalReal, raiz)) return { motivo: 'link para fora do worktree' };
  if (caminhoGit(lexical) || caminhoGit(finalReal)) return { motivo: 'pasta .git' };
  if (motivoProtegido(raiz, lexical, finalReal)) return { motivo: 'área protegida' };
  return { lexical, finalReal, info };
}

function validarArvore(raiz, caminho, recursivo) {
  const item = inspecionar(raiz, caminho);
  if (item.motivo) return item.motivo;
  if (!item.info.isDirectory() || item.info.isSymbolicLink()) return null;
  if (!recursivo) return 'pasta exige recursivo: true';
  for (const nome of readdirSync(item.lexical)) {
    const motivo = validarArvore(raiz, relativo(raiz, resolve(item.lexical, nome)), recursivo);
    if (motivo) return motivo;
  }
  return null;
}

function listarParaApagar(caminho) {
  const info = lstatSync(caminho);
  if (info.isDirectory() && !info.isSymbolicLink()) {
    const itens = [];
    for (const nome of readdirSync(caminho)) itens.push(...listarParaApagar(resolve(caminho, nome)));
    itens.push(caminho);
    return itens;
  }
  return [caminho];
}

function conferirImediatamenteAntes(raiz, alvo) {
  const partes = relative(raiz, alvo).split(sep).filter(Boolean);
  if (!partes.length) return false;
  let atual = raiz;
  try {
    for (let i = 0; i < partes.length; i++) {
      atual = resolve(atual, partes[i]);
      const info = lstatSync(atual);
      if (info.isSymbolicLink() && i !== partes.length - 1) return false;
    }
    const pai = realpathSync(dirname(alvo));
    return dentro(pai, raiz);
  } catch { return false; }
}

function removerValidado(raiz, caminho, antesDeApagar) {
  const validado = inspecionar(raiz, caminho);
  if (validado.motivo) return validado.motivo;
  let itens;
  try { itens = listarParaApagar(validado.lexical); } catch { return 'caminho mudou durante a remoção'; }
  for (const alvo of itens) {
    try {
      antesDeApagar?.(alvo);
      if (!conferirImediatamenteAntes(raiz, alvo)) return 'caminho mudou durante a remoção';
      const info = lstatSync(alvo);
      if (info.isDirectory() && (!info.isSymbolicLink() || process.platform === 'win32')) rmdirSync(alvo);
      else unlinkSync(alvo);
    } catch { return 'caminho mudou durante a remoção'; }
  }
  return null;
}

export function removerArquivos({ cwd, caminhos, recursivo = false, _antesDeApagar } = {}) {
  const removidos = [];
  const recusados = [];
  if (!Array.isArray(caminhos)) return { removidos, recusados: [{ caminho: String(caminhos), motivo: 'não existe' }] };
  if (caminhos.length > 200) return { removidos, recusados: caminhos.map((caminho) => ({ caminho, motivo: 'mais de 200 caminhos' })) };

  let raiz;
  try { raiz = realpathSync(cwd); } catch { raiz = resolve(cwd); }
  for (const caminho of caminhos) {
    const motivo = validarArvore(raiz, caminho, recursivo === true);
    if (motivo) { recusados.push({ caminho, motivo }); continue; }
    const erro = removerValidado(raiz, caminho, _antesDeApagar);
    if (erro) recusados.push({ caminho, motivo: erro });
    else removidos.push(caminho);
  }
  return { removidos, recusados };
}
