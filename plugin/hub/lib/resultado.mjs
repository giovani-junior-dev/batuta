// Resultado de um agente: o resultado.json que ele grava na pasta do run ou, se ele não puder gravar (regra do projeto,
// sandbox), o mesmo JSON num bloco ```json``` da resposta final. Validado pelo papel nos dois caminhos.
// Recusa explícita de gravar (pt, en, es) não é infra: o hub não repete em laço.
import { existsSync } from 'node:fs';
import { lerJson } from './util.mjs';
import { mascarar } from './mascarar.mjs';

/** O objeto tem o formato mínimo do papel? { ok, motivo?, resultado? } */
export function validarObjeto(r, papel) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, motivo: 'resultado.json nao e objeto' };
  // A lente do enxame é papel "reviewer"; o papel vem como o hub chamou.
  if (typeof r.papel === 'string' && r.papel !== papel) return { ok: false, motivo: `papel ${r.papel} no lugar de ${papel}` };
  if (!['ok', 'bloqueado'].includes(r.status)) return { ok: false, motivo: 'campo status ausente ou invalido' };
  if ((papel === 'reviewer' || papel === 'tester') && r.status === 'ok' && !['aprovado', 'reprovado'].includes(r.veredito)) {
    return { ok: false, motivo: 'campo veredito ausente ou invalido' };
  }
  if (papel === 'batedor' && r.status === 'ok' && !Array.isArray(r.achados)) return { ok: false, motivo: 'campo achados ausente ou invalido' };
  return { ok: true, resultado: r };
}

/** Lê e valida o resultado.json do run. */
export function validarResultado(arq, papel) {
  if (!existsSync(arq)) return { ok: false, motivo: 'resultado.json nao existe' };
  let r;
  try { r = lerJson(arq); } catch (e) { return { ok: false, motivo: `resultado.json invalido: ${e.message}` }; }
  return validarObjeto(r, papel);
}

const BLOCO = /```[ \t]*json[ \t]*\r?\n([\s\S]*?)\r?\n?```/gi;
const MAX_TEXTO = 400000;

/**
 * O último bloco ```json``` da resposta que vale como resultado do papel, ou null.
 * `exigirPapel`: o bloco tem de trazer "papel" igual ao da sessão (o hub não aceita JSON de outro papel citado no texto).
 */
export function resultadoDaResposta(texto, papel, { exigirPapel = false } = {}) {
  const t = String(texto ?? '').slice(-MAX_TEXTO);
  const blocos = [...t.matchAll(BLOCO)].map((m) => m[1]).reverse();
  for (const b of blocos) {
    let o;
    try { o = JSON.parse(b); } catch { continue; }
    if (exigirPapel && o?.papel !== papel) continue;
    if (validarObjeto(o, papel).ok) return o;
  }
  return null;
}

// Recusa de gravar o arquivo, em português, inglês e espanhol. Só a frase do agente: "gravei" não casa.
const RECUSA = new RegExp([
  String.raw`n[aã]o\s+(?:posso|vou|consigo|devo|tenho\s+permiss[aã]o\s+para)\s+(?:gravar|escrever|criar|salvar)`,
  String.raw`recus\w*\s+(?:a\s+)?(?:gravar|escrever|escrita|grava[cç][aã]o|essa\s+escrita|criar)`,
  String.raw`\b(?:i\s+)?(?:can(?:no|')t|cannot|won't|will\s+not|am\s+not\s+(?:allowed|permitted)\s+to|must\s+not|refuse\s+to)\s+(?:be\s+allowed\s+to\s+)?(?:write|create|save)`,
  String.raw`\bnot\s+allowed\s+to\s+write`,
  String.raw`no\s+(?:puedo|debo|voy\s+a|tengo\s+permiso\s+para)\s+(?:escribir|grabar|guardar|crear)`,
  String.raw`me\s+niego\s+a\s+(?:escribir|grabar|guardar|crear)`,
].join('|'), 'gi');
// O que ele recusa gravar tem de estar perto do verbo: o resultado, um arquivo, o .json, a pasta do hub.
const OBJETO = /resultado|\bresult\b|\.json|pasta do hub|carpeta del hub|hub folder/i;
const JANELA = 80;

/** Trecho (mascarado, até 400 caracteres) em que o agente recusa gravar o resultado, ou null. */
export function recusaNoTexto(texto) {
  const t = String(texto ?? '').slice(-MAX_TEXTO);
  const m = [...t.matchAll(RECUSA)].find((x) => OBJETO.test(t.slice(Math.max(0, x.index - JANELA), x.index + x[0].length + JANELA)));
  if (!m) return null;
  const ini = Math.max(0, t.lastIndexOf('\n', m.index) + 1, m.index - 120);
  const trecho = t.slice(ini, ini + 600).replace(/\s+/g, ' ').trim();
  return [...mascarar(trecho)].slice(0, 400).join('').trim();
}
