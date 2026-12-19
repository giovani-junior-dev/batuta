// Textos do vigia (motivos, resultados, avisos) em pt, en e es. O vigia grava chave + parâmetros ({ chave, p }) e a
// tradução acontece na hora de mostrar, no idioma de quem lê. Português é o padrão. Parâmetro que vem de fora
// (slug, motivo de demanda, pedido do orquestrador) é dado: entra como veio, nunca é traduzido.
const D = {
  pt: {
    'v1.caiu': 'o Estúdio saiu do ar', 'v1.travado': 'o Estúdio está no ar mas não responde', 'v6.subiu': 'o portal subiu e o projeto estava ligado',
    'v2.morto': 'orquestrador fechado com trabalho em aberto: {slugs}', 'v3.parado': 'orquestrador parado há {min} min com trabalho: {slugs}',
    'v3.motor': 'esteira parada: o motor {motor} está fora do ar', 'v3.motorAte': 'esteira parada: o motor {motor} está fora do ar até {ate}',
    'escada.esgotou': '{motivo}; {n} tentativas sem resultado',
    'v4.navegador': 'o orquestrador pediu você no navegador', 'v4.navegadorMotivo': 'o orquestrador pediu você no navegador: {motivo}',
    'v4.entrega': '{slug}: concluída e não entregue em {base}', 'v4.bloqueado': '{slug}: demanda bloqueada', 'v4.bloqueadoMotivo': '{slug}: demanda bloqueada ({motivo})',
    'v4.esgotado': '{slug}: tentativas esgotadas', 'v4.esgotadoMotivo': '{slug}: tentativas esgotadas ({motivo})',
    'v4.intent': '{slug}: intent esperando a sua aprovação', 'v4.spec': '{slug}: SPEC esperando a sua aprovação', 'v4.protegida': '{slug}: concluída; a entrega em {base} espera o seu OK',
    'v4.pergunta': 'o orquestrador está parado numa pergunta', 'v4.espera': '{slug} parada: o orquestrador espera você', 'v4.esperaMotivo': '{slug} parada: o orquestrador espera você ({motivo})',
    'v4.ocio': 'sem uso, o Estúdio vai ser desligado com demanda aberta: {lista}',
    'v5.parado': 'o modo ausente tentou {n} vezes e continua parado', 'v5.paradoMotivo': 'o modo ausente tentou {n} vezes e continua parado: {motivo}',
    'titulo.V4': '{projeto}: esperando você', 'titulo.V5': '{projeto}: modo ausente parado', 'titulo.V7': '{projeto}: freios pausaram o hub',
    'v7.pausa': 'hub pausado: {motivo}. Nada novo começa até a virada do dia (limite) ou até você retomar (Estúdio → Freios)', 'v7.entregas': 'entregas automáticas pausadas: {motivo}. Você entrega ou retoma no Estúdio → Freios', 'titulo.outro': '{projeto}: esteira parada',
    'teste.titulo': 'Batuta: aviso de teste', 'teste.texto': 'Se você está lendo isto, os avisos do vigia chegam aqui.',
    'aviso.semCanal': 'nenhum canal configurado: ative os avisos num aparelho pelo portal', 'acordar.recusado': 'recusado: {motivo}',
    'res.ok': 'ok', 'res.falhou': 'falhou: {erro}', 'res.desfeito': 'desfeito: o dono parou o projeto', 'res.recusado': 'recusado: {motivo}',
    'res.entregue': 'entregue', 'res.naoEntregue': 'falhou', 'res.semCanal': 'sem canal configurado',
    'rec.autorizacao': 'sem autorização para seguir sem o dono', 'rec.fechou': 'o dono fechou o orquestrador', 'rec.envio': 'outra mensagem está sendo enviada',
    'rec.digitando': 'o dono está digitando', 'rec.ocupado': 'o orquestrador está ocupado', 'rec.pergunta': 'há uma pergunta aberta na tela', 'rec.teto': 'teto de acordadas',
    'rec.troca': 'o Estúdio está trocando o orquestrador por causa da cota',
  },
  en: {
    'v1.caiu': 'the Studio went down', 'v1.travado': 'the Studio is up but not responding', 'v6.subiu': 'the portal started and the project was on',
    'v2.morto': 'orchestrator closed with open work: {slugs}', 'v3.parado': 'orchestrator idle for {min} min with work: {slugs}',
    'v3.motor': 'pipeline stopped: the {motor} engine is down', 'v3.motorAte': 'pipeline stopped: the {motor} engine is down until {ate}',
    'escada.esgotou': '{motivo}; {n} attempts without result',
    'v4.navegador': 'the orchestrator needs you in the browser', 'v4.navegadorMotivo': 'the orchestrator needs you in the browser: {motivo}',
    'v4.entrega': '{slug}: done and not delivered into {base}', 'v4.bloqueado': '{slug}: demand blocked', 'v4.bloqueadoMotivo': '{slug}: demand blocked ({motivo})',
    'v4.esgotado': '{slug}: attempts exhausted', 'v4.esgotadoMotivo': '{slug}: attempts exhausted ({motivo})',
    'v4.intent': '{slug}: intent waiting for your approval', 'v4.spec': '{slug}: SPEC waiting for your approval', 'v4.protegida': '{slug}: done; delivering into {base} needs your OK',
    'v4.pergunta': 'the orchestrator is stopped on a question', 'v4.espera': '{slug} stopped: the orchestrator is waiting for you', 'v4.esperaMotivo': '{slug} stopped: the orchestrator is waiting for you ({motivo})',
    'v4.ocio': 'unused, the Studio will be shut down with an open demand: {lista}',
    'v5.parado': 'away mode tried {n} times and is still stopped', 'v5.paradoMotivo': 'away mode tried {n} times and is still stopped: {motivo}',
    'titulo.V4': '{projeto}: waiting for you', 'titulo.V5': '{projeto}: away mode stopped', 'titulo.V7': '{projeto}: brakes paused the hub',
    'v7.pausa': 'hub paused: {motivo}. Nothing new starts until the day turns (limit) or you resume (Studio → Brakes)', 'v7.entregas': 'automatic deliveries paused: {motivo}. You deliver or resume in Studio → Brakes', 'titulo.outro': '{projeto}: pipeline stopped',
    'teste.titulo': 'Batuta: test alert', 'teste.texto': 'If you are reading this, the watch alerts reach this device.',
    'aviso.semCanal': 'no channel configured: turn on alerts on a device in the portal', 'acordar.recusado': 'refused: {motivo}',
    'res.ok': 'ok', 'res.falhou': 'failed: {erro}', 'res.desfeito': 'undone: the owner stopped the project', 'res.recusado': 'refused: {motivo}',
    'res.entregue': 'delivered', 'res.naoEntregue': 'failed', 'res.semCanal': 'no channel configured',
    'rec.autorizacao': 'no authorization to go on without the owner', 'rec.fechou': 'the owner closed the orchestrator', 'rec.envio': 'another message is being sent',
    'rec.digitando': 'the owner is typing', 'rec.ocupado': 'the orchestrator is busy', 'rec.pergunta': 'a question is open on the screen', 'rec.teto': 'wake-up limit reached',
    'rec.troca': 'the Studio is switching the orchestrator because of the quota',
  },
  es: {
    'v1.caiu': 'el Estudio se cayó', 'v1.travado': 'el Estudio está en línea pero no responde', 'v6.subiu': 'el portal arrancó y el proyecto estaba encendido',
    'v2.morto': 'orquestador cerrado con trabajo abierto: {slugs}', 'v3.parado': 'orquestador detenido hace {min} min con trabajo: {slugs}',
    'v3.motor': 'línea detenida: el motor {motor} está caído', 'v3.motorAte': 'línea detenida: el motor {motor} está caído hasta {ate}',
    'escada.esgotou': '{motivo}; {n} intentos sin resultado',
    'v4.navegador': 'el orquestador te necesita en el navegador', 'v4.navegadorMotivo': 'el orquestador te necesita en el navegador: {motivo}',
    'v4.entrega': '{slug}: terminada y no entregada en {base}', 'v4.bloqueado': '{slug}: demanda bloqueada', 'v4.bloqueadoMotivo': '{slug}: demanda bloqueada ({motivo})',
    'v4.esgotado': '{slug}: intentos agotados', 'v4.esgotadoMotivo': '{slug}: intentos agotados ({motivo})',
    'v4.intent': '{slug}: intent esperando tu aprobación', 'v4.spec': '{slug}: SPEC esperando tu aprobación', 'v4.protegida': '{slug}: terminada; la entrega en {base} espera tu OK',
    'v4.pergunta': 'el orquestador está detenido en una pregunta', 'v4.espera': '{slug} detenida: el orquestador te espera', 'v4.esperaMotivo': '{slug} detenida: el orquestador te espera ({motivo})',
    'v4.ocio': 'sin uso, el Estudio se apagará con una demanda abierta: {lista}',
    'v5.parado': 'el modo ausente intentó {n} veces y sigue detenido', 'v5.paradoMotivo': 'el modo ausente intentó {n} veces y sigue detenido: {motivo}',
    'titulo.V4': '{projeto}: esperándote', 'titulo.V5': '{projeto}: modo ausente detenido', 'titulo.V7': '{projeto}: los frenos pausaron el hub',
    'v7.pausa': 'hub en pausa: {motivo}. Nada nuevo empieza hasta el cambio de día (límite) o hasta que reanudes (Estudio → Frenos)', 'v7.entregas': 'entregas automáticas en pausa: {motivo}. Entregas o reanudas en Estudio → Frenos', 'titulo.outro': '{projeto}: línea detenida',
    'teste.titulo': 'Batuta: aviso de prueba', 'teste.texto': 'Si estás leyendo esto, los avisos del vigía llegan aquí.',
    'aviso.semCanal': 'ningún canal configurado: activa los avisos en un dispositivo desde el portal', 'acordar.recusado': 'rechazado: {motivo}',
    'res.ok': 'ok', 'res.falhou': 'falló: {erro}', 'res.desfeito': 'deshecho: el dueño detuvo el proyecto', 'res.recusado': 'rechazado: {motivo}',
    'res.entregue': 'entregado', 'res.naoEntregue': 'falló', 'res.semCanal': 'sin canal configurado',
    'rec.autorizacao': 'sin autorización para seguir sin el dueño', 'rec.fechou': 'el dueño cerró el orquestador', 'rec.envio': 'se está enviando otro mensaje',
    'rec.digitando': 'el dueño está escribiendo', 'rec.ocupado': 'el orquestador está ocupado', 'rec.pergunta': 'hay una pregunta abierta en la pantalla', 'rec.teto': 'límite de despertares',
    'rec.troca': 'el Estudio está cambiando el orquestador por la cuota',
  },
};
export const TEXTOS = D;
export const IDIOMAS = Object.keys(D);
export const PADRAO = 'pt';
export const idiomaValido = (i) => (IDIOMAS.includes(i) ? i : PADRAO);
/** Texto traduzível: chave + parâmetros. */
export const txt = (chave, p = {}) => ({ chave, p });

/** Texto no idioma pedido. Aceita texto pronto (registro antigo, dado de fora), { chave, p } aninhado e listas. */
export function traduzir(t, idioma = PADRAO) {
  if (t === null || t === undefined) return '';
  if (Array.isArray(t)) return t.map((x) => traduzir(x, idioma)).join(', ');
  if (typeof t !== 'object') return String(t);
  if (typeof t.chave !== 'string') return '';
  const i = idiomaValido(idioma);
  const modelo = D[i][t.chave] ?? D[PADRAO][t.chave] ?? t.chave;
  return modelo.replace(/\{(\w+)\}/g, (_, k) => traduzir(t.p?.[k], i));
}
