// E5/T6: stories escritas pelo produto. Cada story é uma fase do plano (div.phase); os critérios são os itens
// data-tipo="aceite" dela, e cada um declara como será provado em data-prova: "teste" (aceite automatizado) ou
// "tela" (conferência do tester na tela) ou "regressao" (F28: critério de preservação, que já passa na base por definição:
// entra no teste de aceite, mas o arquivo dele não é exigido vermelho). data-por="e2e" já era o A de tela da F5b e vale como "tela".
// Demanda feature ou enxame: toda fase é story e precisa de aceite com prova. data-story na fase é só o título (opcional).
// Bug, docs, hotfix e plano sem tipo não exigem nada.

export const PROVAS = ['teste', 'tela', 'regressao'];
const TIPOS_COM_STORIES = ['feature', 'enxame'];

/** Forma de prova do critério: "teste", "tela", "regressao" ou '' (ausente ou inválida). */
export function provaDoAceite(item) {
  const p = String(item?.prova || '').trim().toLowerCase().replace(/ã/g, 'a');
  if (PROVAS.includes(p)) return p;
  if (!p && item?.por === 'e2e') return 'tela';
  return '';
}

/** O plano exige stories? Demanda feature ou enxame: toda fase é story. Bug, docs, hotfix e plano sem tipo ficam livres. */
export function exigeStories(plano) {
  return TIPOS_COM_STORIES.includes(plano?.tipoDemanda) && (plano?.fases || []).length > 0;
}

/** [{ fase, titulo, aceites: [{ id, texto, prova }] }]; [] quando o plano não exige stories. */
export function storiesDoPlano(plano) {
  if (!exigeStories(plano)) return [];
  return (plano.fases || []).map((f) => ({
    fase: f.n,
    titulo: f.story || String(f.titulo || '').replace(/^Fase\s*\d+\s*[—–:-]\s*/i, '').trim(),
    aceites: (f.itens || []).filter((i) => i.tipo === 'aceite').map((i) => ({ id: i.id, texto: i.texto, prova: provaDoAceite(i) })),
  }));
}

/** Erros claros: story sem aceite, ou aceite sem forma de prova válida. Lista vazia = ok. */
export function errosDeStories(plano) {
  const erros = [];
  for (const s of storiesDoPlano(plano)) {
    const nome = `fase ${s.fase}${s.titulo ? ` ("${s.titulo}")` : ''}`;
    if (!s.aceites.length) erros.push(`story da ${nome} sem item de aceite (data-tipo="aceite")`);
    for (const a of s.aceites) if (!a.prova) erros.push(`aceite ${a.id || '(sem id)'} da ${nome} sem forma de prova: use data-prova="teste", data-prova="tela" ou data-prova="regressao"`);
    // F28/F13: cada story precisa de ao menos um critério que nasça vermelho; só critérios de regressão (que já passam na base) não provam nada novo.
    if (s.aceites.length && s.aceites.every((a) => a.prova === 'regressao')) erros.push(`story da ${nome} só tem critérios de regressão (data-prova="regressao"): cada story precisa de ao menos um critério que nasça vermelho (data-prova="teste" ou "tela")`);
  }
  return erros;
}

/** Seção da SPEC: por story, os critérios e a forma de prova. [] sem stories. */
export function secaoStories(plano) {
  const stories = storiesDoPlano(plano);
  if (!stories.length) return [];
  return ['## Stories', ...stories.flatMap((s) => [`### Fase ${s.fase} — ${s.titulo}`, ...s.aceites.map((a) => `- ${a.id} [prova: ${a.prova}] ${a.texto}`), '']), ''];
}
