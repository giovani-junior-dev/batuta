// Troca por *** o que parece segredo, antes de um texto de agente, comando ou erro ir para tela, prompt ou aviso.
// Na dúvida mascara: perder um trecho de texto é melhor do que mostrar uma chave.
// Repetições com teto ({0,40}): texto hostil não pode travar o hub por backtracking.
const REGRAS = [
  [/-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)/g, '***'],
  // usuário:senha em URL (o host fica)
  [/\b([a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/@'"]{1,300}@/gi, '$1***@'],
  [/\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{6,}|\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{6,}|\bgithub_pat_\w{6,}|\bglpat-[\w-]{6,}|\bxox[abprs]-[\w-]{6,}|\bAKIA[A-Z0-9]{12,}|\bAIza[\w-]{20,}|\bnpm_[A-Za-z0-9]{20,}/g, '***'],
  [/\beyJ[\w-]{8,4000}\.[\w-]{4,}(?:\.[\w-]*)?/g, '***'],
  [/\b(Bearer|Basic)\s{1,10}[\w.~+/=-]{6,}/gi, '$1 ***'],
  // --token x, --api-key=x, -p não entra (ambíguo)
  [/(--?[\w-]{0,40}(?:token|secret|senha|password|passwd|api-?key|access-?key|credential)[\w-]{0,40})(\s{1,10}|=)("[^"]*"|'[^']*'|\S+)/gi, '$1$2***'],
  // TOKEN=x, TOKEN_PROD=x, "api_key": "x", senha: x
  [/(["']?[\w.-]{0,40}(?:token|secret|senha|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key)[\w.-]{0,40}["']?\s{0,10}[:=]\s{0,10})(?!\s{0,10}\*\*\*)("[^"]*"|'[^']*'|[^\s,;&}]+)/gi, '$1***'],
  [/\b[0-9a-f]{40,}\b/gi, '***'],
];

export function mascarar(texto) {
  return REGRAS.reduce((t, [re, por]) => t.replace(re, por), String(texto ?? ''));
}
