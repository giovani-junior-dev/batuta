// E5/T9: rubrica de entrega com evidência por papel. Três linhas, lidas dos eventos gravados (nunca roda nada):
//   aceite        placar e comando da suíte de aceite (estágio aceite, eventos `aceite`)
//   arquitetura   checagem determinística (`arquitetura_lei`, hub) e veredito do arquiteto (`revisao_lente`, lente de arquitetura)
//   suite_central execução inteira da suíte de aceite na integração (`suite_aceite`, hub)
// Cada linha sai `presente` (com quem aprovou), `nao_se_aplica` (com o motivo; conta como presente) ou `falta`.
// Falta de verdade = a demanda deveria ter a evidência e ela não está no registro. Projeto ou demanda sem o requisito
// (sem arquitetura.json, sem `qualidade` no team.json, hotfix/bug/docs, demanda que começou antes) nunca trava.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ARQUIVO_ARQUITETURA } from './arquitetura-lei.mjs';
import { qualidadeDoTeam } from './aceite.mjs';
import { lerJsonl } from './util.mjs';

export const LINHAS = ['aceite', 'arquitetura', 'suite_central'];
const SEM_RIGOR = (adw) => ['hotfix', 'docs', 'bug', 'bug-sem-tela'].includes(adw);

const presente = (quem, resumo) => ({ estado: 'presente', quem, resumo });
const naoSeAplica = (motivo) => ({ estado: 'nao_se_aplica', quem: null, motivo });
const falta = (motivo) => ({ estado: 'falta', quem: null, motivo });

/** Eventos da demanda (na mãe do enxame, também os das fases `<mae>--<id>`), do mais antigo ao mais novo. */
function eventosDe(repo, p) {
  const fase = (s) => s === p.slug || (p.adw === 'enxame' && String(s || '').startsWith(`${p.slug}--`));
  return lerJsonl(join(repo, '.agy-sdlc', 'eventos.jsonl')).filter((e) => fase(e.slug));
}
const ultimo = (ev, tipo, filtro = () => true) => ev.filter((e) => e.tipo === tipo && filtro(e)).pop() || null;

function linhaAceite({ p, team, ev }) {
  const ok = ultimo(ev, 'aceite', (e) => e.ok === true);
  if (ok) {
    const q = qualidadeDoTeam(team);
    const testes = Array.isArray(ok.arquivos) ? ok.arquivos.length : 0;
    const comando = p.aceite?.comando || q?.cmd || 'comando não registrado';
    const prod = ultimo(ev, 'aceite_produto');
    return presente(prod?.veredito === 'aprovado' ? 'hub, produto' : 'hub', `${testes} arquivo(s) de teste provados vermelhos na base; comando: ${comando}`);
  }
  const pulado = p.historico?.find((h) => h.estagio === 'aceite' && h.resultado === 'pass' && /^aceite pulado/.test(h.motivo || ''));
  if (pulado) return naoSeAplica(pulado.motivo);
  if (!qualidadeDoTeam(team)) return naoSeAplica('team.json sem qualidade (pasta e cmd): sem suíte de aceite');
  if (!p.estagios?.includes('aceite')) return naoSeAplica(`demanda do tipo ${p.adw} sem estágio aceite`);
  return falta('o estágio aceite não tem evento `aceite` ok no registro (prova de vermelho e conferência do produto)');
}

function linhaArquitetura({ p, wt, repo, ev }) {
  const lei = ultimo(ev, 'arquitetura_lei');
  const lente = ultimo(ev, 'revisao_lente', (e) => e.lente === 'arquitetura');
  const temJson = [wt, repo].filter(Boolean).some((d) => existsSync(join(d, ARQUIVO_ARQUITETURA)));
  if (!lei && !lente) {
    if (SEM_RIGOR(p.adw)) return naoSeAplica(`demanda do tipo ${p.adw}`);
    if (!temJson) return naoSeAplica(`sem ${ARQUIVO_ARQUITETURA} no projeto`);
    return falta(`há ${ARQUIVO_ARQUITETURA} mas nenhum evento \`arquitetura_lei\` desta demanda (checagem determinística não rodou)`);
  }
  const partes = []; const quem = []; const faltas = [];
  if (lei) {
    if (lei.estado === 'ok') { partes.push('lei de dependências ok'); quem.push('hub'); }
    else if (lei.estado === 'pulado') partes.push(`lei: não se aplica (${lei.motivo || 'pulada'})`);
    else faltas.push(`a última checagem de arquitetura terminou em "${lei.estado}"${lei.violacoes ? ` (${lei.violacoes} violação(ões))` : ''}`);
  } else if (temJson && !SEM_RIGOR(p.adw)) faltas.push(`há ${ARQUIVO_ARQUITETURA} mas nenhum evento \`arquitetura_lei\` desta demanda`);
  if (lente) {
    if (lente.veredito === 'aprovado' || lente.veredito === 'reprovado') { partes.push(`arquiteto: ${lente.veredito}${lente.gaps ? ` (${lente.gaps} gap(s))` : ''}`); quem.push('arquiteto'); }
    else faltas.push('a lente do arquiteto não deu veredito');
  } else partes.push('arquiteto: não se aplica (a lente de arquitetura não rodou nesta revisão)');
  if (faltas.length) return falta(faltas.join('; '));
  return quem.length ? presente(quem.join(', '), partes.join('; ')) : naoSeAplica(partes.join('; '));
}

function linhaSuite({ p, team, ev }) {
  const s = ultimo(ev, 'suite_aceite');
  if (s?.estado === 'ok') return presente('hub', `suíte de aceite inteira na integração: ${s.placar || 'verde'}${s.duracao_s ? ` em ${s.duracao_s}s` : ''}${s.comando ? `; comando: ${s.comando}` : ''}${s.instavel ? ' (passou na repetição)' : ''}`);
  if (s?.estado === 'pulado') return naoSeAplica(s.motivo || 'suíte de aceite pulada');
  if (s) return falta(`a última execução da suíte de aceite na integração terminou em "${s.estado}"`);
  if (!qualidadeDoTeam(team)) return naoSeAplica('team.json sem qualidade (pasta e cmd): sem suíte de aceite');
  if (SEM_RIGOR(p.adw)) return naoSeAplica(`demanda do tipo ${p.adw}`);
  if (!p.estagios?.includes('aceite')) return naoSeAplica('a demanda começou sem o estágio aceite');
  return falta('nenhum evento `suite_aceite` desta demanda (a suíte de aceite não rodou na integração)');
}

/**
 * Rubrica de entrega por papel. `wt`: pasta de integração da demanda (onde o arquitetura.json vive). Lê só o registro.
 * → { linhas: { aceite, arquitetura, suite_central }, faltando: [{ linha, motivo }], ok }
 */
export function rubricaDaEntrega(repo, p, team, wt = null) {
  const ev = eventosDe(repo, p);
  const ctx = { repo, p, team, wt, ev };
  const linhas = { aceite: linhaAceite(ctx), arquitetura: linhaArquitetura(ctx), suite_central: linhaSuite(ctx) };
  const faltando = LINHAS.filter((l) => linhas[l].estado === 'falta').map((linha) => ({ linha, motivo: linhas[linha].motivo }));
  return { linhas, faltando, ok: !faltando.length };
}

/** Mensagem de recusa do approve com o item que falta, ou null. */
export const recusaDaRubrica = (r) => (r.ok ? null : `rubrica de entrega incompleta, falta: ${r.faltando.map((f) => `${f.linha} (${f.motivo})`).join('; ')}`);
